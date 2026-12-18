-- ==============================================================================
-- STARX FLOW — CANONICAL PRICING CONFLICT NORMALIZATION & HIGH-RISK SEVERITY
-- Forward-only safe additive migration (> 20261217125737):
--   1. Normalizes leading article prefixes in pricing fact keys (`pricing.a-foo` == `pricing.foo`)
--   2. Classifies pricing/hours/policy knowledge conflicts as `high` severity
--   3. Upgrades existing open pricing/hours/policy conflicts to `high` and projects
--      any active canonical article-variant conflict pairs already persisted
--   4. Marks open conflicts resolved when a referenced source becomes inactive/superseded
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.sxie_canonical_fact_key(p_fact_key TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = ''
AS $$
  SELECT CASE
    WHEN lower(btrim(p_fact_key)) LIKE 'pricing.%' THEN
      'pricing.' || coalesce(
        nullif(
          regexp_replace(
            regexp_replace(substr(lower(btrim(p_fact_key)), 9), '^((a|an|the|our)-+)+', ''),
            '(-+(fee|fees|price|pricing|rate|rates|cost|costs|charge|charges|tariff))+$',
            ''
          ),
          ''
        ),
        substr(lower(btrim(p_fact_key)), 9)
      )
    ELSE lower(btrim(p_fact_key))
  END;
$$;

REVOKE ALL ON FUNCTION public.sxie_canonical_fact_key(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sxie_canonical_fact_key(TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.sxie_conflict_severity_for_fact(
  p_fact_key TEXT,
  p_category TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN public.sxie_canonical_fact_key(coalesce(p_fact_key, '')) ~ '^(pricing\.|hours\.|business\.hours|policy\.)'
      OR lower(btrim(coalesce(p_category, ''))) IN ('pricing', 'hours', 'policy')
    THEN 'high'
    ELSE 'medium'
  END;
$$;

REVOKE ALL ON FUNCTION public.sxie_conflict_severity_for_fact(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sxie_conflict_severity_for_fact(TEXT, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.sxie_drain_knowledge_publications(p_limit INTEGER DEFAULT 10)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  scope UUID;
  event public.workspace_event_outbox%ROWTYPE;
  source public.knowledge_documents%ROWTYPE;
  entity_id UUID;
  previous_entity_id UUID;
  fact_entity_id UUID;
  fact RECORD;
  canonical_key TEXT;
  conflict_severity TEXT;
  attempted INTEGER := 0;
  completed INTEGER := 0;
  failed INTEGER := 0;
  settled TEXT;
  batch_limit INTEGER := least(25, greatest(1, coalesce(p_limit, 10)));
  started_at TIMESTAMPTZ := clock_timestamp();
BEGIN
  FOR scope IN
    SELECT e.organization_id FROM public.workspace_event_outbox e
    WHERE e.event_type = 'knowledge.published' AND (
      (e.status = 'pending' AND e.next_attempt_at <= started_at)
      OR (e.status = 'processing' AND e.lease_expires_at <= started_at)
    )
    GROUP BY e.organization_id
    ORDER BY min(e.next_attempt_at), e.organization_id
    LIMIT batch_limit
  LOOP
    IF NOT pg_try_advisory_xact_lock(hashtextextended('sxie-knowledge:' || scope::text, 0)) THEN
      CONTINUE;
    END IF;
    FOR event IN SELECT * FROM public.sxie_claim_events(scope, ARRAY['knowledge.published'], least(3, batch_limit - attempted), 30)
    LOOP
      attempted := attempted + 1;
      BEGIN
        IF event.payload_version <> 1 OR event.payload ->> 'documentId' IS NULL
          OR event.payload ->> 'version' IS NULL
        THEN
          RAISE EXCEPTION 'Unsupported knowledge publication event';
        END IF;
        entity_id := NULL;
        previous_entity_id := NULL;

        FOR source IN
          SELECT d.* FROM public.knowledge_documents d
          WHERE d.organization_id = scope AND (
            (d.id = (event.payload ->> 'documentId')::uuid
              AND d.version = (event.payload ->> 'version')::integer)
            OR d.id = (event.payload ->> 'previousDocumentId')::uuid
          )
          ORDER BY d.id FOR SHARE
        LOOP
          INSERT INTO public.kg_entities (
            organization_id, entity_type, canonical_id, canonical_table, name, slug,
            attributes, provenance, knowledge_document_id, valid_to
          )
          VALUES (scope, 'document', source.id::text, 'knowledge_documents', source.title, source.id::text,
            jsonb_build_object('version', source.version, 'sourceStatus', source.source_status),
            jsonb_build_object('documentId', source.id, 'contentHash', source.content_hash),
            source.id, CASE WHEN source.source_status = 'active' THEN NULL ELSE source.updated_at END)
          ON CONFLICT (organization_id, entity_type, canonical_id) WHERE canonical_id IS NOT NULL
          DO UPDATE SET name = excluded.name, attributes = excluded.attributes,
            provenance = excluded.provenance, knowledge_document_id = excluded.knowledge_document_id,
            valid_to = excluded.valid_to, updated_at = clock_timestamp()
          RETURNING id INTO entity_id;

          IF source.source_status <> 'active' OR source.superseded_by IS NOT NULL THEN
            UPDATE public.workspace_knowledge_conflicts
            SET status = 'resolved',
                resolution_strategy = coalesce(resolution_strategy, 'source_archived'),
                resolved_at = coalesce(resolved_at, clock_timestamp())
            WHERE organization_id = scope
              AND status IN ('open', 'under_review')
              AND (doc_a_id = source.id OR doc_b_id = source.id);
          END IF;

          IF source.publication_audience = 'customer' THEN
            FOR fact IN
              SELECT f.value AS evidence, f.ordinality
              FROM jsonb_array_elements(CASE
                WHEN jsonb_typeof(source.metadata -> 'sxieFacts') = 'array' THEN source.metadata -> 'sxieFacts'
                ELSE '[]'::jsonb END) WITH ORDINALITY AS f(value, ordinality)
              WHERE jsonb_typeof(f.value -> 'factKey') = 'string'
                AND jsonb_typeof(f.value -> 'rawSnippet') = 'string'
                AND jsonb_typeof(f.value -> 'normalizedValue') = 'string'
              ORDER BY f.ordinality LIMIT 32
            LOOP
              canonical_key := public.sxie_canonical_fact_key(fact.evidence ->> 'factKey');
              conflict_severity := public.sxie_conflict_severity_for_fact(
                canonical_key,
                fact.evidence ->> 'category'
              );

              INSERT INTO public.kg_entities (
                organization_id, entity_type, canonical_id, canonical_table, name, slug,
                attributes, provenance, knowledge_document_id, valid_to
              )
              VALUES (scope, 'operational_fact', source.id::text || ':fact:' || fact.ordinality, 'knowledge_documents',
                canonical_key, canonical_key, fact.evidence,
                jsonb_build_object('documentId', source.id, 'version', source.version),
                source.id, CASE WHEN source.source_status = 'active' THEN NULL ELSE source.updated_at END)
              ON CONFLICT (organization_id, entity_type, canonical_id) WHERE canonical_id IS NOT NULL
              DO UPDATE SET name = excluded.name, slug = excluded.slug, attributes = excluded.attributes,
                provenance = excluded.provenance, valid_to = excluded.valid_to, updated_at = clock_timestamp()
              RETURNING id INTO fact_entity_id;

              INSERT INTO public.kg_edges (organization_id, from_entity_id, to_entity_id, relation_type, provenance)
              VALUES (scope, fact_entity_id, entity_id, 'supported_by', jsonb_build_object('eventId', event.id))
              ON CONFLICT (organization_id, from_entity_id, to_entity_id, relation_type)
                WHERE relation_type IN ('supersedes', 'supported_by') DO NOTHING;

              IF source.source_status = 'active' AND source.superseded_by IS NULL THEN
                INSERT INTO public.workspace_knowledge_conflicts
                  (organization_id, fact_key, doc_a_id, doc_b_id, summary, severity)
                SELECT DISTINCT scope, canonical_key, least(source.id, peer.knowledge_document_id),
                  greatest(source.id, peer.knowledge_document_id),
                  'Published sources report different values for ' || canonical_key, conflict_severity
                FROM public.kg_entities peer
                JOIN public.knowledge_documents d ON d.id = peer.knowledge_document_id AND d.organization_id = scope
                WHERE peer.organization_id = scope AND peer.entity_type = 'operational_fact'
                  AND peer.valid_to IS NULL AND d.id <> source.id
                  AND public.sxie_canonical_fact_key(peer.name) = canonical_key
                  AND peer.attributes ->> 'normalizedValue' <> fact.evidence ->> 'normalizedValue'
                  AND d.status = 'indexed' AND d.source_status = 'active' AND d.superseded_by IS NULL
                  AND d.publication_audience = 'customer'
                ORDER BY 3, 4
                LIMIT 25
                ON CONFLICT (organization_id, fact_key, least(doc_a_id, doc_b_id), greatest(doc_a_id, doc_b_id))
                  WHERE doc_a_id IS NOT NULL AND doc_b_id IS NOT NULL
                DO UPDATE SET severity = CASE
                  WHEN excluded.severity = 'high' THEN 'high'
                  ELSE public.workspace_knowledge_conflicts.severity
                END;
              END IF;
            END LOOP;
          END IF;
          IF source.id = (event.payload ->> 'previousDocumentId')::uuid THEN
            previous_entity_id := entity_id;
          END IF;
        END LOOP;

        IF previous_entity_id IS NOT NULL THEN
          SELECT id INTO entity_id FROM public.kg_entities
            WHERE organization_id = scope AND entity_type = 'document'
              AND canonical_id = event.payload ->> 'documentId';
          IF entity_id IS NOT NULL THEN
            INSERT INTO public.kg_edges (organization_id, from_entity_id, to_entity_id, relation_type, provenance)
            VALUES (scope, entity_id, previous_entity_id, 'supersedes', jsonb_build_object('eventId', event.id))
            ON CONFLICT (organization_id, from_entity_id, to_entity_id, relation_type)
              WHERE relation_type IN ('supersedes', 'supported_by') DO NOTHING;
          END IF;
        END IF;

        settled := public.sxie_settle_event(scope, event.id, event.lease_token, true);
        IF settled IS DISTINCT FROM 'completed' THEN
          RAISE EXCEPTION 'Knowledge publication lease expired';
        END IF;
        completed := completed + 1;
      EXCEPTION WHEN OTHERS THEN
        PERFORM public.sxie_settle_event(scope, event.id, event.lease_token, false);
        failed := failed + 1;
      END;
    END LOOP;
    EXIT WHEN attempted >= batch_limit;
  END LOOP;
  RETURN jsonb_build_object('attempted', attempted, 'completed', completed, 'failed', failed);
END;
$$;

REVOKE ALL ON FUNCTION public.sxie_drain_knowledge_publications(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sxie_drain_knowledge_publications(INTEGER) TO service_role;

CREATE OR REPLACE FUNCTION public.sxie_workspace_knowledge_evidence(
  p_organization_id UUID, p_actor_id UUID, p_document_ids UUID[]
)
RETURNS TABLE (document_id UUID, source_version INTEGER, fact_key TEXT, evidence TEXT, normalized_value TEXT, has_conflict BOOLEAN)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE organization_id = p_organization_id AND user_id = p_actor_id
  ) THEN
    RAISE EXCEPTION 'Workspace membership required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY SELECT d.id, d.version, f.name,
    f.attributes ->> 'rawSnippet', f.attributes ->> 'normalizedValue',
    EXISTS (
      SELECT 1 FROM public.workspace_knowledge_conflicts c
      JOIN public.knowledge_documents other ON other.organization_id = c.organization_id
        AND other.id = CASE WHEN c.doc_a_id = d.id THEN c.doc_b_id ELSE c.doc_a_id END
      WHERE c.organization_id = d.organization_id
        AND public.sxie_canonical_fact_key(c.fact_key) = public.sxie_canonical_fact_key(f.name)
        AND c.status IN ('open', 'under_review')
        AND (c.doc_a_id = d.id OR c.doc_b_id = d.id)
        AND other.status = 'indexed' AND other.source_status = 'active' AND other.superseded_by IS NULL
        AND other.publication_audience = 'customer'
    )
  FROM public.knowledge_documents d
  JOIN public.kg_entities f ON f.knowledge_document_id = d.id AND f.organization_id = d.organization_id
  WHERE d.organization_id = p_organization_id AND d.id = ANY(p_document_ids[1:15])
    AND d.status = 'indexed' AND d.source_status = 'active' AND d.superseded_by IS NULL
    AND d.publication_audience = 'customer'
    AND f.entity_type = 'operational_fact' AND f.valid_to IS NULL
    AND (f.provenance ->> 'version') = d.version::text
  ORDER BY d.id, f.name, f.id LIMIT 24;
END;
$$;

REVOKE ALL ON FUNCTION public.sxie_workspace_knowledge_evidence(UUID, UUID, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sxie_workspace_knowledge_evidence(UUID, UUID, UUID[]) TO service_role;

-- Backfill open pricing/hours/policy conflicts to high severity safely
UPDATE public.workspace_knowledge_conflicts
SET severity = 'high'
WHERE status IN ('open', 'under_review')
  AND severity <> 'high'
  AND public.sxie_conflict_severity_for_fact(fact_key, NULL) = 'high';

-- Reconcile existing active customer facts across canonical article variants (e.g. pricing.a-consultation vs pricing.consultation)
INSERT INTO public.workspace_knowledge_conflicts
  (organization_id, fact_key, doc_a_id, doc_b_id, summary, severity)
SELECT DISTINCT
  fa.organization_id,
  public.sxie_canonical_fact_key(fa.name),
  least(da.id, db.id),
  greatest(da.id, db.id),
  'Published sources report different values for ' || public.sxie_canonical_fact_key(fa.name),
  public.sxie_conflict_severity_for_fact(fa.name, fa.attributes ->> 'category')
FROM public.kg_entities fa
JOIN public.knowledge_documents da
  ON da.id = fa.knowledge_document_id AND da.organization_id = fa.organization_id
JOIN public.kg_entities fb
  ON fb.organization_id = fa.organization_id
  AND fb.entity_type = 'operational_fact'
  AND fb.valid_to IS NULL
  AND public.sxie_canonical_fact_key(fb.name) = public.sxie_canonical_fact_key(fa.name)
  AND fb.knowledge_document_id <> fa.knowledge_document_id
  AND (fb.attributes ->> 'normalizedValue') <> (fa.attributes ->> 'normalizedValue')
JOIN public.knowledge_documents db
  ON db.id = fb.knowledge_document_id AND db.organization_id = fb.organization_id
WHERE fa.entity_type = 'operational_fact'
  AND fa.valid_to IS NULL
  AND da.id < db.id
  AND da.status = 'indexed' AND da.source_status = 'active' AND da.superseded_by IS NULL AND da.publication_audience = 'customer'
  AND db.status = 'indexed' AND db.source_status = 'active' AND db.superseded_by IS NULL AND db.publication_audience = 'customer'
ON CONFLICT (organization_id, fact_key, least(doc_a_id, doc_b_id), greatest(doc_a_id, doc_b_id))
  WHERE doc_a_id IS NOT NULL AND doc_b_id IS NOT NULL
DO UPDATE SET severity = CASE
  WHEN excluded.severity = 'high' THEN 'high'
  ELSE public.workspace_knowledge_conflicts.severity
END;

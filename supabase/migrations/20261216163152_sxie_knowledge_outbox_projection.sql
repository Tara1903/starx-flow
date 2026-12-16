ALTER TABLE public.kg_entities ADD COLUMN IF NOT EXISTS knowledge_document_id UUID;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid = 'public.kg_entities'::regclass
      AND conname = 'sxie_kg_document_scope'
  ) THEN
    ALTER TABLE public.kg_entities ADD CONSTRAINT sxie_kg_document_scope
      FOREIGN KEY (organization_id, knowledge_document_id)
      REFERENCES public.knowledge_documents (organization_id, id) ON DELETE CASCADE;
  END IF;
END;
$$;
CREATE INDEX IF NOT EXISTS idx_sxie_kg_document
  ON public.kg_entities (organization_id, knowledge_document_id)
  WHERE knowledge_document_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_sxie_kg_knowledge_edge
  ON public.kg_edges (organization_id, from_entity_id, to_entity_id, relation_type)
  WHERE relation_type IN ('supersedes', 'supported_by');

CREATE INDEX IF NOT EXISTS idx_sxie_knowledge_projection_due
  ON public.workspace_event_outbox (next_attempt_at, organization_id)
  WHERE event_type = 'knowledge.published' AND status IN ('pending', 'processing');
CREATE INDEX IF NOT EXISTS idx_sxie_operational_fact_key
  ON public.kg_entities (organization_id, name)
  WHERE entity_type = 'operational_fact' AND valid_to IS NULL;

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

        -- Fixed ID order also covers an event processed after its successor.
        -- The FK removes projected records if the source is later erased.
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
              INSERT INTO public.kg_entities (
                organization_id, entity_type, canonical_id, canonical_table, name, slug,
                attributes, provenance, knowledge_document_id, valid_to
              )
              VALUES (scope, 'operational_fact', source.id::text || ':fact:' || fact.ordinality, 'knowledge_documents',
                fact.evidence ->> 'factKey', fact.evidence ->> 'factKey', fact.evidence,
                jsonb_build_object('documentId', source.id, 'version', source.version),
                source.id, CASE WHEN source.source_status = 'active' THEN NULL ELSE source.updated_at END)
              ON CONFLICT (organization_id, entity_type, canonical_id) WHERE canonical_id IS NOT NULL
              DO UPDATE SET attributes = excluded.attributes, provenance = excluded.provenance,
                valid_to = excluded.valid_to, updated_at = clock_timestamp()
              RETURNING id INTO fact_entity_id;
              INSERT INTO public.kg_edges (organization_id, from_entity_id, to_entity_id, relation_type, provenance)
              VALUES (scope, fact_entity_id, entity_id, 'supported_by', jsonb_build_object('eventId', event.id))
              ON CONFLICT (organization_id, from_entity_id, to_entity_id, relation_type)
                WHERE relation_type IN ('supersedes', 'supported_by') DO NOTHING;
              IF source.source_status = 'active' AND source.superseded_by IS NULL THEN
                INSERT INTO public.workspace_knowledge_conflicts
                  (organization_id, fact_key, doc_a_id, doc_b_id, summary, severity)
                SELECT DISTINCT scope, fact.evidence ->> 'factKey', least(source.id, peer.knowledge_document_id),
                  greatest(source.id, peer.knowledge_document_id),
                  'Published sources report different values for ' || (fact.evidence ->> 'factKey'), 'medium'
                FROM public.kg_entities peer
                JOIN public.knowledge_documents d ON d.id = peer.knowledge_document_id AND d.organization_id = scope
                WHERE peer.organization_id = scope AND peer.entity_type = 'operational_fact'
                  AND peer.valid_to IS NULL AND d.id <> source.id
                  AND peer.name = fact.evidence ->> 'factKey'
                  AND peer.attributes ->> 'normalizedValue' <> fact.evidence ->> 'normalizedValue'
                  AND d.status = 'indexed' AND d.source_status = 'active' AND d.superseded_by IS NULL
                  AND d.publication_audience = 'customer'
                ORDER BY 3, 4
                LIMIT 25
                ON CONFLICT DO NOTHING;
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
        -- The inner transaction rolls back projection writes before rescheduling work.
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
      WHERE c.organization_id = d.organization_id AND c.fact_key = f.name AND c.status = 'open'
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

CREATE OR REPLACE FUNCTION public.sxie_replay_knowledge_publication(
  p_organization_id UUID, p_actor_id UUID, p_event_id UUID, p_request_id UUID, p_correlation_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  event public.workspace_event_outbox%ROWTYPE;
  prior public.sxie_action_executions%ROWTYPE;
  replay_key TEXT := 'knowledge.replay:' || p_request_id::text;
BEGIN
  PERFORM 1 FROM public.organization_members
    WHERE organization_id = p_organization_id AND user_id = p_actor_id
      AND role IN ('owner', 'admin') FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace administrator required' USING ERRCODE = '42501';
  END IF;
  IF p_event_id IS NULL OR p_request_id IS NULL OR nullif(btrim(p_correlation_id), '') IS NULL THEN
    RAISE EXCEPTION 'Replay identifiers required' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('sxie-knowledge:' || p_organization_id::text, 0));
  SELECT * INTO event FROM public.workspace_event_outbox
    WHERE id = p_event_id AND organization_id = p_organization_id AND event_type = 'knowledge.published'
    FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace publication event not found' USING ERRCODE = 'P0002';
  END IF;
  SELECT * INTO prior FROM public.sxie_action_executions
    WHERE organization_id = p_organization_id AND idempotency_key = replay_key;
  IF FOUND THEN
    IF prior.input_digest <> p_event_id::text OR prior.result_summary ->> 'requestedBy' IS DISTINCT FROM p_actor_id::text THEN
      RAISE EXCEPTION 'Replay key assigned to a different request' USING ERRCODE = '23505';
    END IF;
    RETURN jsonb_build_object('eventId', event.id, 'status', event.status);
  END IF;
  IF event.status <> 'dead_letter' THEN
    RAISE EXCEPTION 'Only dead-lettered knowledge events can be replayed' USING ERRCODE = '55000';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.knowledge_documents d
    WHERE d.organization_id = p_organization_id AND d.id::text = event.payload ->> 'documentId'
  ) THEN
    RAISE EXCEPTION 'Publication source no longer exists' USING ERRCODE = '55000';
  END IF;

  INSERT INTO public.sxie_action_executions (
    organization_id, correlation_id, action_name, risk_tier, idempotency_key,
    input_digest, status, result_summary, executed_at
  ) VALUES (
    p_organization_id, p_correlation_id, 'knowledge.publication_replay', 'internal_write', replay_key,
    p_event_id::text, 'succeeded', jsonb_build_object(
      'requestedBy', p_actor_id, 'previousAttempts', event.attempts, 'previousReason', event.dead_letter_reason
    ), now()
  );
  UPDATE public.workspace_event_outbox
    SET status = 'pending', attempts = 0, next_attempt_at = now(),
      lease_token = NULL, lease_expires_at = NULL, dead_letter_reason = NULL, processed_at = NULL
    WHERE id = event.id AND organization_id = p_organization_id;
  RETURN jsonb_build_object('eventId', event.id, 'status', 'pending');
END;
$$;

REVOKE ALL ON FUNCTION public.sxie_replay_knowledge_publication(UUID, UUID, UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sxie_replay_knowledge_publication(UUID, UUID, UUID, UUID, TEXT) TO service_role;

NOTIFY pgrst, 'reload schema';

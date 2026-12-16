-- ==============================================================================
-- STARX INTELLIGENCE ENGINE 2.0 — COMPLETE GRAPH, CONFLICT, MEMORY & OUTBOX RPCs
-- Additive, idempotent migration preserving existing schema and least-privilege RLS.
-- ==============================================================================

-- 1. Extend workspace_knowledge_conflicts for full review -> resolve -> rollback lifecycle
ALTER TABLE public.workspace_knowledge_conflicts
  ADD COLUMN IF NOT EXISTS resolution_strategy TEXT,
  ADD COLUMN IF NOT EXISTS authoritative_doc_id UUID REFERENCES public.knowledge_documents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS authoritative_value TEXT,
  ADD COLUMN IF NOT EXISTS resolution_notes TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rolled_back_at TIMESTAMPTZ;

DO $$
DECLARE
  c_name TEXT;
BEGIN
  SELECT conname INTO c_name
  FROM pg_constraint
  WHERE conrelid = 'public.workspace_knowledge_conflicts'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%status%'
    AND pg_get_constraintdef(oid) LIKE '%resolved%';
  IF c_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.workspace_knowledge_conflicts DROP CONSTRAINT %I', c_name);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.workspace_knowledge_conflicts'::regclass
      AND conname = 'chk_sxie_conflict_status_lifecycle'
  ) THEN
    ALTER TABLE public.workspace_knowledge_conflicts
      ADD CONSTRAINT chk_sxie_conflict_status_lifecycle
      CHECK (status IN ('open', 'under_review', 'resolved', 'dismissed', 'rolled_back'));
  END IF;
END $$;

-- 2. Extend sxie_memories with pending_task tier, provenance actor, verification, retention
ALTER TABLE public.sxie_memories
  ADD COLUMN IF NOT EXISTS provenance_actor TEXT NOT NULL DEFAULT 'system',
  ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS retention_days INTEGER;

DO $$
DECLARE
  c_name TEXT;
BEGIN
  SELECT conname INTO c_name
  FROM pg_constraint
  WHERE conrelid = 'public.sxie_memories'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%tier%';
  IF c_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.sxie_memories DROP CONSTRAINT %I', c_name);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.sxie_memories'::regclass
      AND conname = 'chk_sxie_memories_tier_v2'
  ) THEN
    ALTER TABLE public.sxie_memories
      ADD CONSTRAINT chk_sxie_memories_tier_v2
      CHECK (tier IN ('working', 'semantic', 'episodic', 'customer', 'operational', 'pending_task'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.sxie_memories'::regclass
      AND conname = 'chk_sxie_memories_actor_v2'
  ) THEN
    ALTER TABLE public.sxie_memories
      ADD CONSTRAINT chk_sxie_memories_actor_v2
      CHECK (provenance_actor IN ('system', 'staff', 'customer', 'model_proposed'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_sxie_memories_expires
  ON public.sxie_memories (organization_id, expires_at)
  WHERE expires_at IS NOT NULL AND invalidated_at IS NULL;

-- 3. Complete knowledge conflict resolution & rollback RPC
CREATE OR REPLACE FUNCTION public.sxie_resolve_knowledge_conflict(
  p_organization_id UUID,
  p_actor_id UUID,
  p_conflict_id UUID,
  p_action TEXT,
  p_authoritative_doc_id UUID DEFAULT NULL,
  p_authoritative_value TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_correlation_id TEXT DEFAULT 'sxie-conflict'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  c_row public.workspace_knowledge_conflicts%ROWTYPE;
  losing_doc_id UUID;
  now_ts TIMESTAMPTZ := clock_timestamp();
BEGIN
  PERFORM 1 FROM public.organization_members
  WHERE organization_id = p_organization_id
    AND user_id = p_actor_id
    AND role IN ('owner', 'admin')
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace administrator required' USING ERRCODE = '42501';
  END IF;

  IF p_action NOT IN ('under_review', 'resolved', 'dismissed', 'rollback') THEN
    RAISE EXCEPTION 'Invalid conflict action' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('sxie-knowledge:' || p_organization_id::text, 0));

  SELECT * INTO c_row
  FROM public.workspace_knowledge_conflicts
  WHERE id = p_conflict_id AND organization_id = p_organization_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Knowledge conflict not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_action = 'under_review' THEN
    UPDATE public.workspace_knowledge_conflicts
    SET status = 'under_review',
        reviewed_by = p_actor_id,
        reviewed_at = now_ts,
        resolution_notes = coalesce(p_notes, resolution_notes)
    WHERE id = c_row.id
    RETURNING * INTO c_row;
  ELSIF p_action = 'rollback' THEN
    UPDATE public.workspace_knowledge_conflicts
    SET status = 'open',
        rolled_back_at = now_ts,
        resolution_notes = coalesce(p_notes, resolution_notes)
    WHERE id = c_row.id
    RETURNING * INTO c_row;

    -- Re-activate any graph fact nodes invalidated specifically by prior conflict resolution
    UPDATE public.kg_entities
    SET valid_to = NULL, updated_at = now_ts
    WHERE organization_id = p_organization_id
      AND provenance ->> 'conflictResolvedId' = c_row.id::text;
  ELSE
    UPDATE public.workspace_knowledge_conflicts
    SET status = p_action,
        resolution_strategy = CASE
          WHEN p_action = 'dismissed' THEN 'dismissed'
          WHEN p_authoritative_doc_id IS NOT NULL THEN 'prefer_document'
          ELSE 'authoritative_override'
        END,
        authoritative_doc_id = coalesce(p_authoritative_doc_id, authoritative_doc_id),
        authoritative_value = coalesce(nullif(btrim(p_authoritative_value), ''), authoritative_value),
        resolution_notes = coalesce(p_notes, resolution_notes),
        resolved_by = p_actor_id,
        resolved_at = now_ts
    WHERE id = c_row.id
    RETURNING * INTO c_row;

    IF p_action = 'resolved' AND p_authoritative_doc_id IS NOT NULL THEN
      losing_doc_id := CASE
        WHEN c_row.doc_a_id = p_authoritative_doc_id THEN c_row.doc_b_id
        WHEN c_row.doc_b_id = p_authoritative_doc_id THEN c_row.doc_a_id
        ELSE NULL
      END;
      IF losing_doc_id IS NOT NULL THEN
        UPDATE public.kg_entities
        SET valid_to = now_ts,
            provenance = provenance || jsonb_build_object('conflictResolvedId', c_row.id::text),
            updated_at = now_ts
        WHERE organization_id = p_organization_id
          AND knowledge_document_id = losing_doc_id
          AND entity_type = 'operational_fact'
          AND name = c_row.fact_key
          AND valid_to IS NULL;
      END IF;
    END IF;
  END IF;

  INSERT INTO public.sync_change_log (organization_id, entity_type, entity_id, op, payload_digest)
  VALUES (
    p_organization_id,
    'knowledge_conflict',
    c_row.id::text,
    'upsert',
    encode(sha256(convert_to(c_row.status || ':' || coalesce(c_row.authoritative_value, ''), 'UTF8')), 'hex')
  );

  RETURN jsonb_build_object(
    'id', c_row.id,
    'status', c_row.status,
    'factKey', c_row.fact_key,
    'authoritativeDocId', c_row.authoritative_doc_id,
    'authoritativeValue', c_row.authoritative_value,
    'correlationId', p_correlation_id
  );
END;
$$;

-- 4. Customer-facing grounded knowledge RPC (strictly published, active, customer audience + conflict flag)
CREATE OR REPLACE FUNCTION public.sxie_customer_grounded_knowledge(
  p_organization_id UUID,
  p_query TEXT,
  p_limit INTEGER DEFAULT 6
)
RETURNS TABLE (
  chunk_id UUID,
  document_id UUID,
  title TEXT,
  source_url TEXT,
  content TEXT,
  version INTEGER,
  rank REAL,
  has_open_conflict BOOLEAN
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  search_query tsquery;
BEGIN
  WITH terms AS (
    SELECT DISTINCT token
    FROM regexp_matches(lower(left(coalesce(p_query, ''), 500)), '[[:alnum:]]{2,}', 'g') AS match(token)
    ORDER BY token
    LIMIT 16
  )
  SELECT to_tsquery('simple', string_agg(quote_literal(terms.token[1]), ' | '))
    INTO search_query
  FROM terms;

  IF search_query IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    d.id,
    d.title,
    d.source_url,
    c.chunk_content,
    d.version,
    ts_rank_cd(to_tsvector('simple', coalesce(c.chunk_content, '')), search_query) AS score,
    EXISTS (
      SELECT 1 FROM public.workspace_knowledge_conflicts wc
      WHERE wc.organization_id = p_organization_id
        AND wc.status IN ('open', 'under_review')
        AND (wc.doc_a_id = d.id OR wc.doc_b_id = d.id)
    ) AS has_open_conflict
  FROM public.knowledge_chunks c
  JOIN public.knowledge_documents d
    ON d.id = c.document_id AND d.organization_id = c.organization_id
  WHERE c.organization_id = p_organization_id
    AND d.status = 'indexed'
    AND d.source_status = 'active'
    AND d.superseded_by IS NULL
    AND d.publication_audience = 'customer'
    AND to_tsvector('simple', coalesce(c.chunk_content, '')) @@ search_query
  ORDER BY has_open_conflict ASC, score DESC, d.version DESC, d.id, c.chunk_index
  LIMIT least(15, greatest(1, coalesce(p_limit, 6)));
END;
$$;

-- 5. Generalized outbox event cancellation RPC (prevents canceling active leased execution)
CREATE OR REPLACE FUNCTION public.sxie_cancel_outbox_event(
  p_organization_id UUID,
  p_actor_id UUID,
  p_event_id UUID,
  p_reason TEXT DEFAULT 'cancelled_by_admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  ev public.workspace_event_outbox%ROWTYPE;
BEGIN
  PERFORM 1 FROM public.organization_members
  WHERE organization_id = p_organization_id
    AND user_id = p_actor_id
    AND role IN ('owner', 'admin')
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace administrator required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO ev
  FROM public.workspace_event_outbox
  WHERE id = p_event_id AND organization_id = p_organization_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Outbox event not found' USING ERRCODE = 'P0002';
  END IF;

  IF ev.status NOT IN ('pending', 'dead_letter') THEN
    RAISE EXCEPTION 'Only pending or dead-letter events can be cancelled safely' USING ERRCODE = '55000';
  END IF;

  UPDATE public.workspace_event_outbox
  SET status = 'cancelled',
      dead_letter_reason = left(coalesce(nullif(btrim(p_reason), ''), 'cancelled_by_admin'), 200),
      lease_token = NULL,
      lease_expires_at = NULL
  WHERE id = ev.id
  RETURNING * INTO ev;

  RETURN jsonb_build_object('eventId', ev.id, 'status', ev.status, 'reason', ev.dead_letter_reason);
END;
$$;

REVOKE ALL ON FUNCTION
  public.sxie_resolve_knowledge_conflict(UUID, UUID, UUID, TEXT, UUID, TEXT, TEXT, TEXT),
  public.sxie_customer_grounded_knowledge(UUID, TEXT, INTEGER),
  public.sxie_cancel_outbox_event(UUID, UUID, UUID, TEXT)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.sxie_resolve_knowledge_conflict(UUID, UUID, UUID, TEXT, UUID, TEXT, TEXT, TEXT),
  public.sxie_customer_grounded_knowledge(UUID, TEXT, INTEGER),
  public.sxie_cancel_outbox_event(UUID, UUID, UUID, TEXT)
  TO service_role;

NOTIFY pgrst, 'reload schema';

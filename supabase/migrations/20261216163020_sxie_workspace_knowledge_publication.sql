ALTER TABLE public.knowledge_documents
  ADD COLUMN IF NOT EXISTS sxie_request_fingerprint TEXT,
  ADD COLUMN IF NOT EXISTS publication_audience TEXT NOT NULL DEFAULT 'customer'
    CHECK (publication_audience IN ('customer', 'staff'));

-- Workspace writes go through the server. Existing personal clients may still
-- write rows whose owner and document scope agree without changing lifecycle metadata.
DROP POLICY IF EXISTS sxie_personal_document_writes ON public.knowledge_documents;
CREATE POLICY sxie_personal_document_writes ON public.knowledge_documents AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (
    organization_id IS NULL AND source_status = 'active' AND version = 1
    AND content_hash IS NULL AND superseded_by IS NULL AND verified_at IS NULL
    AND sxie_request_fingerprint IS NULL AND publication_audience = 'customer'
  );
DROP POLICY IF EXISTS sxie_personal_document_update ON public.knowledge_documents;
CREATE POLICY sxie_personal_document_update ON public.knowledge_documents AS RESTRICTIVE
  FOR UPDATE TO authenticated USING (organization_id IS NULL);
DROP POLICY IF EXISTS sxie_personal_document_delete ON public.knowledge_documents;
CREATE POLICY sxie_personal_document_delete ON public.knowledge_documents AS RESTRICTIVE
  FOR DELETE TO authenticated USING (organization_id IS NULL);

DROP POLICY IF EXISTS sxie_personal_chunk_insert ON public.knowledge_chunks;
CREATE POLICY sxie_personal_chunk_insert ON public.knowledge_chunks AS RESTRICTIVE
  FOR INSERT TO authenticated WITH CHECK (
    organization_id IS NULL AND EXISTS (
      SELECT 1 FROM public.knowledge_documents d
      WHERE d.id = document_id AND d.organization_id IS NULL AND d.user_id = (SELECT auth.uid())
    )
  );
DROP POLICY IF EXISTS sxie_personal_chunk_update ON public.knowledge_chunks;
CREATE POLICY sxie_personal_chunk_update ON public.knowledge_chunks AS RESTRICTIVE
  FOR UPDATE TO authenticated USING (organization_id IS NULL) WITH CHECK (
    organization_id IS NULL AND EXISTS (
      SELECT 1 FROM public.knowledge_documents d
      WHERE d.id = document_id AND d.organization_id IS NULL AND d.user_id = (SELECT auth.uid())
    )
  );
DROP POLICY IF EXISTS sxie_personal_chunk_delete ON public.knowledge_chunks;
CREATE POLICY sxie_personal_chunk_delete ON public.knowledge_chunks AS RESTRICTIVE
  FOR DELETE TO authenticated USING (organization_id IS NULL);

CREATE OR REPLACE FUNCTION public.sxie_publish_workspace_knowledge(
  p_organization_id UUID, p_actor_id UUID, p_document_id UUID,
  p_previous_document_id UUID, p_correlation_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  doc public.knowledge_documents%ROWTYPE;
  previous public.knowledge_documents%ROWTYPE;
  publication public.workspace_event_outbox%ROWTYPE;
  next_version INTEGER := 1;
  event_id UUID;
BEGIN
  PERFORM 1 FROM public.organization_members
    WHERE organization_id = p_organization_id AND user_id = p_actor_id
      AND role IN ('owner', 'admin')
    FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace administrator required' USING ERRCODE = '42501';
  END IF;

  -- Serialize publication of a lineage even when two drafts name the same predecessor.
  PERFORM pg_advisory_xact_lock(hashtextextended('sxie-knowledge:' || p_organization_id::text, 0));
  SELECT * INTO doc FROM public.knowledge_documents
    WHERE organization_id = p_organization_id AND id = p_document_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace document not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO publication FROM public.workspace_event_outbox
    WHERE organization_id = p_organization_id AND idempotency_key = 'knowledge.published:' || doc.id::text;
  IF FOUND THEN
    IF publication.payload ->> 'previousDocumentId' IS DISTINCT FROM p_previous_document_id::text THEN
      RAISE EXCEPTION 'Publication predecessor differs from the original request' USING ERRCODE = '23505';
    END IF;
    RETURN jsonb_build_object('documentId', doc.id, 'version', doc.version, 'chunkCount', doc.chunks_count,
      'sourceStatus', doc.source_status, 'eventId', publication.id);
  END IF;

  IF doc.source_status <> 'draft' OR doc.sxie_request_fingerprint IS NULL THEN
    RAISE EXCEPTION 'Only managed drafts can be published' USING ERRCODE = '55000';
  END IF;
  IF doc.chunks_count < 1 OR doc.chunks_count IS DISTINCT FROM (
    SELECT count(*)::integer FROM public.knowledge_chunks c
    WHERE c.document_id = doc.id AND c.organization_id = p_organization_id AND c.user_id = doc.user_id
  ) THEN
    RAISE EXCEPTION 'Draft chunks are incomplete' USING ERRCODE = '55000';
  END IF;

  IF p_previous_document_id IS NOT NULL THEN
    SELECT * INTO previous FROM public.knowledge_documents
      WHERE organization_id = p_organization_id AND id = p_previous_document_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Workspace predecessor not found' USING ERRCODE = 'P0002';
    END IF;
    IF previous.id = doc.id OR previous.source_status <> 'active'
      OR previous.superseded_by IS NOT NULL OR previous.status IS DISTINCT FROM 'indexed'
    THEN
      RAISE EXCEPTION 'Predecessor is no longer published' USING ERRCODE = '55000';
    END IF;
    next_version := previous.version + 1;
    UPDATE public.knowledge_documents
      SET source_status = 'archived', superseded_by = doc.id, updated_at = now()
      WHERE id = previous.id AND organization_id = p_organization_id;
  END IF;

  UPDATE public.knowledge_documents
    SET source_status = 'active', status = 'indexed', version = next_version, updated_at = now()
    WHERE id = doc.id AND organization_id = p_organization_id;

  event_id := public.sxie_enqueue_event(
    p_organization_id, 'knowledge.published', 'knowledge.published:' || doc.id::text, p_correlation_id,
    jsonb_build_object('documentId', doc.id, 'version', next_version, 'previousDocumentId', p_previous_document_id));
  RETURN jsonb_build_object('documentId', doc.id, 'version', next_version, 'chunkCount', doc.chunks_count,
    'sourceStatus', 'active', 'eventId', event_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.sxie_store_workspace_knowledge(
  p_organization_id UUID, p_actor_id UUID, p_document_id UUID,
  p_title TEXT, p_document_type TEXT, p_source_url TEXT, p_content TEXT,
  p_metadata JSONB, p_chunks JSONB, p_publish BOOLEAN, p_correlation_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  doc public.knowledge_documents%ROWTYPE;
  request_hash TEXT;
  chunk_count INTEGER;
  inserted_id UUID;
BEGIN
  PERFORM 1 FROM public.organization_members
    WHERE organization_id = p_organization_id AND user_id = p_actor_id
      AND role IN ('owner', 'admin')
    FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Workspace administrator required' USING ERRCODE = '42501';
  END IF;
  IF p_document_id IS NULL OR nullif(btrim(p_title), '') IS NULL OR nullif(btrim(p_content), '') IS NULL
    OR p_document_type IS NULL OR p_document_type NOT IN ('text', 'faq', 'url', 'pdf', 'docx')
    OR p_publish IS NULL OR jsonb_typeof(p_metadata) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_chunks) IS DISTINCT FROM 'array'
  THEN
    RAISE EXCEPTION 'Invalid workspace document' USING ERRCODE = '22023';
  END IF;
  chunk_count := jsonb_array_length(p_chunks);
  IF chunk_count < 1 OR EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_chunks) AS ch(chunk_content TEXT, token_count INTEGER, embedding JSONB)
    WHERE nullif(btrim(ch.chunk_content), '') IS NULL OR ch.token_count IS NULL OR ch.token_count < 1
      OR (ch.embedding IS NOT NULL AND jsonb_typeof(ch.embedding) <> 'object')
  ) THEN
    RAISE EXCEPTION 'Invalid document chunks' USING ERRCODE = '22023';
  END IF;

  request_hash := encode(sha256(convert_to(jsonb_build_array(
    p_title, p_document_type, p_source_url, p_content, p_metadata, p_publish
  )::text, 'UTF8')), 'hex');

  -- Order locks the same way as standalone publish (workspace before document).
  PERFORM pg_advisory_xact_lock(hashtextextended('sxie-knowledge:' || p_organization_id::text, 0));
  INSERT INTO public.knowledge_documents (
    id, organization_id, user_id, title, document_type, source_url, content, metadata,
    chunks_count, status, source_status, content_hash, sxie_request_fingerprint, publication_audience
  )
  VALUES (
    p_document_id, p_organization_id, p_actor_id, p_title, p_document_type, p_source_url, p_content, p_metadata,
    chunk_count, 'processing', 'draft', encode(sha256(convert_to(regexp_replace(btrim(p_content), '\s+', ' ', 'g'), 'UTF8')), 'hex'),
    request_hash, coalesce(p_metadata ->> 'sxieAudience', 'customer')
  )
  ON CONFLICT (id) DO NOTHING RETURNING id INTO inserted_id;
  IF inserted_id IS NULL THEN
    SELECT * INTO doc FROM public.knowledge_documents
      WHERE id = p_document_id AND organization_id = p_organization_id;
    IF NOT FOUND OR doc.user_id IS DISTINCT FROM p_actor_id
      OR doc.sxie_request_fingerprint IS DISTINCT FROM request_hash
    THEN
      RAISE EXCEPTION 'Document request ID already used' USING ERRCODE = '23505';
    END IF;
  ELSE
    INSERT INTO public.knowledge_chunks (document_id, user_id, organization_id, chunk_index, chunk_content, token_count, embedding)
    SELECT p_document_id, p_actor_id, p_organization_id, (ch.ordinality - 1)::integer,
      ch.value ->> 'chunk_content', (ch.value ->> 'token_count')::integer, nullif(ch.value -> 'embedding', 'null'::jsonb)
    FROM jsonb_array_elements(p_chunks) WITH ORDINALITY AS ch(value, ordinality);
  END IF;

  IF p_publish THEN
    RETURN public.sxie_publish_workspace_knowledge(p_organization_id, p_actor_id, p_document_id, NULL, p_correlation_id);
  END IF;
  RETURN jsonb_build_object('documentId', p_document_id, 'version', coalesce(doc.version, 1),
    'chunkCount', coalesce(doc.chunks_count, chunk_count), 'sourceStatus', coalesce(doc.source_status, 'draft'), 'eventId', NULL);
END;
$$;

-- Preserve the pre-SXIE RPC contract and filter the canonical parent before ranking.
CREATE OR REPLACE FUNCTION public.search_knowledge_chunks_fts(
  p_user_id UUID, p_org_id UUID, p_query TEXT, p_limit INTEGER DEFAULT 24
)
RETURNS TABLE (id UUID, document_id UUID, chunk_index INTEGER, chunk_content TEXT, token_count INTEGER, embedding JSONB, rank REAL)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH terms AS (
    SELECT DISTINCT token[1] AS word
    FROM regexp_matches(lower(left(p_query, 500)), '[[:alnum:]]{3,}', 'g') AS matches(token)
    ORDER BY word
    LIMIT 12
  ),
  search AS MATERIALIZED (
    SELECT coalesce(to_tsquery('simple', string_agg(quote_literal(word), ' | ')),
      plainto_tsquery('simple', left(p_query, 500))) AS tsq FROM terms
  )
  SELECT c.id, c.document_id, c.chunk_index, c.chunk_content, c.token_count, c.embedding,
    ts_rank_cd(to_tsvector('simple', coalesce(c.chunk_content, '')), search.tsq) AS score
  FROM public.knowledge_chunks c
  JOIN public.knowledge_documents d ON d.id = c.document_id
  CROSS JOIN search
  WHERE (
    (p_org_id IS NOT NULL AND c.organization_id = p_org_id AND d.organization_id = p_org_id)
    OR (p_org_id IS NULL AND p_user_id IS NOT NULL AND c.user_id = p_user_id
      AND d.user_id = p_user_id AND c.organization_id IS NULL AND d.organization_id IS NULL)
  )
    AND d.status = 'indexed' AND d.source_status = 'active' AND d.superseded_by IS NULL
    AND d.publication_audience = 'customer'
    AND to_tsvector('simple', coalesce(c.chunk_content, '')) @@ search.tsq
  ORDER BY score DESC, c.chunk_index, c.id
  LIMIT greatest(1, least(coalesce(p_limit, 24), 60));
$$;

REVOKE ALL ON FUNCTION public.sxie_store_workspace_knowledge(UUID, UUID, UUID, TEXT, TEXT, TEXT, TEXT, JSONB, JSONB, BOOLEAN, TEXT),
  public.sxie_publish_workspace_knowledge(UUID, UUID, UUID, UUID, TEXT),
  public.search_knowledge_chunks_fts(UUID, UUID, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sxie_store_workspace_knowledge(UUID, UUID, UUID, TEXT, TEXT, TEXT, TEXT, JSONB, JSONB, BOOLEAN, TEXT),
  public.sxie_publish_workspace_knowledge(UUID, UUID, UUID, UUID, TEXT),
  public.search_knowledge_chunks_fts(UUID, UUID, TEXT, INTEGER) TO service_role;

NOTIFY pgrst, 'reload schema';

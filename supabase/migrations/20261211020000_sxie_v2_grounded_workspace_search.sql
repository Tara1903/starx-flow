-- Staff retrieval against the canonical knowledge library. Membership, source
-- eligibility, and ranking are evaluated against the same database snapshot.
CREATE OR REPLACE FUNCTION public.sxie_search_workspace_knowledge(
  p_organization_id UUID, p_actor_id UUID, p_query TEXT, p_limit INTEGER DEFAULT 5
)
RETURNS TABLE (
  chunk_id UUID, document_id UUID, title TEXT, source_url TEXT,
  content TEXT, version INTEGER, verified_at TIMESTAMPTZ, rank REAL
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  search_query tsquery;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = p_organization_id AND m.user_id = p_actor_id
  ) THEN
    RAISE EXCEPTION 'Workspace membership required' USING ERRCODE = '42501';
  END IF;

  WITH terms AS (
    SELECT DISTINCT token
    FROM regexp_matches(lower(left(p_query, 500)), '[[:alnum:]]{2,}', 'g') AS match(token)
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
  SELECT c.id, d.id, d.title, d.source_url, c.chunk_content, d.version, d.verified_at,
    ts_rank_cd(to_tsvector('simple', coalesce(c.chunk_content, '')), search_query) AS score
  FROM public.knowledge_chunks c
  JOIN public.knowledge_documents d
    ON d.id = c.document_id AND d.organization_id = c.organization_id
  WHERE c.organization_id = p_organization_id
    AND d.status = 'indexed'
    AND d.source_status = 'active'
    AND d.superseded_by IS NULL
    AND to_tsvector('simple', coalesce(c.chunk_content, '')) @@ search_query
  ORDER BY score DESC, d.id, c.chunk_index, c.id
  LIMIT least(15, greatest(1, coalesce(p_limit, 5)));
END;
$$;

REVOKE ALL ON FUNCTION public.sxie_search_workspace_knowledge(UUID, UUID, TEXT, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sxie_search_workspace_knowledge(UUID, UUID, TEXT, INTEGER)
  TO service_role;

NOTIFY pgrst, 'reload schema';

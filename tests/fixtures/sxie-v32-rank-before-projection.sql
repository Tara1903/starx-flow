-- Rank the full eligible corpus with the existing order before projecting text and embeddings.
-- Both stages run under the caller's existing row security and in the same statement snapshot.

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
  strict_query tsquery;
  broad_query tsquery;
  row_limit INTEGER := least(15, greatest(1, coalesce(p_limit, 5)));
  strict_hits INTEGER := 0;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = p_organization_id AND m.user_id = p_actor_id
  ) THEN
    RAISE EXCEPTION 'Workspace membership required' USING ERRCODE = '42501';
  END IF;

  strict_query := plainto_tsquery('simple', left(coalesce(p_query, ''), 500));
  IF strict_query IS NULL OR strict_query::text = '' THEN
    RETURN;
  END IF;
  broad_query := replace(strict_query::text, ' & ', ' | ')::tsquery;

  IF strict_query::text <> broad_query::text THEN
    RETURN QUERY
    WITH ranked AS MATERIALIZED (
      SELECT c.id AS chunk_id, c.document_id, d.version, c.chunk_index, ts_rank(c.tsv, strict_query) AS score
      FROM public.knowledge_chunks c
      JOIN public.knowledge_documents d
        ON d.id = c.document_id AND d.organization_id = c.organization_id
      WHERE c.organization_id = p_organization_id
        AND d.status = 'indexed'
        AND d.source_status = 'active'
        AND d.superseded_by IS NULL
        AND c.tsv @@ strict_query
      ORDER BY score DESC, d.version DESC NULLS LAST, c.document_id, c.chunk_index, c.id
      LIMIT row_limit
    )
    SELECT r.chunk_id, r.document_id, d.title, d.source_url, c.chunk_content, r.version, d.verified_at, r.score
    FROM ranked r
    JOIN public.knowledge_chunks c ON c.id = r.chunk_id
    JOIN public.knowledge_documents d ON d.id = r.document_id
    ORDER BY r.score DESC, r.version DESC NULLS LAST, r.document_id, r.chunk_index, r.chunk_id;

    GET DIAGNOSTICS strict_hits = ROW_COUNT;
    IF strict_hits > 0 THEN
      RETURN;
    END IF;
  END IF;

  RETURN QUERY
  WITH ranked AS MATERIALIZED (
    SELECT c.id AS chunk_id, c.document_id, d.version, c.chunk_index, ts_rank(c.tsv, broad_query) AS score
    FROM public.knowledge_chunks c
    JOIN public.knowledge_documents d
      ON d.id = c.document_id AND d.organization_id = c.organization_id
    WHERE c.organization_id = p_organization_id
      AND d.status = 'indexed'
      AND d.source_status = 'active'
      AND d.superseded_by IS NULL
      AND c.tsv @@ broad_query
    ORDER BY score DESC, d.version DESC NULLS LAST, c.document_id, c.chunk_index, c.id
    LIMIT row_limit
  )
  SELECT r.chunk_id, r.document_id, d.title, d.source_url, c.chunk_content, r.version, d.verified_at, r.score
  FROM ranked r
  JOIN public.knowledge_chunks c ON c.id = r.chunk_id
  JOIN public.knowledge_documents d ON d.id = r.document_id
  ORDER BY r.score DESC, r.version DESC NULLS LAST, r.document_id, r.chunk_index, r.chunk_id;
END;
$$;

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
  strict_query tsquery;
  broad_query tsquery;
  row_limit INTEGER := least(15, greatest(1, coalesce(p_limit, 6)));
  strict_hits INTEGER := 0;
  conflict_doc_ids UUID[];
BEGIN
  strict_query := plainto_tsquery('simple', left(coalesce(p_query, ''), 500));
  IF strict_query IS NULL OR strict_query::text = '' THEN
    RETURN;
  END IF;
  broad_query := replace(strict_query::text, ' & ', ' | ')::tsquery;

  SELECT coalesce(array_agg(DISTINCT x.doc_id), ARRAY[]::uuid[])
  INTO conflict_doc_ids
  FROM (
    SELECT wc.doc_a_id AS doc_id
    FROM public.workspace_knowledge_conflicts wc
    WHERE wc.organization_id = p_organization_id
      AND wc.status IN ('open', 'under_review')
      AND wc.doc_a_id IS NOT NULL
    UNION ALL
    SELECT wc.doc_b_id AS doc_id
    FROM public.workspace_knowledge_conflicts wc
    WHERE wc.organization_id = p_organization_id
      AND wc.status IN ('open', 'under_review')
      AND wc.doc_b_id IS NOT NULL
  ) x;

  IF strict_query::text <> broad_query::text THEN
    RETURN QUERY
    WITH ranked AS MATERIALIZED (
      SELECT c.id AS chunk_id, c.document_id, d.version, c.chunk_index,
            ts_rank(c.tsv, strict_query) AS score, (c.document_id = ANY(conflict_doc_ids)) AS has_open_conflict
      FROM public.knowledge_chunks c
      JOIN public.knowledge_documents d
        ON d.id = c.document_id AND d.organization_id = c.organization_id
      WHERE c.organization_id = p_organization_id
        AND d.status = 'indexed'
        AND d.source_status = 'active'
        AND d.superseded_by IS NULL
        AND d.publication_audience = 'customer'
        AND c.tsv @@ strict_query
      ORDER BY has_open_conflict ASC, score DESC, d.version DESC NULLS LAST, c.document_id, c.chunk_index
      LIMIT row_limit
    )
    SELECT r.chunk_id, r.document_id, d.title, d.source_url, c.chunk_content, r.version, r.score, r.has_open_conflict
    FROM ranked r
    JOIN public.knowledge_chunks c ON c.id = r.chunk_id
    JOIN public.knowledge_documents d ON d.id = r.document_id
    ORDER BY r.has_open_conflict ASC, r.score DESC, r.version DESC NULLS LAST, r.document_id, r.chunk_index;

    GET DIAGNOSTICS strict_hits = ROW_COUNT;
    IF strict_hits > 0 THEN
      RETURN;
    END IF;
  END IF;

  RETURN QUERY
  WITH ranked AS MATERIALIZED (
    SELECT c.id AS chunk_id, c.document_id, d.version, c.chunk_index,
          ts_rank(c.tsv, broad_query) AS score, (c.document_id = ANY(conflict_doc_ids)) AS has_open_conflict
    FROM public.knowledge_chunks c
    JOIN public.knowledge_documents d
      ON d.id = c.document_id AND d.organization_id = c.organization_id
    WHERE c.organization_id = p_organization_id
      AND d.status = 'indexed'
      AND d.source_status = 'active'
      AND d.superseded_by IS NULL
      AND d.publication_audience = 'customer'
      AND c.tsv @@ broad_query
    ORDER BY has_open_conflict ASC, score DESC, d.version DESC NULLS LAST, c.document_id, c.chunk_index
    LIMIT row_limit
  )
  SELECT r.chunk_id, r.document_id, d.title, d.source_url, c.chunk_content, r.version, r.score, r.has_open_conflict
  FROM ranked r
  JOIN public.knowledge_chunks c ON c.id = r.chunk_id
  JOIN public.knowledge_documents d ON d.id = r.document_id
  ORDER BY r.has_open_conflict ASC, r.score DESC, r.version DESC NULLS LAST, r.document_id, r.chunk_index;
END;
$$;

CREATE OR REPLACE FUNCTION public.search_knowledge_chunks_fts(
  p_user_id UUID, p_org_id UUID, p_query TEXT, p_limit INTEGER DEFAULT 24
)
RETURNS TABLE (id UUID, document_id UUID, chunk_index INTEGER, chunk_content TEXT, token_count INTEGER, embedding JSONB, rank REAL)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  strict_query tsquery;
  broad_query tsquery;
  row_limit INTEGER := least(50, greatest(1, coalesce(p_limit, 24)));
  strict_hits INTEGER := 0;
BEGIN
  strict_query := plainto_tsquery('simple', left(coalesce(p_query, ''), 500));
  IF strict_query IS NULL OR strict_query::text = '' THEN
    RETURN;
  END IF;
  broad_query := replace(strict_query::text, ' & ', ' | ')::tsquery;

  IF strict_query::text <> broad_query::text THEN
    RETURN QUERY
    WITH ranked AS MATERIALIZED (
      SELECT kc.id AS chunk_id, kc.document_id, kc.chunk_index, ts_rank(kc.tsv, strict_query) AS score
      FROM public.knowledge_chunks kc
      JOIN public.knowledge_documents d
        ON d.id = kc.document_id AND (d.organization_id = p_org_id OR (p_org_id IS NULL AND d.organization_id IS NULL))
      WHERE (
          (p_org_id IS NOT NULL AND kc.organization_id = p_org_id)
          OR (p_org_id IS NULL AND kc.user_id = p_user_id AND kc.organization_id IS NULL)
        )
        AND d.status = 'indexed'
        AND d.source_status = 'active'
        AND d.superseded_by IS NULL
        AND d.publication_audience = 'customer'
        AND kc.tsv @@ strict_query
      ORDER BY score DESC, kc.document_id, kc.chunk_index
      LIMIT row_limit
    )
    SELECT r.chunk_id, r.document_id, r.chunk_index, c.chunk_content, c.token_count, c.embedding, r.score
    FROM ranked r
    JOIN public.knowledge_chunks c ON c.id = r.chunk_id
    ORDER BY r.score DESC, r.document_id, r.chunk_index;

    GET DIAGNOSTICS strict_hits = ROW_COUNT;
    IF strict_hits > 0 THEN
      RETURN;
    END IF;
  END IF;

  RETURN QUERY
  WITH ranked AS MATERIALIZED (
    SELECT kc.id AS chunk_id, kc.document_id, kc.chunk_index, ts_rank(kc.tsv, broad_query) AS score
    FROM public.knowledge_chunks kc
    JOIN public.knowledge_documents d
      ON d.id = kc.document_id AND (d.organization_id = p_org_id OR (p_org_id IS NULL AND d.organization_id IS NULL))
    WHERE (
        (p_org_id IS NOT NULL AND kc.organization_id = p_org_id)
        OR (p_org_id IS NULL AND kc.user_id = p_user_id AND kc.organization_id IS NULL)
      )
      AND d.status = 'indexed'
      AND d.source_status = 'active'
      AND d.superseded_by IS NULL
      AND d.publication_audience = 'customer'
      AND kc.tsv @@ broad_query
    ORDER BY score DESC, kc.document_id, kc.chunk_index
    LIMIT row_limit
  )
  SELECT r.chunk_id, r.document_id, r.chunk_index, c.chunk_content, c.token_count, c.embedding, r.score
  FROM ranked r
  JOIN public.knowledge_chunks c ON c.id = r.chunk_id
  ORDER BY r.score DESC, r.document_id, r.chunk_index;
END;
$$;

NOTIFY pgrst, 'reload schema';

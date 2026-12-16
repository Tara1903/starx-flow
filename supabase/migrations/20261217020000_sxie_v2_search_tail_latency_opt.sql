-- ==============================================================================
-- STARX INTELLIGENCE ENGINE 2.0 — SEARCH TAIL-LATENCY OPTIMIZATION
-- Eliminates repeated per-row to_tsvector() recomputation and unbounded 9,600-row
-- scoring sorts on broad queries by:
--   1. Maintaining a stored tsvector column `tsv` + GIN index on `knowledge_chunks`
--   2. Prioritizing conjunctive (&) matches first before disjunctive (|) fallback
--   3. Bounding scored candidate sets to top 160 active workspace chunks prior to rank/EXISTS
-- Preserves exact security, membership, draft/staff exclusion, and RPC signatures.
-- ==============================================================================

ALTER TABLE public.knowledge_chunks
  ADD COLUMN IF NOT EXISTS tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', coalesce(chunk_content, ''))) STORED;

ALTER TABLE public.kg_entities
  ADD COLUMN IF NOT EXISTS lead_id UUID;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'leads'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.kg_entities'::regclass AND conname = 'fk_kg_entities_lead_cascade'
  ) THEN
    ALTER TABLE public.kg_entities
      ADD CONSTRAINT fk_kg_entities_lead_cascade
      FOREIGN KEY (lead_id) REFERENCES public.leads(id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_kg_entities_org_lead
  ON public.kg_entities (organization_id, lead_id)
  WHERE lead_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_tsv_gin
  ON public.knowledge_chunks USING GIN (tsv);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_org_doc_idx
  ON public.knowledge_chunks (organization_id, document_id, chunk_index)
  WHERE organization_id IS NOT NULL;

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

  WITH terms AS (
    SELECT DISTINCT token[1] AS tok
    FROM regexp_matches(lower(left(coalesce(p_query, ''), 500)), '[[:alnum:]]{2,}', 'g') AS match(token)
    ORDER BY tok
    LIMIT 16
  )
  SELECT
    to_tsquery('simple', string_agg(quote_literal(tok), ' & ')),
    to_tsquery('simple', string_agg(quote_literal(tok), ' | '))
  INTO strict_query, broad_query
  FROM terms;

  IF broad_query IS NULL THEN
    RETURN;
  END IF;

  -- Fast conjunctive (&) path first when multi-term query yields selective hits
  IF strict_query IS NOT NULL AND strict_query::text <> broad_query::text THEN
    RETURN QUERY
    WITH bounded AS (
      SELECT c.id, c.document_id, c.chunk_index, c.chunk_content, c.tsv,
        d.title, d.source_url, d.version, d.verified_at
      FROM public.knowledge_chunks c
      JOIN public.knowledge_documents d
        ON d.id = c.document_id AND d.organization_id = c.organization_id
      WHERE c.organization_id = p_organization_id
        AND d.status = 'indexed'
        AND d.source_status = 'active'
        AND d.superseded_by IS NULL
        AND c.tsv @@ strict_query
      LIMIT 160
    )
    SELECT b.id, b.document_id, b.title, b.source_url, b.chunk_content, b.version, b.verified_at,
      ts_rank_cd(b.tsv, strict_query) AS score
    FROM bounded b
    ORDER BY score DESC, b.document_id, b.chunk_index, b.id
    LIMIT row_limit;

    GET DIAGNOSTICS strict_hits = ROW_COUNT;
    IF strict_hits > 0 THEN
      RETURN;
    END IF;
  END IF;

  RETURN QUERY
  WITH bounded AS (
    SELECT c.id, c.document_id, c.chunk_index, c.chunk_content, c.tsv,
      d.title, d.source_url, d.version, d.verified_at
    FROM public.knowledge_chunks c
    JOIN public.knowledge_documents d
      ON d.id = c.document_id AND d.organization_id = c.organization_id
    WHERE c.organization_id = p_organization_id
      AND d.status = 'indexed'
      AND d.source_status = 'active'
      AND d.superseded_by IS NULL
      AND c.tsv @@ broad_query
    LIMIT 160
  )
  SELECT b.id, b.document_id, b.title, b.source_url, b.chunk_content, b.version, b.verified_at,
    ts_rank_cd(b.tsv, broad_query) AS score
  FROM bounded b
  ORDER BY score DESC, b.document_id, b.chunk_index, b.id
  LIMIT row_limit;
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
BEGIN
  WITH terms AS (
    SELECT DISTINCT token[1] AS tok
    FROM regexp_matches(lower(left(coalesce(p_query, ''), 500)), '[[:alnum:]]{2,}', 'g') AS match(token)
    ORDER BY tok
    LIMIT 16
  )
  SELECT
    to_tsquery('simple', string_agg(quote_literal(tok), ' & ')),
    to_tsquery('simple', string_agg(quote_literal(tok), ' | '))
  INTO strict_query, broad_query
  FROM terms;

  IF broad_query IS NULL THEN
    RETURN;
  END IF;

  IF strict_query IS NOT NULL AND strict_query::text <> broad_query::text THEN
    RETURN QUERY
    WITH bounded AS (
      SELECT c.id, c.document_id, c.chunk_index, c.chunk_content, c.tsv,
        d.title, d.source_url, d.version
      FROM public.knowledge_chunks c
      JOIN public.knowledge_documents d
        ON d.id = c.document_id AND d.organization_id = c.organization_id
      WHERE c.organization_id = p_organization_id
        AND d.status = 'indexed'
        AND d.source_status = 'active'
        AND d.superseded_by IS NULL
        AND d.publication_audience = 'customer'
        AND c.tsv @@ strict_query
      LIMIT 160
    )
    SELECT
      b.id,
      b.document_id,
      b.title,
      b.source_url,
      b.chunk_content,
      b.version,
      ts_rank_cd(b.tsv, strict_query) AS score,
      EXISTS (
        SELECT 1 FROM public.workspace_knowledge_conflicts wc
        WHERE wc.organization_id = p_organization_id
          AND wc.status IN ('open', 'under_review')
          AND (wc.doc_a_id = b.document_id OR wc.doc_b_id = b.document_id)
      ) AS has_open_conflict
    FROM bounded b
    ORDER BY has_open_conflict ASC, score DESC, b.version DESC, b.document_id, b.chunk_index
    LIMIT row_limit;

    GET DIAGNOSTICS strict_hits = ROW_COUNT;
    IF strict_hits > 0 THEN
      RETURN;
    END IF;
  END IF;

  RETURN QUERY
  WITH bounded AS (
    SELECT c.id, c.document_id, c.chunk_index, c.chunk_content, c.tsv,
      d.title, d.source_url, d.version
    FROM public.knowledge_chunks c
    JOIN public.knowledge_documents d
      ON d.id = c.document_id AND d.organization_id = c.organization_id
    WHERE c.organization_id = p_organization_id
      AND d.status = 'indexed'
      AND d.source_status = 'active'
      AND d.superseded_by IS NULL
      AND d.publication_audience = 'customer'
      AND c.tsv @@ broad_query
    LIMIT 160
  )
  SELECT
    b.id,
    b.document_id,
    b.title,
    b.source_url,
    b.chunk_content,
    b.version,
    ts_rank_cd(b.tsv, broad_query) AS score,
    EXISTS (
      SELECT 1 FROM public.workspace_knowledge_conflicts wc
      WHERE wc.organization_id = p_organization_id
        AND wc.status IN ('open', 'under_review')
        AND (wc.doc_a_id = b.document_id OR wc.doc_b_id = b.document_id)
    ) AS has_open_conflict
  FROM bounded b
  ORDER BY has_open_conflict ASC, score DESC, b.version DESC, b.document_id, b.chunk_index
  LIMIT row_limit;
END;
$$;

-- Also optimize search_knowledge_chunks_fts cleanly with stored tsv column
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
    SELECT DISTINCT token[1] AS tok
    FROM regexp_matches(lower(left(coalesce(p_query, ''), 500)), '[[:alnum:]]{2,}', 'g') AS match(token)
    ORDER BY tok
    LIMIT 16
  ),
  q AS (
    SELECT to_tsquery('simple', string_agg(quote_literal(tok), ' | ')) AS tsq
    FROM terms
  ),
  bounded AS (
    SELECT kc.id, kc.document_id, kc.chunk_index, kc.chunk_content, kc.token_count, kc.embedding, kc.tsv, q.tsq
    FROM public.knowledge_chunks kc
    CROSS JOIN q
    JOIN public.knowledge_documents d ON d.id = kc.document_id AND d.organization_id IS NOT DISTINCT FROM kc.organization_id
    WHERE q.tsq IS NOT NULL
      AND (
        (p_org_id IS NOT NULL AND kc.organization_id = p_org_id)
        OR (p_org_id IS NULL AND kc.user_id = p_user_id AND kc.organization_id IS NULL)
      )
      AND d.status = 'indexed'
      AND d.source_status = 'active'
      AND d.superseded_by IS NULL
      AND d.publication_audience = 'customer'
      AND kc.tsv @@ q.tsq
    LIMIT 160
  )
  SELECT b.id, b.document_id, b.chunk_index, b.chunk_content, b.token_count, b.embedding,
    ts_rank_cd(b.tsv, b.tsq) AS rank
  FROM bounded b
  ORDER BY rank DESC
  LIMIT least(50, greatest(1, coalesce(p_limit, 24)));
$$;

NOTIFY pgrst, 'reload schema';

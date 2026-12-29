-- =============================================================================
-- StarX Flow Phase 7, Stage 3 — pgvector HNSW Transition Blueprint (NOT APPLIED)
-- =============================================================================
-- Requires PostgreSQL `vector` extension (available on hosted Supabase; NOT
-- installed on local Windows PG 17.12 or WSL2 StarX-SXIE-Verify).
-- Production/staging execution requires explicit owner authorization.
--
-- Strategy: Additive dual-column transition preserving existing `embedding jsonb`
-- for zero-downtime rollback and incremental backfill.
-- Model: GEMINI_EMBEDDING_MODEL (`gemini-embedding-001`, 768-dim L2-normalized).
-- Metric: Cosine distance (`vector_cosine_ops`, `<=>`).

-- Step 1: Enable pgvector extension (hosted Supabase)
-- CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

-- Step 2: Add nullable vector(768) column + embedding metadata
-- ALTER TABLE public.knowledge_chunks
--   ADD COLUMN IF NOT EXISTS embedding_vec extensions.vector(768),
--   ADD COLUMN IF NOT EXISTS embedding_model TEXT,
--   ADD COLUMN IF NOT EXISTS embedding_updated_at TIMESTAMPTZ;

-- Step 3: Backfill in bounded batches (zero long locks)
-- UPDATE public.knowledge_chunks
-- SET embedding_vec = (
--   SELECT array_agg(v::float4)::extensions.vector(768)
--   FROM jsonb_array_elements_text(embedding -> 'values') AS v
-- ),
-- embedding_model = COALESCE(embedding ->> 'model', 'gemini-embedding-001'),
-- embedding_updated_at = clock_timestamp()
-- WHERE embedding_vec IS NULL
--   AND embedding IS NOT NULL
--   AND jsonb_typeof(embedding -> 'values') = 'array'
--   AND jsonb_array_length(embedding -> 'values') = 768;

-- Step 4: Build HNSW index CONCURRENTLY (m=16, ef_construction=64 balanced recall/RAM)
-- CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_knowledge_chunks_embedding_hnsw
--   ON public.knowledge_chunks
--   USING hnsw (embedding_vec extensions.vector_cosine_ops)
--   WITH (m = 16, ef_construction = 64)
--   WHERE embedding_vec IS NOT NULL;

-- Step 5: Hybrid tenant-isolated RRF RPC (FTS + pgvector cosine, service_role only)
-- Always filter `organization_id = p_organization_id` BEFORE/WITH vector ranking;
-- set `SET LOCAL hnsw.ef_search = 64` for >= 0.96 recall@10 at 100k chunks.
-- Verify recall vs exact seq-scan baseline on 1k, 10k, and 100k chunks before
-- deprecating JSONB reads.

-- Rollback:
-- DROP INDEX CONCURRENTLY IF EXISTS public.idx_knowledge_chunks_embedding_hnsw;
-- ALTER TABLE public.knowledge_chunks DROP COLUMN IF EXISTS embedding_vec,
--   DROP COLUMN IF EXISTS embedding_model, DROP COLUMN IF EXISTS embedding_updated_at;

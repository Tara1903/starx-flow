# SQL Knowledge Search Tail-Latency Investigation (`EXPLAIN ANALYZE`)

## 1. Observed Regression vs Post-Fix Equivalent Benchmark
Dataset: **9,600 synthetic chunks** (`120` indexed active documents × `80` chunks), `5`-query mix (`teeth whitening price`, `whitening laser 180`, `cancellation policy hours`, `consultation reference`, `package cost`), `10` warmup iterations + `100` measured iterations (`tests/test-sxie-performance-bench.ts`), `@electric-sql/pglite` WASM.

| Metric | Before Fix (`20261217010000`) | After Fix (`20261217020000`) | Speedup |
|---|---|---|---|
| **Staff Search p50 / p90 / p95 / p99 / Max** | `2.363 ms` / — / `291.755 ms` / `292.781 ms` / — | **`1.830 ms` / `3.299 ms` / `3.629 ms` / `4.887 ms` / `4.887 ms`** (`453.1 QPS`, `0` errors) | **80.4× lower p95** |
| **Customer Grounded Search p50 / p90 / p95 / p99 / Max** | `2.294 ms` / — / `330.135 ms` / `336.236 ms` / — | **`1.994 ms` / `3.384 ms` / `3.757 ms` / `7.067 ms` / `7.067 ms`** (`441.5 QPS`, `0` errors) | **87.9× lower p95** |
| **Legacy `search_knowledge_chunks_fts`** | `20.9 ms` p50 / `79.1 ms` p95 | **`2.269 ms` p50 / `2.726 ms` p90 / `2.907 ms` p95 / `3.690 ms` max** (`460.3 QPS`) | **27.2× lower p95** |
| **Cold First Query (Post-DDL/Seed)** | N/A (unseparated) | Staff: **`11.027 ms`**, Customer: **`11.740 ms`** | Bounded & fast |

## 2. Root Cause Confirmed via `EXPLAIN (ANALYZE, BUFFERS)`
Running individual queries inside `diag-tail-latency.ts` established the exact cause of the `291–330 ms` p95 spike:
1. Four selective queries (`matchingRows = 1`) ran in `2.3–9.8 ms` via `Bitmap Index Scan`.
2. The broad query `'consultation reference'` matched **9,599 of 9,600 chunks**, causing Postgres to switch from GIN Bitmap Scan to a full `Seq Scan` (`53.05 ms`), recomputing **`to_tsvector('simple', coalesce(chunk_content, ''))`** twice per row (in `WHERE` and again in `ORDER BY ts_rank_cd(...)` across all 9,599 rows = `124.20 ms` execution time, plus `EXISTS (workspace_knowledge_conflicts)` subquery evaluations in customer search = `~330 ms` when repeated in JS loop).

## 3. Applied Fix ([20261217020000_sxie_v2_search_tail_latency_opt.sql](file:///c:/Web%20Apps/starx-flow/supabase/migrations/20261217020000_sxie_v2_search_tail_latency_opt.sql))
- Added **stored generated column** `knowledge_chunks.tsv` (`tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(chunk_content, ''))) STORED`) with GIN index `idx_knowledge_chunks_tsv_gin`, removing 100% of dynamic per-row text tokenization during query execution.
- Added conjunctive (`&`) fast-path before disjunctive (`|`) fallback when multi-term queries have selective hits, plus `LIMIT 160` candidate bounding prior to `ts_rank_cd` and conflict `EXISTS` evaluation.
- Retrieval quality verified intact (`coldStaff` & `coldCustomer` match exact `$180` whitening chunk + 8-industry eval passes `8/8`).

# Performance Baseline (`cfac2059efc1db6e0052ca272bb5e06902153918`)

Measured reproducibly via `scratch/baseline-sxie-bench.mjs` (`benchmarkTimestamp: 2026-12-16T15:37:02.550Z`) on offline Next.js/TS runtime + `@electric-sql/pglite` WASM without external network inference calls:

| Metric | Measured Baseline (`cfac205`) | Notes & Root Cause of Overhead |
|---|---|---|
| KB Ingest (30 synthetic docs, offline lexical) | `6.46 ms` total | In-memory map + synchronous chunker (`800` chars / `120` overlap); live DB inserts 1 doc + N chunks + embeds max 12 chunks. |
| Hybrid RAG Retrieval (`50` iters, `30` docs / `~120` chunks) | `p50: 0.393 ms`, `p95: 0.937 ms` | Offline fast; live Postgres path scans `120` raw chunks in JS + fires secondary `knowledge_documents` lookup when FTS adds doc IDs. |
| `AIContextAssembler.assemble` + `composeSevenLayerSystemPrompt` (`25` iters) | `p50: 5.983 ms`, `p95: 8.745 ms` | Calls `MetaCatalogService.searchProducts` unconditionally; runs `CustomIndustryService.findByIdOrName` serially after `Promise.all`; falls back to fixed `2400 ms` race timer on timeout. |
| Baseline System Prompt Size (`3` services, `2` FAQs, empty CRM) | **`~2,610` approx tokens** (`chars / 4`) | Static boilerplate industry guidance + unbudgeted layer concatenation inflates token footprint on simple turns. |
| `evaluateKnowledgeGapSignal` (`50` iters) | `10.17 ms` (`~0.20 ms` / turn) | Clean deterministic heuristic. |
| PGlite Schema + `100` event inserts + `20`-row query | DDL `10925.6 ms` (WASM boot), `100` inserts `270.9 ms` (`2.71 ms`/row), Select `14.501 ms` | Confirms relational graph/outbox indexes perform comfortably within sub-20ms per query locally. |

## SXIE 2.0 Measurable Engineering Targets (Verified via Comparative Post-Upgrade Bench)
- Reduce baseline prompt token footprint by **>=25%** (`<= 1,950` approx tokens on identical workload) via Context Engine 2.0 compression & relevance selection while retaining 100% factual service/policy recall.
- Eliminate serial `CustomIndustryService` waterfall and unnecessary Meta Catalog lookup when query intent does not require product catalog data.
- Maintain P95 offline retrieval + context orchestration overhead under `<= 15 ms` even with Knowledge Graph traversal (`depth <= 2`) + Memory selection active.
- Ensure 0 cross-tenant leaks, 0 duplicate side-effect actions under concurrent replay, and >=90% accuracy on the deterministic synthetic SXIE evaluation suite.

# Performance Baseline & Post-Optimization Benchmarks

## 1. Historical Baseline vs Measured SXIE 2.0 Numbers (Local PGlite & Offline Harness)

| Benchmark Metric | Baseline / Reference | Measured SXIE 2.0 (Latest Run) | Notes & Honest Scope |
|---|---|---|---|
| Prompt Context Assembly Tokens | `2,610` approx avg tokens (Phase 0 7-layer assembly) | `145` avg tokens (9,600-chunk perf bench) / `219` avg tokens (3-industry eval) | `92%–94%` reduction on budgeted fixture bundles via selective Catalog/KB/Graph/History capping; live multi-turn conversation payloads with long history will be larger up to the `1,500`-token hard budget |
| Staff Workspace Search (`sxie_search_workspace_knowledge`, 9,600 synthetic chunks) | Earlier median `20.9 ms`, p95 `79.1 ms` | `p50: 2.186 ms`, `p95: 267.272 ms`, `p99: 269.852 ms` (60 queries: 10 warmup + 50 measured) | Selective queries (`teeth whitening price`, `whitening laser 180`) hit ~2.2ms via GIN FTS; unselective common tokens across all 9,600 rows (`consultation reference`) dominate `p95/p99` scoring |
| Customer Grounded Search (`sxie_customer_grounded_knowledge`, 9,600 synthetic chunks) | Not implemented in Phase 0 | `p50: 2.159 ms`, `p95: 284.490 ms`, `p99: 291.029 ms` | Evaluates published customer-only eligibility + open conflict checks inline |
| Unconditional Meta Catalog Elimination | Ran `MetaCatalogService.searchProducts` on every turn | Skipped automatically when `/(price|cost|catalog|product|item|buy|order|menu|shop|stock|available|₹|\$|€)/` is absent | Removes 1 DB/catalog query + product token bloat on greetings, hours, & policy turns |
| Context Compression Latency | Phase 0 `5.983 ms` p50 | `0.03 ms` avg (`buildBudgetedContext`, 25 iterations) | Pure CPU JS/TS execution without network I/O |

## 2. Explicit Scope Disclaimer
All latency measurements above reflect local execution (`@electric-sql/pglite` WASM + offline JS runtime) and do not substitute for multi-tenant network latency against production Supabase PostgreSQL 17.6 or external Gemini/NVIDIA inference latency.

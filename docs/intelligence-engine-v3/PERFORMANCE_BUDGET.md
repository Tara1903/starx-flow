# StarX Intelligence Engine 3.0 — Performance Budget

## 1. Preserved SQL Knowledge Retrieval Targets (Local Reference Baseline on `9,600` Chunks)
- **Staff Search (`sxie_search_workspace_knowledge`):** preserve `p95 <= 5.0 ms` (reference `ce16332` sweep: `p50: 2.2 ms`, `p95: 4.039 ms`, `p99: 6.935 ms`, `388.5 QPS`).
- **Customer Grounded Search (`sxie_customer_grounded_knowledge`):** preserve `p95 <= 5.0 ms` (reference `ce16332` sweep: `p50: 2.368 ms`, `p95: 4.259 ms`, `p99: 5.863 ms`, `376.7 QPS`).
- **Legacy Search (`search_knowledge_chunks_fts`):** preserve `p95 <= 5.0 ms` (reference: `p50: 2.625 ms`, `p95: 3.275 ms`).
- **Mandatory Constraint:** Retrieval accuracy fixes in Phase 2 (for candidate truncation / ordering) MUST NOT reintroduce the `291–330 ms` tail-latency regression.

## 2. Wave-1 Rust Computation & Binding Overhead Budget
- Compare **Original TS (pre-stabilization)** vs **Stabilized TS (`ce16332`)** vs **Rust (N-API / WASM)** on identical fixtures across cold init, warm p50/p95/p99, serialization overhead, memory delta, and Throughput (QPS).
- Target non-regression for tiny inputs (binding crossing cost <= sub-millisecond threshold) and measurable >= 2x throughput / >= 40% lower CPU & memory on large text/context inputs (`> 10 KB` documents, multi-doc context assembly, high-frequency batch extraction).
- Serverless bundle constraint: keep Vercel Next.js serverless function native/WASM artifacts well within Vercel deployment limits and verify zero runtime load regression.

The December 17 PostgreSQL TCP and PGlite samples ran without query errors and exceeded the p95 target on all three SQL paths. The verified release addons also missed the throughput target. The original numerical gates remain in force. [Measured report](FINAL_ENGINEERING_REPORT.md)

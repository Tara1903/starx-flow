# StarX Intelligence Engine 3.0 — Implementation Roadmap

| Phase | Scope | Key Deliverables & Gates | Execution Status |
|---|---|---|---|
| **Phase 0** | Planning, repo inspection & 24-capability trace | 13 docs in `docs/intelligence-engine-v3/` committed on `integration/sxie-v3-wave1` | `in_progress` |
| **Phase 1** | Spatial + SXIE 2.0 consolidation & billing remediation | Merge `9b7c5c1` cleanly; fix `test-billing-entitlements.ts` + verify all 5 commercial tiers, add-ons, Creem & API/DB gates; green `npm run build` | `pending` |
| **Phase 2** | PostgreSQL reconciliation, 160-row retrieval audit & local PG check | 81-vs-34 migration ledger; read-only hosted check; retrieval accuracy suite (fixing silent truncation if confirmed); Postgres server install impact assessment | `pending` |
| **Phase 3** | TypeScript behavioral reference freeze & golden fixtures | Exact contracts (`REFERENCE_CONTRACTS.md`) + 10-category deterministic synthetic fixtures in `tests/fixtures/` | `pending` |
| **Phase 4** | Rust Anything (`v6.1.0`) & Rust toolchain verification | Repo/license/SHA-256/Windows Scoop vs Cargo verification + owner install gate | `pending` |
| **Phase 5–6** | Rust workspace scaffolding & Wave-1 crate implementation | `crates/starx-*` (Core, Knowledge, Context, Cognitive, Decision, Predictive, Contracts, Bindings) — **Gated on Phase 4 toolchain authorization** | `gated` |
| **Phase 7–9** | N-API/WASM binding integration (`typescript\|rust\|shadow`), parity & benchmarks | 100% golden + adversarial parity; cold/p50/p95/p99 comparison; Vercel bundle/OS verification | `gated` |
| **Phase 10–11** | Full regression sweep & final 9-deliverable sign-off | Web, security, billing, PQC, PGlite/Postgres, KMP Gradle, Playwright Chromium + final PASS/FAIL/BLOCKED verdict | `gated` |

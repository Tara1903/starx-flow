# Remaining blockers

| Gate | Decision | What remains |
|---|---|---|
| Native performance | FAIL | TypeScript is faster for the tested workload and no 2x throughput or 40% resource reduction was established |
| Knowledge retrieval | FAIL | Correctness 9/9. Broad 9,600-chunk p95 exceeds 5 ms |
| Durable approvals | PASS locally | Safe execution remains restricted to scoped, supported actions with a validated current policy and context |
| External reconciliation | FAIL for full scope | Local message, appointment and outbox receipts passed. Automated provider-side reschedule reconciliation remains open |
| Business workflow integration | FAIL for full scope | Decision and forecasting are on real paths. Context is comparison-only and complete provider-backed workflow benchmarking is unverified |
| Security | PASS locally | Existing RBAC, DB security, privacy and PQC fixture gates passed |
| Deployment compatibility | BLOCKED for hosted verification | Hosted preview authorization and real runtime trace verification are pending |
| Full system regression | BLOCKED for complete platform scope | The supported local web, PostgreSQL, native, Chromium and Android suites passed. iOS awaits macOS and Xcode |
| Native production adoption | FAIL | Performance and hosted acceptance gates remain open |

The tested local engineering scope did not meet the 9.7/10 acceptance target. Keep module defaults on TypeScript. No production data or deployment was modified.

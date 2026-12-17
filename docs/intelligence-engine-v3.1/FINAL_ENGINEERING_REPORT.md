# Intelligence Engine 3.1 engineering report

Wave 1 is recoverable at `refs/checkpoints/sxie-v3.1-wave1`. The canonical branch is `integration/sxie-v3-wave1`. Work used the existing local PostgreSQL, Rust and Node toolchains at ₹0 additional expenditure.

**The 9.7/10 acceptance target remains unmet.** Optimized Rust is faster than Wave 1 Rust on the median paired large-fact benchmark. TypeScript remains faster on both platforms, and the SQL retrieval latency objective remains open. TypeScript is the recommended production runtime for every module.

| Gate | Local evidence |
|---|---|
| Native performance | Windows optimized 4.98 ms versus Wave 1 Rust 6.79 ms and TypeScript 2.35 ms. Linux optimized 4.04 ms versus Wave 1 Rust 4.92 ms and TypeScript 1.92 ms |
| Retrieval | 9/9 correctness. At 9,600 chunks, 19.857 ms staff, 22.805 ms customer and 18.455 ms legacy p95 compared with 5 ms target |
| Durable approvals | Encrypted persisted snapshots, fresh-process review, state and workspace fences, expiry and one dispatch. 85 migrations replayed |
| External reconciliation | Verified durable message and local-booking receipts, atomic workflow follow-up and a controlled unknown state. Full external reschedule coverage remains open |
| Workflow integration | Existing knowledge and inbound paths, workspace booking forecast and verified context comparison. Provider-backed end-to-end performance remains open |
| Differential verification | 304/304 per native target, including 258 additional cases |
| Security | Security, RBAC, privacy and PQC regression passed locally |
| Deployment compatibility | Seven route traces and Linux x64 Node 24 replay passed, including the missing-addon fallback. Hosted runtime acceptance pending |
| Full regression | Web, PostgreSQL, Rust, Chromium and 11/11 Android shared tests passed. iOS requires macOS and Xcode |
| Native adoption | Gate failed. TypeScript remains the default |

[Native measurements](NATIVE_OPTIMIZATION_REPORT.md) · [Module decisions](MODULE_RUNTIME_SELECTION.md) · [Database profile](DATABASE_PERFORMANCE_REPORT.md) · [Durable approval evidence](DURABLE_APPROVAL_VERIFICATION.md) · [Reconciliation](EXTERNAL_RECONCILIATION_REPORT.md) · [Workflow integration](PRODUCTION_WORKFLOW_INTEGRATION.md) · [Deployment](NATIVE_DEPLOYMENT_READINESS.md) · [Parity](BEHAVIORAL_PARITY_REPORT.md) · [Verification evidence](VERIFICATION_EVIDENCE.md) · [Remaining gates](REMAINING_BLOCKERS.md) · [Recovery](RECOVERY_AND_RESUME.md)

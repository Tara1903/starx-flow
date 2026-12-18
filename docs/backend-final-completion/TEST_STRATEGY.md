# Backend Test & Verification Strategy

## 1. Existing Verification Assets (Re-runnable on Windows/PG 17.12-4)
- **Type & Build Gates (`package.json`):** `npm run lint` (`tsc --noEmit && tsx scripts/audit-design-consistency.ts`), `npm run scan:secrets`, `npm run test:security`, `npm run test:integrity`, `npm run test:seo:build`, `npm run build`.
- **Database & Migration Suites:** `tests/test-migration-replay.mjs`, `tests/test-database-security-remediation.ts`, `tests/test-sxie-postgres-tcp.mjs`, `tests/real-postgres-verification.ts`, `tests/test-sxie-concurrency.ts`, `tests/test-sxie-crash-recovery.ts`.
- **Intelligence, Parity & Native Suites:** `tests/test-sxie-native-parity.ts` (`316+` parity cases), `cargo test` / `cargo clippy` under `crates/sxie-wave1`, `tests/test-sxie-retrieval-correctness.ts`, `tests/test-sxie-behavioral-reference.ts`, `tests/test-ai-intelligence-v2.ts`, `tests/test-sxie-api-contracts.ts`.
- **Workflow, Outbox, Cron & Reconciliation:** `tests/pg-cron-scheduler-verification.ts`, `tests/cron-scheduler-remediation.ts`, `tests/test-job-batch-recovery.ts`, `tests/test-job-lease-recovery.ts`, `tests/test-sxie-workflow-performance.ts`, `tests/test-orchestrator-usage.ts`.
- **Domain & Security Suites:** `tests/test-creem-billing.ts`, `tests/test-creem-webhooks-and-lifecycle.ts`, `tests/test-billing-entitlements.ts`, `tests/test-whatsapp-webhook-security.ts`, `tests/test-web-chat-session.ts`, `tests/test-atomic-appointment-reservation.ts`, `tests/test-intake-and-gdpr.ts`, `tests/test-workspace-privacy-export.mjs`, `tests/test-post-quantum-hybrid-auth.ts`, `tests/test-protected-routes-regression.ts`.

## 2. Targeted Additions Planned
- Dedicated regression test for disputed knowledge across differently phrased keys (`"A consultation costs $42"` vs `"Consultation fee: $45"`) through ingestion -> canonical conflict projection -> `PromptComposer` -> `AIProvider.executeAgent` (`/api/ai/sandbox` + `AIOrchestrator`), asserting strict conflict qualification/abstention.
- Live free-quota AI test harness executing both **NVIDIA** and **Gemini** directly against configured keys (`LIVE_AI_EVALUATION_REPORT.md`).
- Separated backend latency & throughput benchmark across PG `17.12-4` and live HTTP (`BACKEND_PERFORMANCE_REPORT.md`).
- Post-deployment synthetic verification script targeting `https://starx-flow.runs-on.dev/` in an isolated test workspace (`PRODUCTION_VERIFICATION_REPORT.md`).

# Rust Anything Migration & Verification Strategy

**Reference Toolkit:** `https://github.com/erkamyaman/rust-anything` (Prepared, NOT executed yet per directive)

## 1. Phased Execution Workflow
1. **Repository & Workload Analysis:** Freeze golden behavior in `tests/fixtures/sxie-golden-fixtures.ts` and record baseline Postgres state + JSON envelopes + p50/p95 latencies across Tier 1–3 modules.
2. **Trace & Contract Capture:** Record deterministic TypeScript request -> DB state transition -> outbox event -> usage decrement -> audit ledger traces on synthetic workspaces (`Apex Dental`, `Luxe Hair Studio`, `Torque EV Care`). Never record live customer PII/secrets.
3. **Module-by-Module Parity (Tier 1 -> Tier 2 -> Tier 3):**
   - Port pure classifiers & token budgeters first and verify bit-identical JSON outputs against golden inputs.
   - Port PostgreSQL-backed outbox/graph/action services calling the exact existing `public.sxie_*` RPCs so zero SQL logic diverges.
4. **Side-Effect & Semantic Dual Oracle:**
   - Assert exact match on database rows, `sxie_action_executions` idempotency keys, `workspace_event_outbox` state transitions, HTTP status codes, and correlation headers.
   - For AI provider responses where natural wording varies, enforce semantic rubric assertions (`groundedAccuracy >= TS baseline`, `abstentionAccuracy == 100%`, zero staff/cross-tenant leaks).
5. **Canary Cutover & Rollback:** Route non-financial internal worker queues (`/api/cron/process-jobs` SXIE drain) and read-only retrieval behind feature flags first; rollback cleanly by routing Next.js handlers directly back to the retained TypeScript services under `src/lib/sxie/`.

## 2. Known Replay Limitations
- Replaying recorded HTTP/AI responses verifies interface contracts and downstream state machines but cannot prove behavior under novel external network failure modes or concurrent multi-node database deadlock schedules; independent fuzzing and concurrent Postgres stress tests remain mandatory at each cutover stage.

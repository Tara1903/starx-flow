# Owner review package

Candidate 79c126c4f448bc13456f091b0f38e5ec3b5b724e descends from 47c01f5 and remote main 0058e54. Inspect git diff --name-status 47c01f5..79c126c. Runtime change in src/lib/rag/multiTenantRAG.ts. Two diagnostic scripts under scripts/phase52-*.sql. Four tests covering Connect, Workforce, SXIE TCP and embedding reuse. The remaining changes are evidence and documentation. No new migration, hash to approve, environment change or deployment action required for the candidate. Preserve the 80-entry hosted ledger and current protected pipeline.

**Hold.** Obtain provider attribution, complete integrated Phase 6 tests, rerun the full gate on the combined tree and confirm deployment SHA binding. Owner approval is required before M18. Record equivalent pre-release workload, provider metrics, UTC windows, reset epochs, versions, cron and dispatch health. If separately authorized, use the protected deployment workflow and verify the alias, regional execution, auth, workspace switching, entitlement decisions, retrieval, scheduler recovery and safe customer workflow smoke checks. Use synthetic tenant fixtures only. Avoid real communications and payments.

Compare 24-hour and 72-hour windows for disk throughput, IOPS, balance, temp bytes/files, WAL, CPU, memory, request rates, errors and duration. Track diagnostics and workload mix. Escalate immediately on unauthorized access, lost events, duplicate actions, stalled recovery or critical regression. Investigate sustained matched p95 degradation above 20%, two missed minute ticks or worsening burst exhaustion. Owner-approved rollback restores the previous compatible deployment dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY after confirming identity. Recheck outstanding leases, receipts and settlement before retrying work. No schema rollback.

Run node --import tsx tests/test-phase52-embedding-reuse.ts in the isolated fixture in addition to the existing protected workflow. Preserve the original pipeline and gate denominator.

## Phase 5.2.1 superseding candidate

Candidate 1305691fe38b5afb5e43a569e823ba7af3a514d9 includes the runtime change 627837cc722eb4e9c971a8ab2a3211bacb29e126 and the corrected regression test. Compare fbab912..1305691. No additional migration, environment or pipeline change. Before review, verify the new lexical fallback against representative semantic recall, confirm the combined Phase 6 lifecycle and receive backend attribution. The owner has withheld M18 authorization. The existing rollback and observation plan remains conditional.

## Phase 5.2.2 integrated candidate (HOLD)

Superseding integrated local candidate lives on `feat/phase-5.2-phase-6-integration` `HEAD` (check `git log -n 1`), descending from `a88b5fc` (frozen Phase 6 `5e86bec` + Phase 5.2.1 `1103c2f`).

Two **local additive migrations** (NOT applied to production; hosted ledger remains `80`; require explicit owner authorization before production apply):
- `supabase/migrations/20261225010000_phase522_scheduler_retention.sql` — SHA-256 `F92B643FAA5C0916BFBD594093846E640EDCD20BB6489804C0B0A8E7A03438A9`
- `supabase/migrations/20261225020000_phase522_execution_log_scope.sql` — SHA-256 `F195AE7D9EF6A7748D4D294E8C74D294E9C6AFBA9BEA428F4`

Note before any future rollout: verify no active production tenant relies exclusively on legacy `connected_channels` rows (legacy fallback lookups were removed from WhatsApp/Instagram runtime paths for strict workspace isolation), obtain sanitized provider temp-file attribution (`SUPPORT_REQUEST.md`), keep `NEXT_PUBLIC_ENABLE_VOICE_SIMULATION` unset/`false` (D-603), and review the 2 residual Medium notes in `evidence/independent-review.md`. Production remains **HOLD**.

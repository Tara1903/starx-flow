# Requirements Traceability Matrix — Phase 5.1

| Req ID | Requirement | Primary Doc / Source | Implementation Target | Status |
|---|---|---|---|---|
| `P51-M00` | Mandatory planning gate before code/migration edits | `MASTER_SPECIFICATION.md`, `ACCEPTANCE_MATRIX.md` | No `src/` or `supabase/migrations/` modified | `AWAITING_OWNER_APPROVAL` |
| `P51-M01` | 23 governance documents + machine-readable execution state | `docs/phase-5.1-resource-efficiency/*`, `docs/development/execution-state.json` | 23 markdown docs + JSON checkpoint | `COMPLETE` |
| `P51-M02` | Bounded read-only production investigation (zero prod mutation) | `phase51-readonly-baseline.json`, `phase51-readonly-detail.json` | `DATABASE_BASELINE.md`, `QUERY_INVENTORY.md`, `INCIDENT_ANALYSIS.md` | `COMPLETE` |
| `P51-R01` | Diagnose `net._http_response` bloat / `pg_net 0.20.0` bug | `INCIDENT_ANALYSIS.md`, `ROOT_CAUSE_ANALYSIS.md` | `OPT-01` (owner Dashboard patch), `OPT-02`, `OPT-09` | `DIAGNOSED_PENDING_M04_M18` |
| `P51-R02` | Audit & deduplicate overlapping schedulers | `SCHEDULER_AUDIT.md` | `OPT-02`, `OPT-03`, `OPT-04`, `OPT-05`, `OPT-10` | `AUDITED_PENDING_M04` |
| `P51-R03` | Eliminate write amplification on `workspace_insights` & `autopilot_scheduler_state` | `WRITE_AMPLIFICATION_ANALYSIS.md` | `OPT-06`, `OPT-07`, `OPT-08` | `AUDITED_PENDING_M05` |
| `P51-R04` | Honest temporary IO attribution (no fabricated root cause) | `TEMPORARY_IO_ANALYSIS.md` | M03 24h delta + owner chart + M06 local `EXPLAIN` | `HONEST_GAP_DOCUMENTED` |
| `P51-R05` | Investigate `select_sxie_background_workspaces` & `get_starx_cron_diagnostics` | `QUERY_INVENTORY.md` | `OPT-11` (M06 local profiling) | `LOGGED_PENDING_M06` |
| `P51-R06` | Collapse Connect sequential authZ round trips | `REPOSITORY_AUDIT.md`, `ARCHITECTURE_DECISIONS.md` (`ADR-51-06`) | `OPT-12` (M08 atomic RPC) | `SCOPED_PENDING_M08` |
| `P51-R07` | Reduce idle dashboard/widget/presence polling & unfiltered Realtime | `REPOSITORY_AUDIT.md` (`ADR-51-08`) | `OPT-13`, `OPT-14`, `OPT-15` (M09) | `SCOPED_PENDING_M09` |
| `P51-R08` | Carry-forward stale `/docs/connect` `503` banner | `src/app/docs/connect/page.tsx:49` | `OPT-16` (M09) | `CONFIRMED_PENDING_M09` |
| `P51-R09` | Preserve `₹0` spend, zero destructive migrations, zero prod stats reset | `MASTER_SPECIFICATION.md`, `RISK_REGISTER.md` | Enforced across all milestones | `ENFORCED` |
| `P51-R10` | Protect RLS, tenant isolation, lease fencing, entitlements, PQC canary | `RISK_REGISTER.md`, `PERFORMANCE_TEST_STRATEGY.md` | M08/M14/M15 verification | `PROTECTED` |
| `P51-R11` | Do not touch protected owner dirty files | `REPOSITORY_AUDIT.md` §4 | Clean selective staging | `ENFORCED` |
| `P51-R12` | Recalculate weighted Sec. 22 score honestly (target `>= 9.7/10`) | `ACCEPTANCE_MATRIX.md`, `FINAL_ACCEPTANCE_REPORT.md` | M19 post-evidence closeout | `PENDING_M19` |

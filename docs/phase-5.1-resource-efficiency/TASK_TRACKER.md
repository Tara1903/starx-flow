# Task Tracker — Phase 5.1 (Updated M03–M15)

| Milestone | Status | Notes |
|---|---|---|
| `M00` | `APPROVED_CONDITIONAL` | Preserve `1m` SLA, conditional fallbacks, `7d`/`14d` local retention, `₹0`, zero prod mutations |
| `M01` | `DONE` | 23 governance docs updated with live dashboard & shared-block IO evidence |
| `M02` | `DONE` | `T0`/`T1`/`T2` read-only snapshots + catalog proof (`[REDACTED_SCRAM_VERIFIER]`) |
| `M03` | `DONE_LOCAL` | `pg_net 0.20.0` confirmed (max in image), `cron.log_run=on`, `track=top`, `0` Realtime tables, Supabase/Vercel dashboard data recorded |
| `M04` | `DONE_LOCAL` | `20261223040000` + `process-jobs/route.ts` + GHA `cron-process-jobs.yml` + `vercel.json?fallback_only=1` + slim JSON + retention flag `false` |
| `M05` | `DONE_LOCAL` | `20261223050000` + `proactiveInsightsEngine.ts` + `sxieWorker.ts` (`8q → 1 RPC`) + `proactiveEngine.ts` atomic lease |
| `M06` | `DONE_LOCAL` | `T0 → T1` temp-IO self-spill diagnosed; zero-spill snapshot + UTF-16 delta script built; quiet 24h window open |
| `M07` | `DONE_LOCAL` | 3 additive migrations verified end-to-end in real PostgreSQL (PGlite WASM), exact SHA-256 allowlist generated |
| `M08` | `DONE_LOCAL` | `20261223060000` + `enforceEntitlement.ts` (`6q → 1 RPC`) + `authContext.ts` (`7 → 1 RPC`) + `developerKeys.ts` debounced write |
| `M09` | `DONE_LOCAL` | `dashboardStore.ts`, `adminStore.ts`, `ConversationThread.tsx`, `WebChatWidget.tsx`, `widget.js/route.ts`, `/docs/connect` stale `503` fixed |
| `M10` | `DONE_LOCAL` | `lint`, `test:seo`, `test:integrity`, `test:security`, `build`, `scan:secrets`, Connect/Autopilot/Workforce/Billing/SXIE/PGlite suites |
| `M11` | `DONE_LOCAL` | `1m` vs `2m` vs `5m` gated model (`1m` recommended: `60s` SLA, `-93.3%` idle `pg_net` posts) |
| `M12` | `DONE_LOCAL` | `scripts/phase51-region-benchmark.mjs` discovered **`bom1::iad1`** (US East compute!) |
| `M13` | `DONE_LOCAL` | `scripts/phase51-db-snapshot.sql` + `scripts/phase51-compare-deltas.mjs` |
| `M14` | `DONE_LOCAL` | Independent `security-auditor` completed; `1 HIGH` + `7 MEDIUM` + `5 LOW` repaired & retested |
| `M15` | `DONE_LOCAL` | All docs updated, clean commit prepared, stopped at `M16` production approval gate |
| `M16` | `DONE` | Controlled production release `0058e54` (`hnd1`, `dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY`, ledger `80`, 3 additive migrations verified) |
| `M17` | `DONE_CONDITIONAL` | Elapsed `30.421 h` observation (`t-obs0 → t-obs24`, [`evidence/t-obs24-delta.json`](./evidence/t-obs24-delta.json)): scheduler **PASS** (`-93.2%` idle dispatches, `-87.5%` heartbeats, `0` rollbacks, `1` disk block read), **Temp IO `OPEN` (`6.52 GiB/day`, `99.95%` unattributed)** |
| `M18–M20` | `OPEN` | Execute bounded temp-IO diagnostic plan, upgrade `pg_net >= 0.20.3` when offered by Supabase, confirm Vercel filter/period, re-score |

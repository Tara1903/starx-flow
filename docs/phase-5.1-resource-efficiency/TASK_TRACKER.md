# Task Tracker — Phase 5.1

- **Current Phase Gate:** `M00_M02_PLANNING_COMPLETE_AWAITING_OWNER_APPROVAL`
- **Last Updated:** `2026-12-23`

| ID | Task | Status | Notes |
|---|---|---|---|
| `M00` | Prepare planning package & halt for owner approval | `AWAITING_APPROVAL` | Zero code/migration edits |
| `M01` | Create 23 governance docs + `execution-state.json` entry | `DONE` | All 23 files under `docs/phase-5.1-resource-efficiency/` |
| `M02` | Bounded read-only PG 17.6 baseline & detail capture + code audit | `DONE` | Verified `net._http_response` `99.31 MiB`, `pg_net 0.20.0`, WAL/CPU/RPCs, Connect hops, polling files |
| `M03` | Owner Dashboard charts + 24h non-reset delta + `pg_net` / `cron.log_run` check | `BLOCKED_ON_OWNER` | Needs owner approval & Dashboard screenshots/export |
| `M04` | Scheduler fast-path gate, cadence tiering, retention, slim JSON, dedup (`OPT-02..05,09,10`) | `PENDING_M00` | Do not start before approval |
| `M05` | Write-amp fixes: `workspace_insights`, `autopilot`, `sxie` tiering (`OPT-06..08`) | `PENDING_M00` | Do not start before approval |
| `M06` | Local PG17 profiling: `select_sxie_background_workspaces`, `get_starx_cron_diagnostics`, temp IO | `PENDING_M00` | Never `EXPLAIN ANALYZE` on prod |
| `M07` | Additive SQL migrations + local PG17 forward/rollback proof | `PENDING_M00` | — |
| `M08` | Consolidated Connect authZ RPC + `security-auditor` pass (`OPT-12`) | `PENDING_M00` | — |
| `M09` | Tenant-filtered Realtime, presence visibility guard, widget backoff, `/docs/connect` fix (`OPT-13..16`) | `PENDING_M00` | — |
| `M10` | Full CI gates (`npm ci`, `lint`, `test:seo`, `test:integrity`, `build`, suites, secret scan) | `PENDING_M00` | — |
| `M11` | Local idle/active soak & WAL/ops delta comparison | `PENDING_M00` | — |
| `M12` | Optional Vercel `bom1` vs `hnd1` evaluation (`OPT-17`) | `PENDING_M00` | Owner decision |
| `M13` | Read-only observability delta query & alert thresholds | `PENDING_M00` | — |
| `M14` | Security, RLS, tenant isolation & lease-fencing audit | `PENDING_M00` | — |
| `M15` | Independent `verifier` + `code-reviewer` audit | `PENDING_M00` | — |
| `M16` | Hosted migration preflight + owner release authorization | `PENDING_M15` | Separate prod gate |
| `M17` | Controlled GHA release + 24h post-release live delta | `PENDING_M16` | — |
| `M18` | Owner-executed `pg_net >= 0.20.3` patch verification (`OPT-01`) | `PENDING_OWNER` | — |
| `M19` | Final weighted score recalculation & report | `PENDING_M17_M18` | — |
| `M20` | Closeout commit & Phase 6 handoff | `PENDING_M19` | — |

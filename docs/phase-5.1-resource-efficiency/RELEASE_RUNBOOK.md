# Release Runbook — Phase 5.1 (M16 Owner Approval Gate)

> **STOP AT M16.** No production migration, retention deletion, Vercel region change, `pg_net` upgrade, or push/deploy has been executed.

## 1. Exact Release Candidate & Migration Allowlist (SHA-256 Verified)
- **Branch:** `feat/phase-5.1-resource-efficiency` (branched from `7c94e0a`, live `main` = `5b620fce003f9ff8025da722b8d91c918fb3c3b0`)
- **Hosted Supabase:** `iotuxpcqewdzvqzncpad` (`ap-northeast-1`, PG 17.6, ledger `77`, `max_ver = 20261223030000`)
- **3 Strictly Additive Migrations (apply in timestamp order):**

| # | Migration File | Exact SHA-256 |
|---|---|---|
| 1 | `supabase/migrations/20261223040000_phase51_scheduler_gate_and_retention.sql` | `E48013FCF459FAA4F3D5DE3F53A990D24615B6DCF5BAF3B18FAE97D6F362CE0F` |
| 2 | `supabase/migrations/20261223050000_phase51_write_amp_and_insights.sql` | `1FE546DF080EDFF7A2E3008B2CA146F66C15AD3E7525D535F8F87B5A4FCE9A88` |
| 3 | `supabase/migrations/20261223060000_phase51_connect_and_entitlements_atomic.sql` | `CCD4DF0C44292E7DC92DB2DF74748FEE248A9FF80CBA66C5D864D3B9905F88B4` |

## 2. Deployment Order (Zero Downtime)
1. **Capture `T_pre` zero-spill snapshot:** `supabase db query --linked -f scripts/phase51-db-snapshot.sql > pre.json`
2. **Apply 3 additive migrations** (ledger `77 → 80`). Verify `0` non-`service_role` grants on all 13 new functions and RLS enabled on `scheduler_health_state`.
   - *Note:* `SCHEDULER_RETENTION_ENABLED` stays **unset (`false`)** — zero production deletion occurs automatically!
3. **Merge & deploy via GitHub Actions** (`vercel-deploy.yml`, preserving `git.deploymentEnabled.main: false`).
4. **Verify live smoke checks:** `/api/health` `200`, AS/PRM `200`, unauth `/api/mcp` `401`, `/docs/connect` `200` (updated live banner), authenticated Connect read latency (`n=10` warm), GHA conditional fallback returns `{ ok: true, skipped: true, reason: 'primary_healthy' }`.
5. **Optional owner-gated follow-ups (separate approvals):**
   - Enable `SCHEDULER_RETENTION_ENABLED=true` in Vercel Prod (7d `cron.job_run_details`, 14d terminal `scheduler_dispatch_receipts`).
   - Switch Vercel Function Region from `iad1` → `sin1` / `hnd1` / `bom1` (`₹0` setting).
   - Upgrade Supabase Postgres image when **`pg_net >= 0.20.3`** becomes available (check Dashboard → Project Settings → Infrastructure).

## 3. Rollback Plan
- **App rollback:** Re-promote `dpl_9kWfi2wGiwvr5M9SH2oZvLAm1fQF` (previous live Connect V1 deployment).
- **Scheduler rollback:** Re-apply `invoke_starx_receptionist_worker()` body from `20261219050000_scheduler_dispatch_receipts.sql`.
- **Retention disable:** Unset `SCHEDULER_RETENTION_ENABLED` (instant off).
- **Connect authZ rollback:** All 3 migrations are purely additive; previous multi-query TS fallback path remains intact behind `PGRST202` check.

## 4. Required Production Observation Window
- **24-hour quiet zero-introspection window** (`T_pre` → `T_post+24h`) using `scripts/phase51-db-snapshot.sql` + `scripts/phase51-compare-deltas.mjs`.
- Pass criteria: `net.http_post` / `scheduler_dispatch_receipts` down `>= 90%`, `workspace_insights` idle updates down `>= 95%`, `autopilot_scheduler_state` idle updates down `>= 90%`, Connect p50 down materially, `temp_bytes/day` measured cleanly without diagnostic self-spill, Disk IO balance stabilizes/recovers.

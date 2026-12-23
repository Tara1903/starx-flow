# Scheduler Audit

## 1. Active Overlapping Trigger Matrix

| Trigger | Schedule | Auth Mechanism | Observed 24h Executions | Problem |
|---|---|---|---|---|
| Supabase `pg_cron` (`jobid=1`: `starx-receptionist-worker`) | `* * * * *` (`1,440/day`) | Vault Bearer `CRON_SECRET` + `x-starx-service-id: supabase-pg-cron` via `pg_net 0.20.0` | **`1,440`** (`0` failed in `cron.job_run_details`; `1,439` completed + `1` accepted + `1` failed receipt) | Sole active minute driver; writes `5` rows/updates to `cron.job_run_details` + `1` receipt row + `1` `pg_net` queue/response even when **zero** jobs exist! |
| GitHub Actions `cron-process-jobs.yml` | `*/5 * * * *` (`288/day` nominal) | Hybrid Ed25519 + ML-DSA-65 | **`4`** completed receipts | Heavily throttled by GitHub Actions; redundant overlap with `pg_cron` while preserving PQC canary capability. |
| Vercel Cron (`vercel.json`) | `0 8 * * *` (`1/day`) | Bearer `CRON_SECRET` (Hobby max 1/day) | Not broken out separately (covered inside `legacy-cron` if fired) | Redundant 3rd trigger for same route. |

> **Important Note on `migration 010` Intent:** `010_production_pg_cron_scheduler.sql` explicitly declared *"pg_cron as the SOLE production scheduler"* and expected `vercel.json` crons removed — later `vercel.json` and `cron-process-jobs.yml` were added back for PQC canary and fallback safety, resulting in 3 concurrent triggers.

## 2. Why Every Idle Tick Costs So Much Today

Even when **zero** jobs, **zero** outbox events, **zero** due catalogs, **zero** due CMS publications, and **zero** Level-5 Autopilot orgs exist:
1. `pg_cron` unconditionally inserts + updates `cron.job_run_details` **5×/min** (`7,200` WAL ops/day; `99.34 MiB` over 49.86 days).
2. `invoke_starx_receptionist_worker()` unconditionally decrypts 2 Vault secrets, queues `net.http_post(...)`, and inserts into `scheduler_dispatch_receipts` (`27.11 MiB` WAL + `1,656.3 s` DB CPU over 49.86 days).
3. `net._http_response` (`pg_net 0.20.0`) absorbs the `854`-byte JSON reply and bloats to **`99.31 MiB`** (`66.86%` of entire DB!).
4. `/api/cron/process-jobs` calls `accept_scheduler_dispatch` + `complete_scheduler_dispatch` (**2 more DB writes**) and launches **all 9 subsystems** blindly:
   - `purge_expired_intake_submissions` (`1/min` instead of `1/day`!)
   - `purge_expired_service_signing_keys` + `purge_old_service_key_audit_logs` (`1/min` instead of `1/day`!)
   - `MetaCatalogService.syncDueCatalogs` (`1/min` seq scanning `meta_catalogs`!)
   - `drainSxieBackgroundWork` (scanning 10–25 orgs × 3 sweep/reconcile RPCs + `claimDueEvents` + 8 `COUNT`s + `listOpenConflicts` + unconditional `workspace_insights` upsert!)
   - `executeDueWebsitePublications` (`1/min`)
   - `runAutopilotProactiveTick` (`2` updates on 1-row `autopilot_scheduler_state` + platform scan + policy scan!)

## 3. Recommended Target Architecture (Zero Paid Services)

1. **DB-Side Fast-Path Gate inside `invoke_starx_receptionist_worker()` (ADR-51-02):**
   - Before decrypting Vault secrets, calling `net.http_post`, or inserting `scheduler_dispatch_receipts`, perform a single lightweight `EXISTS` check against indexed partial queues:
     - `receptionist_jobs` due (`pending` / expired `processing` with `scheduled_for <= now()`), OR
     - `workspace_event_outbox` due (`pending` / expired `processing` with `next_attempt_at <= now()`), OR
     - `cms_publication_schedules` due (`scheduled` with `publish_at <= now()`) or expiring (`published` with `expires_at <= now()`), OR
     - `meta_catalogs` due for sync, OR
     - `autopilot` / `sxie` periodic sweep slot due (e.g., **every 15 min** instead of every 1 min!), OR
     - daily maintenance slot due (e.g., **1×/day** for intake/key/audit purges!).
   - If **nothing** is due, `RETURN NULL` immediately in `< 1 ms` with **zero Vault decrypt, zero `pg_net` call, zero HTTP invocation, zero `scheduler_dispatch_receipts` insert!**
2. **Cadence Separation (Preserving SLA!):**
   - **Time-critical queues** (appointment reminders, outbound retries, web chat alerts, agent executions, due CMS publish): `pg_cron` stays `*/1` (or `*/2` — owner choice in M00!) **only because idle ticks exit in `< 1 ms` inside Postgres** without touching `pg_net` or Vercel! **Wait — `cron.job_run_details` itself still fires 5 DMLs per `pg_cron` run!**
   - Therefore, compare **Option A (`*/5` `pg_cron` schedule + DB gate)** vs **Option B (`*/2` `pg_cron` schedule + DB gate)** vs **Option C (`*/1` `pg_cron` + `pg_net` gate + `cron.log_run = off` if supported on Supabase — must verify first!)**:
     - Moving `pg_cron` from `* * * * *` → **`*/5 * * * *`** immediately cuts `cron.job_run_details` DML/WAL by **`80%`** with ZERO dependency on `cron.log_run` privileges (and `10-minute` reminder/retry SLA easily fits within `5 min` unless sub-minute dispatch is required — verify SLA with owner!).
     - Even better: if `cron.log_run` is unsupported or restricted on Supabase managed PG, **scheduled daily batched retention** on `cron.job_run_details` (retain 7 days, ~`2,016` rows at `*/5` vs `71,690` rows today!) prevents unbounded growth.
3. **Deduplicate Overlapping Triggers:** Keep `github-actions-cron` strictly for **manual/scheduled PQC canary (`workflow_dispatch` or `1×/day` `dry_run=1`)** and remove redundant Vercel daily cron overlap OR keep Vercel daily cron solely as an explicit break-glass heartbeat — **single authoritative scheduler**.
4. **Slim HTTP Response Payload:** Return concise `{ ok: true, id, p, f }` (~`60–80 bytes`) on quiet ticks instead of `854 bytes`.

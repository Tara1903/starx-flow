# Root Cause Analysis

Separates **Confirmed Root Causes** (directly proven by live PG 17.6 telemetry + source code inspection) from **Unconfirmed / Hypotheses**.

## 1. Confirmed Primary Root Causes

### RC-1 — `pg_net 0.20.0` Unlogged Response Table Bloat (`HIGH` — Direct Disk IO Contributor)
- **Evidence:** Instance runs `pg_net 0.20.0` worker (`pg_stat_activity`). `net._http_response` is **`104,136,704 bytes` (`99.31 MiB` = `66.86%` of entire DB)** while holding only **`360` rows** (`306,602 bytes` total live JSON = `0.29 MiB`) → **`339.6×` bloat ratio** (`289,269 B/row` heap vs `854 B/row` content).
- **Known Upstream Bug:** `pg_net < 0.20.3` deletes expired response rows (`6h` TTL) without reporting dead-tuple statistics to PostgreSQL, preventing autovacuum from reclaiming space and forcing continuous bloated scanning/writes inside the background worker.
- **Remediation:** Owner-gated Supabase Postgres minor patch + `ALTER EXTENSION pg_net UPDATE;` to `>= 0.20.3` **AND** eliminating unnecessary `net.http_post` calls via RC-2 **AND** shrinking `/api/cron/process-jobs` response JSON from `854 B` to `< 100 B`.

### RC-2 — Unconditional Per-Minute Idle `pg_cron` + 3-Way Scheduler Overlap (`HIGH` — #1 WAL & CPU Driver)
- **Evidence:** `starx-receptionist-worker` (`* * * * *`) ran `71,689` times (`1,440/24h`, `0` failed), producing **`99.34 MiB` WAL (`55.44%`)** in `cron.job_run_details` (5 DMLs/run, no retention pruning) + **`27.11 MiB` WAL (`15.13%`)** and **`1,656.3 s` DB CPU** in `invoke_starx_receptionist_worker()` + **`1.55 MiB`** in `scheduler_dispatch_receipts` (5,401 rows in 4.7d). Plus GHA `cron-process-jobs.yml` (`*/5`, throttled to `4/24h`) and Vercel daily cron (`0 8 * * *`).
- **Remediation:** Add DB-side fast-path `EXISTS` gate in `invoke_starx_receptionist_worker()`, widen `pg_cron` cadence from `* * * * *` to `*/5 * * * *` (cuts `cron.job_run_details` DML/WAL by `80%`, subject to owner SLA confirmation), add batched `cron.job_run_details` + `scheduler_dispatch_receipts` retention (7d/14d), gate retention RPCs (`intake`, `keys`, `audit_logs`) to `1×/day`, gate `sxie`/`autopilot`/`catalog` sweeps to `15 min` (or work-present), consolidate GHA cron to PQC canary only.

### RC-3 — Unconditional `workspace_insights` & `autopilot_scheduler_state` Write Amplification (`HIGH` — `10.18%` of All WAL)
- **Evidence:** `workspace_insights` has **`12` live rows** yet sustained **`38,756` updates (`17.29 MiB` WAL = `9.65%`)** because `proactiveInsightsEngine.ts:236,290` updates `last_detected_at = now` unconditionally every minute. `autopilot_scheduler_state` has **`1` live row** yet sustained **`5,112` updates (`0.95 MiB` WAL)** because `proactiveEngine.ts:819–933` acquires & releases a write lease unconditionally even when zero orgs are eligible.
- **Remediation:** Change-detecting `IS DISTINCT FROM` upsert on `workspace_insights` + cadence-gated conditional lease on `autopilot_scheduler_state` with atomic `lease_expires_at` predicate.

### RC-4 — Unconditional 9-Subsystem Cron Fan-Out (`MEDIUM–HIGH` — #1 DB CPU Driver)
- **Evidence:** Every idle tick calls `purge_expired_intake_submissions` (`587.7 s`), `sxie_reconcile_governed_message_receipts` (`362.1 s`), `sxie_claim_events` (`253.2 s`), `claim_receptionist_jobs` (`542.0 s`), `sxie_reconcile_governed_booking_receipts` (`229.0 s`), `select_sxie_background_workspaces` (`166.6 s`, `~893` buf hits/call!), `sxie_drain_knowledge_publications` (`165.2 s`), `sxie_sweep_action_receipts` (`163.3 s`), `purge_expired_service_signing_keys` (`117.8 s`), `purge_old_service_key_audit_logs` (`109.9 s`).
- **Remediation:** Separate cadence tiers (`due work` vs `15-min sweep` vs `daily retention`) inside both the DB gate and `/api/cron/process-jobs` dispatch payload, plus investigate `select_sxie_background_workspaces` `~893` buf hits/call locally.

### RC-5 — Connect Sequential Cross-Region AuthZ Round Trips (`MEDIUM` — Latency Driver)
- **Evidence:** `authContext.ts` + `oauthServer.ts` + `enforceEntitlement.ts` perform **5–7 sequential HTTP PostgREST hops** per `/api/mcp` or `/api/developer/v1/*` request across `bom1` ↔ `ap-northeast-1`, yielding **`2.2–2.6 s` p50 / `3.0–4.3 s` p95**.
- **Remediation:** Single atomic `SECURITY DEFINER` RPC (`SET search_path = ''`, security-audited) returning token/key validity, grant/client status, member role, org status, entitlements, and rate-limit admission in **1 round trip**.

### RC-6 — Client Realtime Fan-Out & Unguarded Presence Polling (`LOW–MEDIUM` — Scaling Driver)
- **Evidence:** `dashboardStore.ts:496–511` subscribes unfiltered to ALL `messages` and `conversations` triggering immediate `fetchInboxData()` on any tenant's event alongside `6s` visible polling. `ConversationThread.tsx:220–249` pings presence every `20s` with no `visibilityState` guard. (Note: `WebChatWidget.tsx:80` & `widget.js:46` already guard `document.hidden`; `KPIGrid.tsx:42` is non-DB.)
- **Remediation:** Add `organization_id` filter + debounce/coalesce Realtime updates + lengthen fallback poll when Realtime is connected (`30s–60s`) + add `visibilityState` guard on `ConversationThread` presence ping.

## 2. Unconfirmed / Open Hypotheses (Require Further Evidence)
- **H-1 — Exact `2026-12-23 10:00 UTC` Alert Trigger:** Needs Supabase hourly Disk IO burst graph from owner.
- **H-2 — `135.80 GiB` Lifetime `temp_bytes` Gap (`99.70%` unattributed):** Could be evicted statements (`dealloc = 3`), pre-Nov-3 activity, repeated Studio/`pg-meta` introspection (`9.09 MiB/call` visible now), or migration DDL. Measure 24h delta in M03/M04!
- **H-3 — `wal_buffers_full = 55,857,598` & `wal_write = 56,273,197`:** Anomalous relative to `179.18 MiB` WAL bytes; verify PG 17 counter semantics before treating as a `wal_buffers` sizing defect.
- **H-4 — `get_starx_cron_diagnostics()` `1.63 MiB` WAL over 16 calls (`~106 KiB/call`):** Inspect whether scanning bloated `net._http_response` / `cron.job_run_details` triggers hint-bit FPIs.
- **H-5 — `select_sxie_background_workspaces` `~893` buffer hits/call on 51 rows:** Inspect `EXPLAIN` locally in M06.

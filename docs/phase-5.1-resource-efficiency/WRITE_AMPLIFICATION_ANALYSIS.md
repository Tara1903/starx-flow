# Write Amplification Analysis

Stats window: `2026-11-03T13:35:18Z` → `2026-12-23T10:13:04Z` (`49.86 days`).

## 1. Confirmed Amplification Sources

| Table / Routine | Live Rows | Total Writes (49.86d) | Amplification Factor | WAL Emitted | % of Total WAL | Root Mechanism |
|---|---|---|---|---|---|---|
| `cron.job_run_details` | `71,690` | `71,689` INS + `286,756` UPD (`4` separate `UPDATE`s/run!) | **`5.0×`** DML per tick | **`99.34 MiB`** (`104,164,404 B`) | **`55.44%`** | `pg_cron` logs every 1-min run with 5 separate WAL-logged state transitions, zero retention pruning |
| `invoke_starx_receptionist_worker()` | `scheduler_dispatch_receipts`: `5,401` (since Dec 19); `net.http_request_queue`: `71,690` INS | `71,689` calls | `1×` HTTP + `1×` receipt + `1×` response per idle tick | **`27.11 MiB`** (`28,423,572 B`) | **`15.13%`** | Unconditional dispatch via `pg_net 0.20.0` even when 0 jobs/events are due |
| `public.workspace_insights` | **`12`** | `12` INS + **`38,756` UPD** (`38,029` HOT) | **`3,229.7×`** updates per live row! | **`17.29 MiB`** (`18,125,427 B`) | **`9.65%`** | `proactiveInsightsEngine.ts:236,290` unconditionally bumps `last_detected_at = now` on every cron tick for every open insight |
| `public.scheduler_dispatch_receipts` | `5,401` (4.7d) | `5,401` INS + `8,983` UPD (`8,917` HOT) | `2.66×` DML per tick | **`1.32 MiB`** (`1,381,088 B` in `complete_scheduler_dispatch`) | `0.74%` | `dispatched` → `accepted` → `completed` logged for every idle tick |
| `public.autopilot_scheduler_state` | **`1`** | `1` INS + **`5,112` UPD** (`5,112` HOT) | **`5,112×`** updates on a single row! | **`0.95 MiB`** (`997,858 B`) | `0.53%` | `proactiveEngine.ts:819–933` acquires lease (`UPDATE` #1) and releases lease (`UPDATE` #2) every tick even with 0 eligible orgs |
| `public.meta_catalogs` | **`3`** | `3` INS + `363` UPD (`182` HOT) | `121×` updates/row | Minor | Minor | Periodic sync timestamp updates on 3 rows |
| `public.meta_catalog_products` | **`2`** | `2` INS + `154` UPD (`0` HOT) | `77×` updates/row | Minor | Minor | Check non-HOT index-column updates in M06 |

**Sum of `cron.job_run_details` + `invoke_starx_receptionist_worker` + `workspace_insights` = `143.73 MiB` / `179.18 MiB` (`80.21%` of ALL WAL!).**
Adding `complete_scheduler_dispatch` + `autopilot_scheduler_state` = **`146.00 MiB` (`81.48%` of ALL WAL!).**

## 2. Structural Problem: `HOT` Updates Still Cost WAL & Checkpoints
Although `workspace_insights` (`98.1%` HOT) and `autopilot_scheduler_state` (`100%` HOT) avoid index maintenance, **every single update still generates heap WAL records, triggers full-page images (FPIs) after each 5-minute timed checkpoint (`58,548` FPIs total!), and keeps autovacuum/autoanalyze churning on tiny tables**.

## 3. Exact `workspace_insights` Fix Pattern (M05 — After Approval)
Replace unconditional PostgREST `.upsert(...)` with a change-detecting SQL RPC or `ON CONFLICT DO UPDATE ... WHERE`:
- Update row **only when** `severity`, `title`, `evidence_json`, `metric_value`, `suggested_action`, `requires_approval`, or `status` is `IS DISTINCT FROM EXCLUDED.<col>` (with optional heartbeat refresh e.g. at most once per `24h` if UI relies on `last_detected_at` freshness).
- **Expected reduction:** **`> 99%`** of idle `workspace_insights` updates & WAL (`38,756` → `< 50`).

## 4. Exact `autopilot_scheduler_state` Fix Pattern (M05 — After Approval)
- Run proactive scan only when its cadence interval (e.g. `15 min` default) has elapsed **AND** check eligible org count / active schedules **before** acquiring a DB write lease when idle.
- Update row **only** when work actually runs or state meaningfully changes (`total_runs`, cursor, errors).
- Preserve overlap fencing atomically inside a single `UPDATE ... WHERE lease_expires_at IS NULL OR lease_expires_at < now()` (fixing the existing `consecutive_failures` optimistic predicate which weakens fencing slightly!).

## 5. `net._http_response` Unlogged Table IO Note
Because `net._http_response` is **UNLOGGED**, it does not inflate WAL directly — instead, it exhausts **physical heap/checkpoint/worker Disk IO** through runaway bloat (`99.31 MiB` for `0.29 MiB` live content on `pg_net 0.20.0`).

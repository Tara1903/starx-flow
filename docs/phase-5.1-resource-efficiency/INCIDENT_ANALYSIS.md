# Incident Analysis — Disk IO Budget Exhaustion Alert (2026-12-23)

- **Alert Received:** 2026-12-23 ~15:30 IST (~10:00 UTC)
- **Source:** Supabase automated project email
- **Message:** *"Your Supabase Project StarX is running out of Disk IO Budget"*
- **Project:** `iotuxpcqewdzvqzncpad` (`ap-northeast-1`, PostgreSQL 17.6 `aarch64`)
- **Snapshot Captured:** `2026-12-23T10:13:04.212886+00:00` (baseline) and `2026-12-23T10:14:00.341578+00:00` (detail), strictly read-only.

## 1. Operational Context Around Incident Time

1. **Continuous Idle Workload (49.86 days since `2026-11-03T13:35:18Z`):**
   - `pg_cron` job `starx-receptionist-worker` (`* * * * *`) fired `71,689` times (~`1,437.8/day`; `1,440` in the preceding 24 hours, `0` failed).
   - Every invocation executed `net.http_post(...)` via **`pg_net 0.20.0`** (active background worker confirmed in `pg_stat_activity`).
   - `net._http_response` contained only `360` rows spanning `2026-12-23T04:13:00Z` to `2026-12-23T10:12:00Z` (6-hour TTL) with average live JSON body `854 bytes` (`306,602 bytes` total live content), yet occupied **`104,136,704 bytes` (`99.31 MiB` / `66.86%` of the entire `148.53 MiB` database)** — a **`339.6×` relation bloat ratio**.
2. **Recent Activity in Preceding 24 Hours (`2026-12-22T10:13Z` → `2026-12-23T10:13Z`):**
   - `scheduler_dispatch_receipts`: `1,445` rows (`1,439` `supabase-pg-cron` completed, `1` accepted, `1` failed, `4` `github-actions-cron` completed).
   - Phase 5 Connect V1 M27 release deployed and executed `M27_E2E_EXIT=0` + warm perf probes (`n=10`) + 3 additive migrations (`ledger_count = 74 → 77`) on `2026-12-22` / early `2026-12-23`.
   - `pg_stat_database` cache hit ratio at snapshot time was **`99.9989%`** (`348,172,932` hits vs `3,698` physical reads).
3. **Why Burst IO Budget Can Exhaust Despite Small Live Dataset (`148.53 MiB`):**
   - On Supabase Nano/Micro compute tiers (`shared_buffers = 224MB`, `max_connections = 60` — exact tier to be confirmed by owner), gp3 Disk IO bursts are governed by a replenishing credit bucket.
   - Confirmed persistent write/checkpoint/cleanup IO drivers:
     - **`pg_net 0.20.0`** unlogged table bloat (`net._http_response = 99.31 MiB` heap for `0.29 MiB` payload) coupled with continuous 1-minute inserts/deletes/worker scans. Note: known upstream `pg_net < 0.20.3` bug fails to report dead-tuple stats to Postgres so autovacuum never reclaims dead space.
     - **`cron.job_run_details`** writes `5` DML statements per minute (`1 INSERT + 4 UPDATEs` × `1,440/day` = `7,200` WAL-logged mutations/day, `99.34 MiB` = `55.44%` of all WAL over 49.86 days).
     - **`invoke_starx_receptionist_worker()`** (`27.11 MiB` WAL = `15.13%`) + **`workspace_insights`** unconditional upsert (`17.29 MiB` WAL = `9.65%`, `38,756` updates on `12` live rows).
     - **Checkpointer:** `14,313` timed checkpoints (~`287.1/day`, every ~`5 minutes`), `106,410` buffers written (`831.33 MiB`), `94,575` fsyncs, `write_time = 11,514.29 s`.
   - **Unconfirmed possible contributor:** Lifetime `pg_stat_database.temp_bytes = 146,258,572,297 bytes` (`136.21 GiB`, `49,757` temp files, `stats_reset = NULL`). Only **`424.03 MiB` (`0.304%`)** is currently visible in `pg_stat_statements` (primarily Supabase Studio/`pg-meta` function introspection at `~9.09 MiB/call`). Without the hourly Supabase Disk IO chart, we **cannot** prove whether temporary IO spiked at 10:00 UTC or accumulated historically.

## 2. Severity & Impact Assessment
- **Customer-facing outage:** None observed at snapshot time (`0` failed cron runs in 24h, `0` deadlocks, `1` active backend, `13` idle, `1` idle-in-tx, cache hit `99.9989%`).
- **Operational risk:** **High.** If the Disk IO burst budget reaches 0%, the instance throttles to baseline IOPS (typically severe latency spikes, timeouts across PostgREST/Auth/Connect/cron, and failed checkouts/webhooks) — unacceptable ahead of January 1, 2027 public launch.

## 3. Exact Owner Evidence Needed (Not Exposed via Linked CLI)
1. Supabase Dashboard **Database → Disk IO Budget** & **IOPS / Throughput** hourly charts covering `2026-12-22 00:00 UTC` through `2026-12-23 12:00 UTC`.
2. Supabase Dashboard **Compute Tier** confirmation (Nano vs Micro vs Small).
3. Supabase Dashboard **Project Settings → Infrastructure / Extensions**: whether a Postgres minor patch / `pg_net >= 0.20.3` upgrade is currently offered.
4. Vercel Dashboard **Project Settings → Functions**: configured Function region (`bom1` observed in M27) and monthly Function invocations/active CPU summary.

## 4. Immediate Attribution Discipline
- **Confirmed:** `pg_net 0.20.0` `net._http_response` bloat (`99.31 MiB`), per-minute idle `pg_cron` (`55.44%` WAL + `15.13%` invoke WAL + `99.31 MiB` response table), unconditional `workspace_insights` upserts (`9.65%` WAL), and `autopilot_scheduler_state` idle updates.
- **Not Confirmed:** Exact timestamp trigger of the 10:00 UTC alert email; source of the `135.80 GiB` unattributed lifetime `temp_bytes` gap; meaning of anomalous `pg_stat_wal.wal_buffers_full = 55,857,598`.

# Database Baseline — PostgreSQL 17.6 Read-Only Snapshot

- **Observed At:** `2026-12-23T10:13:04.212886+00:00` (`phase51-readonly-baseline.json`) & `2026-12-23T10:14:00.341578+00:00` (`phase51-readonly-detail.json`)
- **Stats Windows:**
  - `pg_stat_statements`, `pg_stat_wal`, `pg_stat_checkpointer`, `pg_stat_bgwriter`, `pg_stat_io`: reset **`2026-11-03T13:35:17Z–18Z`** (**`49.86 days`**).
  - `pg_stat_database`: `stats_reset = NULL` (**lifetime**, includes pre-Nov-3 activity!).
  - `pg_stat_statements.dealloc`: **`3`** (some low-frequency/old statements evicted!).
- **Total Database Size:** `155,749,523 bytes` (**`148.53 MiB`** / `155.75 MB` decimal).

## 1. Database-Wide Cumulative Stats (`pg_stat_database`, lifetime)

| Metric | Value | Notes |
|---|---|---|
| `blks_hit` / `blks_read` | `348,172,932` / `3,698` | **`99.9989%`** buffer cache hit ratio |
| `xact_commit` / `xact_rollback` | `6,415,842` / `189,182` | `2.86%` rollback ratio (investigate in M06 if elevated) |
| `tup_inserted` / `tup_updated` / `tup_deleted` | `121,883` / `80,596` / `14,323` | Note `workspace_insights` alone = `38,756` updates (`48.1%` of DB updates!) |
| `tup_returned` / `tup_fetched` | `446,602,325` / `198,933,350` | Driven largely by repeated cron/RPC polling |
| `temp_files` / `temp_bytes` | `49,757` / `146,258,572,297` (**`136.21 GiB`**) | Lifetime; `99.70%` unattributed in current `pg_stat_statements`! |
| `deadlocks` | `0` | Healthy locking profile |

## 2. WAL, Checkpointer & BGWriter (`49.86 days` since `2026-11-03T13:35:18Z`)

| Subsystem | Metric | Value |
|---|---|---|
| `pg_stat_wal` | `wal_bytes` | `187,887,701` (`179.18 MiB`, `3.59 MiB/day`) |
| `pg_stat_wal` | `wal_records` / `wal_fpi` / `wal_sync` | `818,974` / `58,548` / `379,071` |
| `pg_stat_wal` | `wal_buffers_full` / `wal_write` | `55,857,598` / `56,273,197` (**ANOMALOUS** — verify counter interpretation before tuning!) |
| `pg_stat_wal` | `wal_write_time` / `wal_sync_time` | `0` / `0` (`track_wal_io_timing` disabled) |
| `pg_stat_checkpointer` | `num_timed` / `num_requested` | `14,313` (`287.1/day`, ~5 min) / `54` |
| `pg_stat_checkpointer` | `buffers_written` | `106,410` (`831.33 MiB`) |
| `pg_stat_checkpointer` | `write_time` / `sync_time` | `11,514,289 ms` (~`3.20 h`) / `64,058 ms` |
| `pg_stat_bgwriter` | `buffers_clean` / `buffers_alloc` | `0` / `22,402` |
| `pg_stat_io` | `checkpointer/normal/relation` | `106,410` writes, `94,575` fsyncs |
| `pg_stat_io` | `client backend/normal/relation` | `3,389` reads, `2,829` extends, `2` writes |
| `pg_stat_io` | `autovacuum worker/normal/relation` | `44` reads, `1,503` extends |
| `pg_stat_io` | `client backend/normal/temp relation` | `1` read, `0` writes (PG 17 tracks sort/hash temp files in `pg_stat_database`, not local temp buffers) |

## 3. Largest Tables (`pg_total_relation_size`)

| Schema.Table | Heap (bytes) | Index (bytes) | Total (bytes) | Total (MiB) | % of DB |
|---|---|---|---|---|---|
| `net._http_response` | `104,046,592` | `24,576` | **`104,136,704`** | **`99.31`** | **`66.86%`** |
| `cron.job_run_details` | `11,296,768` | `1,622,016` | **`12,951,552`** | **`12.35`** | **`8.32%`** |
| `public.scheduler_dispatch_receipts` | `1,056,768` | `524,288` | **`1,622,016`** | **`1.55`** | **`1.04%`** |
| `public.mail_webhook_events` | `491,520` | `90,112` | `614,400` | `0.59` | `0.39%` |
| `public.usage_records` | `229,376` | `286,720` | `548,864` | `0.52` | `0.35%` |
| `public.provider_webhook_events` | `139,264` | `294,912` | `475,136` | `0.45` | `0.31%` |
| `public.mail_messages` | `32,768` | `73,728` | `409,600` | `0.39` | `0.26%` |
| `public.messages` | `237,568` | `106,496` | `385,024` | `0.37` | `0.25%` |
| `public.agents` | `229,376` | `106,496` | `376,832` | `0.36` | `0.24%` |
| `auth.users` | `49,152` | `221,184` | `311,296` | `0.30` | `0.20%` |
| All other tables combined | — | — | `~33.9 MiB` | `~33.9` | `~21.8%` |

**Combined idle scheduler storage (`net._http_response` + `cron.job_run_details` + `scheduler_dispatch_receipts`) = `113.21 MiB` (`76.22%` of entire DB!).**

## 4. `net._http_response` Live Payload Profile (`pg_net 0.20.0`)
- Row count (6-hour window `2026-12-23T04:13Z` → `10:12Z`): **`360`** (`359` HTTP `200`, `1` `NULL` status).
- Avg content body: **`854 bytes`** | Max: **`855 bytes`** | Total live content: **`306,602 bytes` (`0.29 MiB`)**.
- Disk bytes per live row: **`289,269 bytes`** (`282.5 KiB/row`!) → **`339.6×` bloat ratio**.
- `net.http_request_queue`: `71,690` cumulative inserts, `34` live est, `1` current queue row (autovacuum ran `2026-12-23T09:39:43Z`).

## 5. Note on Small-Table Sequential Scans (Anti-Index-Spam Rule)
Tables such as `leads` (37 rows, `133,217` seq scans), `conversations` (34 rows, `129,652`), `organization_members` (44 rows, `77,693`), `meta_catalogs` (3 rows, `28,559`), and `autopilot_scheduler_state` (1 row, `7,602`) fit in 1–3 heap pages. PostgreSQL **correctly** selects sequential scans over index scans on tiny tables. **Do NOT add speculative indexes on tiny tables** — that increases write IO and index maintenance without reducing page reads. Reduce **invocation frequency** instead.

## 6. Hot-Table Existing Indexes Verified
All 8 hot tables (`autopilot_scheduler_state`, `connect_oauth_clients`, `connect_oauth_grants`, `connect_oauth_tokens`, `receptionist_jobs`, `scheduler_dispatch_receipts`, `workspace_event_outbox`, `workspace_insights`) already possess appropriate PKs, uniqueness constraints, and partial polling indexes (e.g., `idx_receptionist_jobs_polling`, `idx_sxie_outbox_claim`, `idx_connect_tokens_grant_active`, `uq_workspace_insights_org_dedupe`). No missing hot-path index was identified as the incident root cause.

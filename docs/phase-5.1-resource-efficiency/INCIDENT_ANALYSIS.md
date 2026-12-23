# Incident Analysis — Disk IO Budget Exhaustion Alert (Updated M03–M15)

- **Alert Received:** 2026-12-23 ~15:30 IST (~10:00 UTC)
- **Source:** Supabase project alert email: *"Your Supabase Project StarX is running out of Disk IO Budget"*
- **Project:** `iotuxpcqewdzvqzncpad` (`ap-northeast-1`, PostgreSQL 17.6 `aarch64`, **Supabase Free Plan**)
- **Snapshots:** `T0 = 2026-12-23T10:13:04Z`, `T1 = 2026-12-23T10:30:28Z`, `T2 = 2026-12-23T10:31:43Z` (zero stats resets, zero prod mutations).
- **Security Redaction Notice:** Raw Supabase query report row `read #4` (`queryid = 1378467987166626294`) contained a provider role password verifier literal. It is **strictly redacted as `[REDACTED_SCRAM_VERIFIER]`** across all artifacts; no provider-managed credentials were rotated.

## 1. Owner-Provided Dashboard Evidence (`2026-12-23 ~15:58–15:59 IST`)

### Supabase (Free Organization Plan)
| Metric | Value | Engineering Interpretation |
|---|---|---|
| Disk IO balance | **`70%`** (declining Dec 16–23 with intermittent recovery) | Timeline aligns with Phase 4/5/SXIE/Autopilot launches, `scheduler_dispatch_receipts` (Dec 19), `autopilot_scheduler_state` (Dec 21), and continuous `pg_net 0.20.0` heap appends. |
| Compute / CPU / Memory | `69%` / `15%` / **`69%`** | Elevated baseline memory (`69%` at `15%` CPU) confirms **we must NOT raise `work_mem` above `2184kB`!** |
| Disk utilization | `22%` | Database `163 MB`, WAL `96 MB`, System `170.6 MB`, Read replicas: `None`. |

### Vercel *(UNVERIFIED project filter & reporting period — do NOT attribute exclusively to StarX Flow until confirmed!)*
| Metric | Reported Value | Notes |
|---|---|---|
| Fast Data Transfer | `2.5 GB` | Verify project scope & date window in Vercel Dashboard |
| Fast Origin Transfer | `987.42 MB` | Verify project scope & date window |
| CDN Requests | `232,000` | Check contribution from `1,440/day` cron + polling |
| CDN Request CPU Duration | `1m 26s` | Low overall edge CPU |
| ISR Reads / Writes | `75,600` / `105` | Check static/ISR cache hits vs dynamic routes |

## 2. Definitive `pg_net 0.20.0` & Shared-Block IO Correlation

Exact distinction of IO classes (never conflate!):
- **Shared-block writes (Supabase query report):**
  - `written #1` (`6063288727727047980`): `insert into net._http_response(...)` — **`71,708` calls, `12,713` shared blocks written (`99.32 MiB`)** — matches `net._http_response` physical heap (`104,087,552 B = 99.27 MiB`) almost 1:1!
  - `written #2` (`6204244909363849501`): `insert into cron.job_run_details` — **`71,707` calls, `1,579` shared blocks written (`12.34 MiB`)**.
  - `written #3` (`4267861017687651555`): `SELECT public.invoke_starx_receptionist_worker()` — **`71,707` calls, `858` shared blocks written (`6.70 MiB`)**.
  - `written #15` (`4057692827751556356`): `sxie_drain_knowledge_publications` — **`7,248` calls, `16` shared blocks written (`0.13 MiB`)**.
- **Authoritative `pg_net 0.20.0` Catalog Proof (`m03_report`):**
  - `pg_extension.extversion = '0.20.0'`; `pg_available_extension_versions` max available in this Supabase image is **`0.20.0`** (`0.20.3` is **not** available without a Supabase Postgres platform upgrade!).
  - `net._http_response`: `relpersistence='u'`, `relation_bytes = 104,087,552`, `toast_bytes = 16,384`, `index_bytes = 24,576`, `autovacuum_count = 0`, `vacuum_count = 0`, `n_live_tup = 0`, `n_dead_tup = 0`, `n_tup_ins = 0`, `n_tup_del = 0`, `last_autovacuum = NULL`.
  - Meanwhile `net.http_request_queue` shows `autovacuum_count = 712`, `n_tup_ins = 71,707`.
  - Live `net._http_response` rows (`360` over 6h): `content = 306,602 B` + **`headers = 397,054 B`** → **`sum(pg_column_size(r.*)) = 649,520 B` (`avg 1,804.2 B/row`)**. Physical-to-live-row ratio = **`160.3×`** (corrected from initial content-only `339.6×`).
  - Upstream confirmation: `pg_net` PR #254 (fixed in **`0.20.3`**) flushed `pgstat` counters from the background worker so autovacuum can see inserts/deletes and reclaim pages. Because `pg_net 0.20.0` never reports stats, Postgres appends every response to new heap pages indefinitely!
- **Shared-block reads:** Two PostgREST/`pg-meta` schema/function introspection CTEs (`120` calls each, `609 + 383 = 992` shared blocks = **`7.75 MiB`** combined; plus view CTE `33` blocks = `0.26 MiB`). Reuse local migration files/schema docs rather than running repeated full-schema introspection!
- **WAL (`pg_stat_statements.track = 'top'`, no nested double-counting):** `cron.job_run_details` (`55.44%`), `invoke_starx_receptionist_worker()` (`15.13%`), `workspace_insights` (`9.65%`) = **`80.21%`**. `cron.log_run = on` (`context = 'postmaster'`, cannot be disabled on managed Supabase).
- **Historical & Active Temporary IO (STILL UNRESOLVED!):**
  - `T0 → T1` (`1,044.6 s`): **`+123,713,056 B` (`+117.98 MiB`), `+40` temp files (`~9.53 GiB/day` projected if sustained)**.
  - Part of the jump came from **our own diagnostic `pg_stat_statements` queries** (`-6258449340155867597`: `4.3 MiB`; `-5533627133772859044`: `12.87 MiB`) + `pg-meta` (`10.28 MiB`). Remaining `~90 MiB` in that 17.4-min window AND **`135.8+ GiB` historical lifetime** remain **UNATTRIBUTED** — require a **quiet 24-hour zero-introspection window** using [phase51-db-snapshot.sql](../../scripts/phase51-db-snapshot.sql) (zero wide-text `pg_stat_statements` reads!).
- **Anomalous WAL Counters:** `T0 → T1`: `wal_buffers_full` jumped **`+12,370`** and `wal_write` **`+12,637`** on only **`+670,812 B` (`655 KiB`)** of `wal_bytes` (`54.2 B` per `wal_buffers_full` event despite `wal_buffers = 492 × 8kB = 3.84 MiB`, `wal_level = logical`, `wal_compression = zstd`). Marked unresolved platform/PG17 counter anomaly; do **not** tune `wal_buffers`.

## 3. Incident Closure Status
**NOT CLOSED.** Local remediations slash idle `pg_net` writes by **`-93.3%`** even on `pg_net 0.20.0`, eliminate `workspace_insights` idle churn (`-100%` in local PG), and cut Connect DB hops from `7 → 1`. Full production incident closure still requires:
1. Production deployment of Phase 5.1 (separate M16 approval).
2. Supabase platform upgrade to Postgres image bundling **`pg_net >= 0.20.3`**.
3. Quiet 24-hour non-resetting `temp_bytes` delta verifying whether `136.21 GiB` is actively growing or historical/CLI-induced.
4. Verification of Vercel project filter & reporting period.

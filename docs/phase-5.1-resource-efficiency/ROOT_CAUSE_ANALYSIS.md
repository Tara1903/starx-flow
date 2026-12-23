# Root Cause Analysis (Updated M03–M15)

## 1. Confirmed Causes of Resource Inefficiency & Disk IO Pressure

| ID | Cause | Proof | Status |
|---|---|---|---|
| `RC-1` | **`pg_net 0.20.0` unlogged `net._http_response` append-only bloat (`99.32 MiB`)** | `pg_extension = 0.20.0` (max available in image!); `autovacuum_count = 0`, `n_live_tup = 0`, `n_dead_tup = 0`; Supabase query report `written #1` = `71,708` inserts / `12,713` shared blks (`99.32 MiB`); physical/live-row ratio `160.3×` (`headers + content = 1,804.2 B/row` avg). Matches upstream `pg_net` PR #254 (fixed in **`0.20.3`**). | Local gate cuts idle inserts **`-93.3%`** (`1,440 → 97/day`); permanent heap reclaim awaits Supabase **`pg_net >= 0.20.3`** upgrade. |
| `RC-2` | **Unconditional per-minute `pg_cron` + 3-way trigger overlap (`80.21%` of WAL)** | `cron.job_run_details` (`71,707` ins / `1,579` shared blks / `55.44%` WAL; `cron.log_run = on` `postmaster`), `invoke_starx_receptionist_worker()` (`858` shared blks / `15.13%` WAL), `scheduler_dispatch_receipts` (`5,418` rows). | Fixed locally in `20261223040000` + `process-jobs/route.ts` + conditional GHA/Vercel fallbacks (`1m` SLA preserved!). |
| `RC-3` | **Unconditional write amplification (`workspace_insights` + `autopilot_scheduler_state` + `developer_api_keys`)** | `workspace_insights`: `38,836` upd on `12` rows (`9.65%` WAL); `autopilot_scheduler_state`: `5,146` upd on `1` row (`2/min`); `developerKeys.ts` bumped `last_used_at` every call. | Fixed locally (`IS DISTINCT FROM` + 24h heartbeat, atomic conditional lease, 5-min debounced key writes). |
| `RC-4` | **Unconditional 9-subsystem cron fan-out & idle `sxie` sweeps** | Daily purges ran 1,440×/day (`815.5 s` CPU); `sxie_drain_knowledge_publications` `7,248` calls; `sxieWorker` ran `8` parallel `COUNT`s/org. | Fixed locally (Tier A/B/C due-time gating + `1`-RPC `get_sxie_workspace_anomaly_counts`). |
| `RC-5` | **`bom1::iad1` serverless region triangle + 7-hop Connect authZ** | `x-vercel-id: bom1::iad1` (US East compute!); zero-DB endpoint `496–527 ms` p50; Connect made `5–7` sequential hops (`2.2–2.6 s` p50 in M27); Entitlements made `2 hops/6q`. | RPC consolidation (`7 → 1` & `6q → 1`) done locally; Vercel region change off `iad1` awaits owner decision. |
| `RC-6` | **Unbounded client polling, unguarded presence & un-debounced Realtime** | `dashboardStore.ts` `6s` poll + direct browser DB fallback on 4xx; `ConversationThread.tsx` unguarded `20s` ping; `adminStore.ts` un-debounced 7-table refetches; `supabase_realtime` has `0` published `public` tables! | Fixed locally (UUID-scoped Realtime + `350ms`/`750ms` debounces + visibility guards + adaptive widget backoff + API revert). |
| `RC-7` | **Coding-agent / Studio full-schema introspection** | 2 PostgREST/`pg-meta` CTEs: `120` calls each (`7.75 MiB` shared reads); `pg-meta` `functions` CTE: `46` calls (`10.28 MiB` temp spill/call). | Operational guideline added: reuse local migration schemas & docs instead of repeated live introspection! |

## 2. Unconfirmed / Open Items (Not Claimed Resolved)
- **Exact trigger of the Dec 23 ~10:00 UTC Disk IO warning:** Consistent with declining Dec 16–23 balance from `RC-1` + `RC-2` + `RC-3`, NOT uniquely attributed to a single timestamped query without a quiet 24h delta.
- **`136.21 GiB` historical `temp_bytes` + `+117.98 MiB / 17.4m` (`T0→T1`):** Partially CLI/Studio self-spill; `~90 MiB` (`T0→T1`) and `135.8+ GiB` lifetime remain unattributed.
- **`wal_buffers_full` anomaly (`+12,370` on `+655 KiB` WAL):** Unresolved PG17/Supabase counter behavior; do NOT tune `wal_buffers`.
- **Vercel metrics (`2.5 GB` FDT, `232K` CDN, `75.6K` ISR reads):** Project filter & reporting period unverified.

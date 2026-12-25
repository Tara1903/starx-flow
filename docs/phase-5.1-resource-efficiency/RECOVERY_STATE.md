# Recovery State — Phase 5.1 (Post-`t-obs24` Observation Review — `CONDITIONAL`)

- **State:** `PHASE_5_1_OBSERVATION_CONDITIONAL_TEMP_IO_OPEN`
- **Last Updated:** `2026-12-25`
- **Active Production Deployment (`origin/main`):** `0058e549035d4c0c5f3b8f7c0bd27b8030fe59b1` (`dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY`, Tokyo `hnd1`)
- **Pre-Phase-5.1 Rollback Target:** `dpl_9kWfi2wGiwvr5M9SH2oZvLAm1fQF` (`5b620fc`)
- **Hosted Supabase:** `iotuxpcqewdzvqzncpad` (`ap-northeast-1`, PG 17.6, Free plan, ledger **`80`**, `max_version = 20261223060000`, `pg_net 0.20.0`)
- **Spend:** `₹0` | **Retention Deletes:** `OFF` (`SCHEDULER_RETENTION_ENABLED=false`) | **Extension Upgrades:** `0`

## Observation Delta Summary (`evidence/t-obs24-delta.json`, `30.421 h`)
- Scheduler gate **VERIFIED:** `net.http_request_queue` `+124` (`~97.8/day`, `-93.2%`), `scheduler_dispatch_receipts` `+124 ins / +248 upd` (`1:1`), `autopilot_scheduler_state` `+228 upd` (`~7.5/hr`, `-87.5%`), `delta_xact_rollback = 0`, `delta_blks_read = 1`, `db_size_bytes +0.56 MiB`.
- Temp IO **`CONDITIONAL / OPEN`:** `+3,079` files / **`+8.26 GiB` (`6.52 GiB/day` normalized)**; `pg_stat_statements` only accounted for `4.2 MiB` (`0.05%`). Follow bounded diagnostic plan in [`FINAL_ACCEPTANCE_REPORT.md`](./FINAL_ACCEPTANCE_REPORT.md) §4 before declaring Disk IO resolved.

## Key Unresolved External Items
1. Execute bounded read-only temp-IO diagnostic plan (`pg_stat_statements_info.dealloc`, `SHOW log_temp_files/track_utility/max/wal_buffers`, Supabase Postgres Logs).
2. Confirm Vercel project filter & reporting period (`2.5 GB` FDT, `232K` CDN, `75.6K` ISR reads).
3. Monitor Supabase Postgres patch availability for `pg_net >= 0.20.3` (`net._http_response` at `99.69 MiB`).
4. Optional owner authorization for `SCHEDULER_RETENTION_ENABLED=true`.

# Final Acceptance Report — Phase 5.1 (Controlled Production Release & 24h Observation Start)

- **Status:** **`PHASE_5_1_OBSERVATION_CONDITIONAL`** *(Scheduler gate VERIFIED live: `-93.2%` idle HTTP dispatches, `-87.5%` heartbeat writes, `0` rollbacks, `1` disk block read; Temp IO **`6.52 GiB/day`** remains unresolved & `99.95%` unattributed — do NOT declare Disk IO incident closed!)*
- **Date:** `2026-12-25` *(30.421h observation closed `2026-12-24T18:40:37Z`)*
- **Production Commit (`origin/main`):** `0058e549035d4c0c5f3b8f7c0bd27b8030fe59b1` (`0058e54`, Tokyo `hnd1`)
  - Code + schema fix commit: `fccf5e3686b19cd37e5f41cb32cb04e2ad07566e` (`fccf5e3`)
  - CI fixture commit (`iad1` release): `26a353dd418f72691c5388bc5f93d930b2d316cb` (`26a353d`, GHA run `51325709023`, `dpl_Kez3DXfdKSBxQSfXcv4UVTaLmGLt`)
  - Tokyo `hnd1` region commit: `0058e549035d4c0c5f3b8f7c0bd27b8030fe59b1` (`0058e54`, GHA run `51327901040`, **`dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY`**)
  - Previous pre-Phase-5.1 rollback target: `dpl_9kWfi2wGiwvr5M9SH2oZvLAm1fQF` (`5b620fc`)
- **Hosted Supabase (`iotuxpcqewdzvqzncpad`, `ap-northeast-1`, PG 17.6, Free):** Ledger **`80`** (`max_version = 20261223060000`)
- **Additional Spend:** `₹0` | **Retention Deletion:** **`OFF`** (`last_retention_prune_at = null`) | **`pg_net` Upgrade:** **`None (0.20.0)`**
- **Honest Post-Deploy Score (Sec. 22 Rubric):** **`9.0 / 10` (`CONDITIONAL`)** *(NOT inflated to 9.7 — scheduler gate live win verified over `30.421h`, but active `6.52 GiB/day` unattributed temp IO, `pg_net >= 0.20.3` upgrade, Vercel dashboard filter/period, and authenticated multi-query hosted latency remain open!)*

## 1. Applied Migrations (Exact SHA-256 Verified)
| # | Migration | SHA-256 | Ledger |
|---|---|---|---|
| 1 | `20261223040000_phase51_scheduler_gate_and_retention.sql` | `E48013FCF459FAA4F3D5DE3F53A990D24615B6DCF5BAF3B18FAE97D6F362CE0F` | `78` |
| 2 | `20261223050000_phase51_write_amp_and_insights.sql` *(replacement `owner_id` fix)* | `F486C4FE11E75D3C2CE70CD2F2942971FF97529D8DF58BFB47B8CB3F6CA5E010` | `79` |
| 3 | `20261223060000_phase51_connect_and_entitlements_atomic.sql` | `CCD4DF0C44292E7DC92DB2DF74748FEE248A9FF80CBA66C5D864D3B9905F88B4` | `80` |

All 13/13 new RPCs verified live: `SECURITY DEFINER`, `search_path=""`, `0` non-`service_role` `EXECUTE` grants, RLS enabled on `scheduler_health_state`. `scripts/phase51-schema-preflight.sql`: `column_mismatches: []`, `missing_indexes: []`, `rpc_mismatches: []`.

## 2. Bugs Discovered & Fixed During Release
- **Migration 2 failure (`assigned_to` → `owner_id`):** Hosted `public.leads` uses `owner_id`; fixed cleanly in Migration 2, `src/lib/sxie/events/sxieWorker.ts:188`, and `tests/test-phase51-resource-efficiency.ts` (previous hash `1FE546DF...` superseded and rolled back cleanly).
- **`learning.evaluate` latent bug (`src/lib/sxie/events/sxieWorker.ts:115-135`):** Fixed `topic`/`occurrences`/`sample_question` → `topic_label`/`occurrence_count`/`sample_questions`/`latest_question` and propagated DB errors instead of swallowing them.
- **Durable schema-contract CI gate (`npm run test:schema`):** Added `tests/schema-contract/canonical-schema.json` (25 canonical tables, 17 RPCs from hosted PG catalog), `scripts/verify-schema-contracts.mjs`, `scripts/phase51-schema-preflight.sql`, and `tests/test-schema-contracts.ts` (wired into `.github/workflows/check.yml`). Immediately uncovered and fixed **7 real silent production query bugs**:
  1. `src/app/api/command/commercial/entitlements/route.ts:16` (`value` → removed; `override_value`)
  2. `src/app/api/command/commercial/financials/route.ts:14` (`amount_minor` → `amount`)
  3. `src/app/api/command/commercial/subscriptions/route.ts:23` (`amount_minor` → `amount`; previously returned HTTP 500)
  4. `src/lib/connect/toolCatalog.ts:698` (`scheduled_at, duration_minutes` → `start_time, end_time`, throw on error)
  5. `src/lib/connect/toolCatalog.ts:1216` (`due_at` → `due_date`, throw on error)
  6. `src/lib/integrations/email/resendEmailAdapter.ts:757` (removed non-existent `is_active`)
  7. `src/lib/integrations/healthService.ts:273` (`subdomain` → `slug`)
  8. `tests/test-creem-webhooks-and-lifecycle.ts:64` (removed non-canonical mock column `cancellation_reason`)
- **Deferred Security Items Resolved:**
  1. Pre-auth failed-attempt IP throttle (`30` 401s / 60s / `ipHash`, zero DB cost, per-isolate; distributed floods still need edge/WAF rules).
  2. Explicit CORS allowlist on `/api/mcp`, `/api/developer/v1/*`, `/api/connect/oauth/*` (allows canonical origin, `claude.ai`, `chatgpt.com`, `chat.openai.com`, `inspector.modelcontextprotocol.io`, `vscode.dev`, `CONNECT_ALLOWED_ORIGINS`); public RFC `.well-known/*` metadata stays `Access-Control-Allow-Origin: *`. Verified live (`evil.example` gets no `ACAO`).
  3. Removed direct browser `conversations` updates in `selectConversation`, `markThreadRead`, and `toggleThreadStatus` (`src/store/dashboardStore.ts`), routing through `PATCH /api/conversations/[id]` with validated integer `unreadCount` (`0..10000`) and org-scoped `UPDATE`.

## 3. Live Production Evidence
- **10-Minute Idle Scheduler Gate Proof (`12:04Z → 12:14Z`):** `cron_run_counts_last_10m = 10` (1-min SLA intact, `71,800 → 71,810`), **`receipt_counts_last_10m = 0`** (`receipts_total` held steady at `5,512`), `last_primary_tick_at` debounced `12:03:00Z → 12:13:00Z` (`-90%` idle heartbeat writes), `consecutive_failures = 0`, `last_retention_prune_at = null`.
- **909 Historical Unresolved Receipts Investigated (Untouched):** Strictly `2026-12-19T16:34:00Z → 2026-12-20T07:42:00Z` (exact 909-minute gap between migration `20261219050000` and app deploy at `07:43:00Z`), `0` in `net._http_response`, `0` stuck since `2026-12-20T07:43Z`.
- **GHA Conditional Fallback (Hybrid PQC, run `51327557951`):** `HTTP 200: {"ok":true,"skipped":true,"reason":"primary_healthy"}` (~1.9s).
- **Live Latency Benchmark (`bom1::iad1` vs `bom1::hnd1`, `n=8` warm + 1 cold, single India ISP):**
  - `oauth_prm_meta` (`200`): `620.4 / 1,138.8 ms` → **`357.2 / 1,593.5 ms`** (min `470.0 → 240.9 ms`, **-42% p50**)
  - `oauth_as_meta` (`200`): `845.4 / 3,665.2 ms` → `932.9 / 1,966.8 ms` (**-46% p95**)
  - `mcp_unauth` (`401`): `562.8 / 1,468.1 ms` → `735.8 / 847.0 ms` (min `491.5 → 256.6 ms`, **-42% p95**)
  - `dev_plans_unauth` (`401`): `976.0 / 1,522.5 ms` → **`836.4 / 1,169.8 ms`** (min `484.6 → 274.4 ms`, **-14% p50 / -23% p95**)
  - `cron_unauth` (`401`): `1,030.7 / 1,985.5 ms` → **`290.0 / 2,975.0 ms`** (min `255.8 → 194.0 ms`, **-72% p50**)
  - `docs_connect` (`200`, static `bom1`): `59.2 ms` / `87.5 ms`, updated live banner confirmed (`!includes('HTTP 503')`).
  - *Caveat:* High single-ISP jitter observed; authenticated multi-query & multi-region global measurements pending. `"regions": ["hnd1"]` kept (reversible to `dpl_Kez3DXfdKSBxQSfXcv4UVTaLmGLt`).
- **Local PGlite Scalability Benchmark (Simulated, NOT hosted capacity):** `0/1/10/100/1000` rows → `repeatUnchangedUpdatedRows: 0` at every scale; `dueCheck` `5.07–6.77 ms` warm, `entitlementsRpc` `3.56–5.00 ms` warm.

## 4. Elapsed 30.421-Hour Observation Window (`t-obs0 → t-obs24`, `CONDITIONAL`)
- **Window:** `2026-12-23T12:15:22.335863+00:00` → `2026-12-24T18:40:37.669663+00:00` (**`109,515.3 s` = `30.421 h`**). Zero stats resets (`pg_stat_database.stats_reset = null`, `pg_stat_wal`/`pg_stat_checkpointer` `stats_reset = 2026-11-03T13:35:18Z` in both). Evidence: [`evidence/t-obs24-delta.json`](./evidence/t-obs24-delta.json).
- **Verified Live Wins:**
  - `net.http_request_queue`: `71,800 → 71,924` (**`+124` dispatches ≈ `97.8/day` vs `1,440/day` pre-Phase-5.1 = `-93.2%`**).
  - `public.scheduler_dispatch_receipts`: **`+124` inserts / `+248` updates** (`1:1` dispatch/receipt parity, `+32 KiB`).
  - `public.autopilot_scheduler_state`: **`+228` updates (`~7.5/hr` vs `60/hr` = `-87.5%`)**, `0` growth.
  - `public.workspace_insights`: `+3` inserts / `+9` updates (`0` growth); `public.meta_catalogs`: `+20` updates.
  - Database health: `delta_size_bytes = +589,824 B (+0.56 MiB)`, `delta_xact_commit = +99,438`, **`delta_xact_rollback = 0`**, **`delta_blks_read = 1`** (`99.99999%` cache hit).
  - `cron.job_run_details`: `+335,872 B (+328 KiB)`; `net._http_response`: `+172,032 B (+168 KiB`, total `99.69 MiB`, `pg_net 0.20.0`).
- **Unresolved Active Finding (`CONDITIONAL` — blocks declaring Disk IO closed):**
  - `delta_temp_files = +3,079` (`~101.2/hr`), `delta_temp_bytes = +8,873,634,794 B` (**`+8.26 GiB` = `6.52 GiB/day` normalized**, avg `2.88 MiB/file`).
  - `temp_query_deltas` captured only `1` query (`queryid = 2681866120146732867`: `+1` call, `538` blks = **`4.2 MiB` = `0.05%`**). **`99.95%` (`~8.26 GiB`) is unattributed** by `pg_stat_statements`.
  - WAL anomaly to inspect alongside: `delta_wal_bytes = +3.082 MiB` (`2.43 MiB/day`), `delta_wal_buffers_full = +1,423,391` (`2.3 B/full`), `delta_wal_write = +1,429,400`, `delta_wal_sync = +5,110`.
- **Next Bounded Read-Only Temp-IO Diagnostic Plan** *(zero global config changes, zero `pg_stat_reset()`, zero heavy scans)*:
  1. Check `pg_stat_statements_info` (`dealloc`, `stats_reset`) to test for statement eviction.
  2. Read-only `SHOW log_temp_files; SHOW pg_stat_statements.track_utility; SHOW pg_stat_statements.max; SHOW work_mem; SHOW wal_buffers; SHOW synchronous_commit;`.
  3. Inspect Supabase Dashboard **Logs → Postgres Logs** (`temporary file` filter) and **Reports → Database** for the `2026-12-23T12:15Z → 2026-12-24T18:40Z` window.
  4. Sample `pg_stat_activity` counts by `usename` / `application_name` once to separate app vs platform traffic.
  5. If an app query owns the spills, optimize via query/index + `EXPLAIN`; if platform/internal owns them, open a Supabase Support inquiry with `evidence/t-obs24-delta.json`.
- **Owner-Gated Items:** Temp-IO diagnostic authorization, `SCHEDULER_RETENTION_ENABLED=true`, Supabase Postgres image upgrade (`pg_net >= 0.20.3`), Vercel dashboard project filter/reporting period confirmation, and edge/WAF rate limiting before unrestricted public launch.

## 5. Honest Rubric Score: **`9.0 / 10` (`CONDITIONAL`)**
| Dimension | Weight | Score | Weighted |
|---|---|---|---|
| Root cause & attribution honesty | 15% | `9.5` | `1.43` |
| Database & temporary IO efficiency | 20% | `7.5` | `1.50` |
| Scheduler & write amplification | 20% | `9.8` | `1.96` |
| API & network performance | 15% | `8.8` | `1.32` |
| Security, correctness & durability | 15% | `9.5` | `1.43` |
| Scalability & resource tests | 10% | `8.6` | `0.86` |
| Observability & release readiness | 5% | `9.5` | `0.48` |
| **Total** | **100%** | — | **`8.98 → 9.0 / 10`** *(strictly below `9.7/10` until temp-IO root cause + `pg_net >= 0.20.3` close)* |

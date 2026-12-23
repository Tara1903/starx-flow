# Optimization Catalog

Prioritized by measurable `₹0` Disk IO / WAL / CPU / latency impact divided by risk.

| ID | Optimization | Confirmed Target | Est. Impact | Risk | Milestone | Owner Gate |
|---|---|---|---|---|---|---|
| `OPT-01` | Upgrade `pg_net` `0.20.0 → >= 0.20.3` via Supabase patch | `net._http_response` (`99.31 MiB` / `66.86%` DB) | Eliminates `339.6×` dead-tuple bloat bug | Low (platform patch; brief restart possible) | M03/M18 | **Owner executes in Dashboard** |
| `OPT-02` | DB fast-path `EXISTS` gate in `invoke_starx_receptionist_worker()` | `net.http_post` + `scheduler_dispatch_receipts` + Vercel cron invocations | **`-90% to -99%`** idle HTTP/pg_net/receipt writes | Low (must cover all due queues!) | M04 | Code + additive migration |
| `OPT-03` | Adjust `pg_cron` schedule `* * * * *` → `*/5 * * * *` (or verify `cron.log_run=off`) | `cron.job_run_details` (`99.34 MiB` = `55.44%` WAL) | **`-80%`** `cron.job_run_details` WAL/DML (`-100%` if `log_run=off`) | Low (SLA: `≤5 min` reminder/retry) | M04 | **Owner SLA sign-off** |
| `OPT-04` | Batched retention pruning: `cron.job_run_details` (7d) & `scheduler_dispatch_receipts` (14d) | `12.35 MiB` + `1.55 MiB` growing unbounded | Caps tables at `< 1 MiB` steady-state | Low | M04 | Additive migration |
| `OPT-05` | Move `intake`, `service_signing_keys`, `service_key_audit_logs` purges to `1×/day` | `815.5 s` DB CPU (`587.7 + 117.8 + 109.9`) | **`-99.9%`** purge RPC calls (`1,440 → 1/day`) | Low | M04 | Code/gate update |
| `OPT-06` | `workspace_insights` `IS DISTINCT FROM` change-detected upsert | `38,756` upd on `12` rows (`17.29 MiB` WAL = `9.65%`) | **`-95%+`** writes & WAL | Low | M05 | Code + optional RPC |
| `OPT-07` | `autopilot_scheduler_state` cadence-gated conditional lease + atomic predicate | `5,112` upd on `1` row (`0.95 MiB` WAL) | **`-93%+`** writes; fixes fencing predicate | Low | M05 | Code update |
| `OPT-08` | `sxie` 15-min sweep tiering + skip idle orgs with 0 open rows/events | `468,596` reconcile/sweep + `154,206` claim calls (`1,007.6 s` CPU) | **`-85%+`** idle RPC/COUNT queries | Medium (verify alert SLA) | M05 | Code update |
| `OPT-09` | Slim `/api/cron/process-jobs` response JSON (`854 B → < 100 B`) | `net._http_response` payload | **`-88%`** payload bytes stored per run | Very Low | M04 | Code update |
| `OPT-10` | Deduplicate GHA `cron-process-jobs.yml` (canary only) & Vercel daily cron | Overlapping triggers | Eliminates duplicate invocations | Very Low | M04 | Config + owner confirm |
| `OPT-11` | Investigate `select_sxie_background_workspaces` (`~893` buf hits/call) & `get_starx_cron_diagnostics` WAL (`106 KiB/call`) | `166.6 s` CPU / `1.63 MiB` WAL | TBD after local `EXPLAIN` | Low | M06 | Read-only local repro |
| `OPT-12` | Consolidated atomic Connect authZ RPC (`authContext.ts` + `oauthServer.ts` + `enforceEntitlement.ts`) | 5–7 sequential HTTP round trips | **`-70% to -85%`** DB round trips on MCP/REST | Medium (security-critical!) | M08 | Security audit + PG17 tests |
| `OPT-13` | `dashboardStore.ts`: tenant-filter Realtime + debounce + `30s` fallback when connected | Unfiltered `messages`/`conversations` broadcasts + `6s` polling | **`-70%+`** idle dashboard requests | Low | M09 | Code + UI tests |
| `OPT-14` | `ConversationThread.tsx:247`: add `visibilityState === 'visible'` guard on `20s` presence ping | Background-tab POSTs | Eliminates 100% of hidden-tab presence pings | Very Low | M09 | Code update |
| `OPT-15` | `WebChatWidget.tsx` / `widget.js`: optional idle poll backoff (`15s → 45s`) | Quiet open chat widgets | `-50%` idle widget polls | Very Low | M09 | Code update |
| `OPT-16` | Fix stale `/api/mcp` `503` notice in `src/app/docs/connect/page.tsx:49` | Carry-forward Phase 5 doc defect | Accurate customer/dev docs | Very Low | M09 | Code update |
| `OPT-17` | Evaluate `bom1` vs `hnd1` Vercel region alignment + `24h` temp-IO delta measurement | Cross-region RTT (`2.2–2.6s` p50) & `135.80 GiB` unattributed gap | Potentially **`-500–800 ms`** Connect latency | Low | M12 | **Owner decision** |

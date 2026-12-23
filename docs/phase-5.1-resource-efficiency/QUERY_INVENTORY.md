# Query Inventory — Verified Top Statements (`pg_stat_statements`)

Stats window: `2026-11-03T13:35:17Z` → `2026-12-23T10:13:04Z` (`49.86 days`, `dealloc = 3`). Read-only; zero `EXPLAIN ANALYZE` executed on production.

## 1. Top Statements by Total Execution Time

| # | `queryid` | Identifier / Statement | Calls | Total (s) | Mean (ms) | Buffer Hits | WAL (bytes) | Classification |
|---|---|---|---|---|---|---|---|---|
| 1 | `4267861017687651555` | `SELECT public.invoke_starx_receptionist_worker()` | `71,689` | `1,656.33` | `23.10` | `43,037,494` | `28,423,572` | Idle cron trigger |
| 2 | `4263357930848970105` | `purge_expired_intake_submissions(p_limit)` | `29,853` | `587.74` | `19.69` | `23,063,516` | `295` | Over-frequent retention |
| 3 | `6297717360957337562` | `sxie_reconcile_governed_message_receipts(p_org, p_limit)` | `156,199` | `362.09` | `2.31` | `15,815,442` | `429,346` | Idle per-org fan-out |
| 4 | `-6224765071590941840` | `sxie_claim_events(...)` | `154,206` | `253.22` | `1.64` | `6,951,664` | `7,449` | Idle per-org fan-out |
| 5 | `-8316525849385505300` | `claim_receptionist_jobs(...)` (variant A) | `23,742` | `235.90` | `9.94` | `14,369,442` | `260,779` | Idle job polling |
| 6 | `169574556989056026` | `sxie_reconcile_governed_booking_receipts(p_org, p_limit)` | `156,198` | `229.01` | `1.46` | `9,466,338` | `35,016` | Idle per-org fan-out |
| 7 | `6204244909363849501` | `INSERT INTO cron.job_run_details ...` | `71,689` | `191.31` | `2.67` | `217,661` | `50,391,999` | `pg_cron` telemetry |
| 8 | `1014034703280944916` | `select_sxie_background_workspaces(p_limit, p_slot)` | `4,493` | `166.61` | `37.08` | `4,010,230` | `1,660` | High buf hits/call (`~893`!) |
| 9 | `4057692827751556356` | `sxie_drain_knowledge_publications(p_limit)` | `7,231` | `165.16` | `22.84` | `3,308,549` | `53,800` | Idle knowledge drain |
| 10 | `6263747304215527148` | `sxie_sweep_action_receipts(p_org, p_limit)` | `156,199` | `163.35` | `1.04` | `4,136,385` | `346` | Idle per-org fan-out |
| 11 | `-2668288647488248668` | `claim_receptionist_jobs(...)` (variant B) | `5,406` | `155.25` | `28.72` | `3,039,887` | `340,898` | Idle job polling |
| 12 | `-6441886080748796754` | `claim_receptionist_jobs(...)` (variant C) | `42,600` | `150.82` | `3.54` | `22,949,142` | `43,399` | Idle job polling |
| 13 | `-5719829788926624225` | `purge_expired_service_signing_keys(...)` | `18,652` | `117.82` | `6.32` | `7,077,466` | `2,067` | Over-frequent retention |
| 14 | `-7821780334453251234` | PostgREST `set_config(...)` per HTTP request | `2,354,021` | `113.93` | `0.05` | `1,133,296` | `0` | Scales with HTTP call count |
| 15 | `4563506055300650977` | `purge_old_service_key_audit_logs(...)` | `18,652` | `109.90` | `5.89` | `5,397,047` | `12,022` | Over-frequent retention |

> *Observation on #8:* `select_sxie_background_workspaces` (`SELECT o.id FROM public.organizations o ORDER BY o.id OFFSET (slot % count(*)) LIMIT ...`) averages `37.08 ms` and `~893` buffer hits/call on a `~51`-row table — inspect local `EXPLAIN` in M06 (hypothesis: RLS/FK/planner overhead or prior row bloat). Also note `claim_receptionist_jobs` appears as 3 `queryid`s because PostgREST generated distinct prepared parameter shapes over schema evolution/overload versions.

## 2. Top Statements by WAL Bytes

| # | `queryid` | Statement | Calls | WAL (bytes) | % of Total WAL |
|---|---|---|---|---|---|
| 1 | `6204244909363849501` | `INSERT cron.job_run_details` | `71,689` | `50,391,999` | `26.82%` |
| 2 | `4267861017687651555` | `SELECT public.invoke_starx_receptionist_worker()` | `71,689` | `28,423,572` | `15.13%` |
| 3 | `-8877655265385641856` | `INSERT ... workspace_insights ... ON CONFLICT DO UPDATE` | `23,299` | `18,125,427` | `9.65%` |
| 4 | `-5292189608285146200` | `UPDATE cron.job_run_details SET status, start_time` | `71,689` | `14,048,238` | `7.48%` |
| 5 | `-1841097759810997209` | `UPDATE cron.job_run_details SET status, return_message, end_time` | `71,689` | `13,989,196` | `7.45%` |
| 6 | `-4560742164657711401` | `UPDATE cron.job_run_details SET status` | `71,689` | `13,052,979` | `6.95%` |
| 7 | `5815590362059200117` | `UPDATE cron.job_run_details SET job_pid, status` | `71,689` | `12,681,992` | `6.75%` |
| 8 | `1243711630039296195` | `INSERT mail_webhook_events` | `629` | `3,089,174` | `1.64%` |
| 9 | `-864082097921407095` | `get_starx_cron_diagnostics()` | `16` | `1,705,508` | `0.91%` |
| 10 | `6831302621400150014` | `INSERT auth.refresh_tokens` | `339` | `1,424,078` | `0.76%` |
| 11 | `-4663351927482495507` | `complete_scheduler_dispatch(...)` | `4,491` | `1,381,088` | `0.74%` |
| 12 | `-5726416451909462000` | Historical full clean DB setup DDL | `1` | `1,165,535` | `0.62%` |
| 13 | `-2115976027280758809` | `INSERT auth.users` | `88` | `1,010,273` | `0.54%` |
| 14 | `-2069567637175164693` | `UPDATE autopilot_scheduler_state` | `2,556` | `997,858` | `0.53%` |
| 15 | `-8991713294077672168` | `INSERT auth.sessions` | `246` | `946,578` | `0.50%` |

> *Observation on #9:* `get_starx_cron_diagnostics()` emitted `~106 KiB` WAL/call over 16 calls despite being read-only SQL — investigate in M04 (hypothesis: page hint-bit FPIs when scanning bloated `net._http_response` / `cron.job_run_details` or Vault view behavior).

## 3. Top Statements by Temporary Blocks Written

| # | `queryid` | Statement | Calls | `temp_blks_written` | Approx MiB | Mean (ms) |
|---|---|---|---|---|---|---|
| 1 | `-3076875962393720596` | Supabase `pg-meta` / Studio `functions` introspection CTE | `45` | `52,362` | `409.08` (`9.09/call`) | `469.64` |
| 2 | `8139502406876928241` | Monitoring query over `pg_stat_statements` | `2` | `818` | `6.39` | `44.15` |
| 3 | `-838084380549559637` | Ad-hoc `pg_stat_statements` diagnostic | `1` | `548` | `4.28` | `230.62` |
| 4 | `-5352768272273449560` | Ad-hoc `pg_stat_statements` diagnostic | `1` | `548` | `4.28` | `29.29` |

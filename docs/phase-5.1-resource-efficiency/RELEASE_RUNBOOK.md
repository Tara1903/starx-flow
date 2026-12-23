# Release Runbook — Phase 5.1 (Template for M16–M18)

> **DO NOT EXECUTE** until M00 approval, M04–M15 completion, and separate M16 explicit owner production authorization are granted.

## 1. Pre-Release Gate Checklist (`M16`)
- [ ] All local checks green: `npm ci`, `npm run lint`, `npm run test:seo`, `npm run test:integrity`, `npm run build`, `npm run scan:secrets`, Connect & Autopilot regression suites.
- [ ] Isolated PG17 forward + rollback proof passed for every additive migration.
- [ ] Exact SHA-256 allowlist approved by owner for every new migration file under `supabase/migrations/`.
- [ ] No destructive DDL, no `VACUUM FULL`, no blocking `REINDEX`, no `pg_stat_reset`, no credential rotation.
- [ ] `security-auditor`, `code-reviewer`, and `verifier` sign-offs recorded for `ADR-51-06` RPC and DB fast-path gate.
- [ ] Capture `T0` read-only baseline snapshot (`phase51-pre-release.json`) immediately before applying changes.

## 2. Additive Migration Rollout (`M16–M17`)
1. Verify hosted ledger matches expected count (`77` + any approved interim entries) and `max_ver`.
2. Apply approved additive migrations strictly in timestamp order using `supabase db push` / approved migration pipeline.
3. Verify immediately post-migration:
   - `pg_cron` job `starx-receptionist-worker` active with approved schedule.
   - `cron.job_run_details` and `scheduler_dispatch_receipts` retention functions restricted to `service_role`/`postgres`.
   - New Connect authZ RPC has `SECURITY DEFINER`, `SET search_path = ''`, and `0` grants to `PUBLIC`, `anon`, `authenticated`.
   - Every essential queue still passes a synthetic due-item smoke check.

## 3. Automated Application Deployment (`M17`)
1. Merge reviewed `feat/phase-5.1-resource-efficiency` into `main` (no force-push; preserve owner changes).
2. Let GitHub Actions (`vercel-deploy.yml`) execute all gates and auto-promote Vercel deployment (`git.deploymentEnabled.main: false`).
3. Run low-impact canonical smoke tests against `https://starx-flow.runs-on.dev`: health `200`, AS/PRM `200`, unauth `/api/mcp` `401`, `/docs/connect` `200` (stale `503` banner removed), authenticated read/authZ smoke check, Connect warm perf (`n=10`).

## 4. Owner-Executed `pg_net` Upgrade (`M18`)
1. Owner checks Supabase Dashboard → Project Settings → Infrastructure for Postgres minor patch including **`pg_net >= 0.20.3`**.
2. Schedule patch in low-traffic window (brief restart expected).
3. Run read-only verification: confirm `pg_extension.extversion >= '0.20.3'` and re-check `pg_total_relation_size('net._http_response')` after TTL cycles (`< 5 MiB` expected vs `99.31 MiB` pre-patch).

## 5. Rollback Plan
- **Application rollback:** Re-promote previous verified Vercel deployment (`dpl_9kWfi2wGiwvr5M9SH2oZvLAm1fQF`) or revert merge commit on `main`.
- **Scheduler rollback:** Re-run `invoke_starx_receptionist_worker()` prior definition (`20261219050000` body) and restore `* * * * *` via `cron.schedule`.
- **Connect authZ rollback:** Feature-flag fallback in `authContext.ts` to existing multi-query path if single RPC returns unexpected error (fail-closed first, never fail-open!).

## 6. Post-Release 24h Verification (`M17`)
- Capture `T0 + 24h` read-only snapshot (no stats reset!).
- Confirm deltas meet `M17` targets across idle writes, cron WAL, `workspace_insights` updates, `autopilot_scheduler_state` updates, `net._http_response` size, and Connect p50/p95 latency.

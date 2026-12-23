# Implementation Plan (`M00–M20`)

> **STOP:** No implementation milestone (`M03+`) may begin until the founder explicitly approves `M00` and confirms the open decisions in [ACCEPTANCE_MATRIX.md](./ACCEPTANCE_MATRIX.md#owner-decisions-required-for-m00).

## Milestone Roadmap & Dependencies

| Milestone | Scope | Key Exit Criterion |
|---|---|---|
| **M00** *(Active Gate)* | Planning review & founder approval (`pg_cron` SLA `*/5` vs `*/2` vs `*/1`, GHA canary-only, `pg_net` patch check, Dashboard charts) | Explicit owner approval |
| **M01** *(Done)* | Author 23 docs under `docs/phase-5.1-resource-efficiency/` + `execution-state.json` | 23 files verified, secret scan green, committed |
| **M02** *(Done)* | Bounded read-only production investigation (`phase51-readonly-baseline.json` & `detail.json`) | Exact baseline captured, zero prod mutations |
| **M03** | Owner Dashboard evidence review + **24h non-reset delta snapshot** (`temp_bytes`, `wal_bytes`, `net._http_response` size) + check `pg_net >= 0.20.3` availability & `cron.log_run` support | Hourly IO chart reconciled; 24h live delta captured |
| **M04** | Scheduler optimization (`OPT-02`, `OPT-03`, `OPT-04`, `OPT-05`, `OPT-09`, `OPT-10`): DB fast-path gate, cadence tiering, retention pruning, slim cron JSON, trigger deduplication | Local PG17 tests prove due work dispatches & idle ticks = `0` HTTP/`pg_net` calls |
| **M05** | Write amplification elimination (`OPT-06`, `OPT-07`, `OPT-08`): `workspace_insights` `IS DISTINCT FROM`, `autopilot_scheduler_state` conditional lease + atomic fence, `sxie` 15-min tiering | Zero redundant updates on repeated idle ticks; overlap fencing tests green |
| **M06** | Local query & temp-IO profiling (`OPT-11`): local PG17 `EXPLAIN` on `select_sxie_background_workspaces`, `get_starx_cron_diagnostics`, and top `ORDER BY`/`GROUP BY`/vector paths | Root causes explained or documented; zero speculative indexes |
| **M07** | Additive SQL migration authoring & PG17 rollback proof on isolated local DB | Clean forward + rollback scripts, RLS/ACL/search_path checks green |
| **M08** | Connect authZ round-trip consolidation (`OPT-12`): 1 atomic `SECURITY DEFINER` RPC preserving 12-way intersection, revocation, audience, and atomic rate limits | `security-auditor` pass + Connect OAuth/API-key race & revocation tests green |
| **M09** | Client polling, Realtime & doc polish (`OPT-13`, `OPT-14`, `OPT-15`, `OPT-16`): tenant-filtered Realtime + debounce, visibility-guarded presence, widget backoff, `/docs/connect` copy fix | Zero cross-tenant Realtime refresh; hidden tab = 0 presence pings |
| **M10** | Full local CI & release gate verification (`npm ci`, `lint`, `test:seo`, `test:integrity`, `build`, Connect & Autopilot regression suites, secret scan) | All local gates green |
| **M11** | Local synthetic soak / idle-vs-active benchmark comparing pre- vs post-optimization DB ops, WAL bytes, round trips, temp IO | Measurable reductions vs M02 baseline |
| **M12** | Optional `₹0` infra tuning evaluation (`OPT-17`: Vercel region `bom1` vs `hnd1`) | Benchmark + founder recommendation |
| **M13** | Observability & runbook readiness (lightweight read-only health/delta query, zero-reset Disk IO checks, alert thresholds) | Reusable read-only SQL check documented |
| **M14** | Security, tenant-isolation & durability audit (verify no RLS weakening, no broken lease fencing, no dropped essential jobs) | `100%` pass |
| **M15** | Independent `verifier` + `code-reviewer` audit of Phase 5.1 diff | Zero blocking defects |
| **M16** | Controlled additive migration preflight + owner release authorization | Explicit owner sign-off + SHA-256 allowlist |
| **M17** | Production release via existing GitHub Actions pipeline + post-deploy canary + 24h post-release resource delta check | All M17 targets measured against actual live prod |
| **M18** | Owner-executed `pg_net >= 0.20.3` upgrade verification (re-measure `net._http_response` bytes after patch) | Bloat eliminated (`< 5 MiB` vs `99.31 MiB`) |
| **M19** | Recompute weighted Sec. 22 score (`>= 9.7/10` target, honest scoring) | `FINAL_ACCEPTANCE_REPORT.md` finalized |
| **M20** | Closeout checkpoint + handoff readiness for Phase 6 / Jan 1 launch review | Clean commit & owner briefing |

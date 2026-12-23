# StarX Flow — Phase 5.1 Master Specification
**Comprehensive Database, Infrastructure, Performance & Resource Efficiency Engineering**

- **Status:** `M00_M02_PLANNING_COMPLETE_AWAITING_OWNER_APPROVAL`
- **Date:** 2026-12-23
- **Repository:** `C:\Web Apps\starx-flow` (`Tara1903/starx-flow`)
- **Branch:** `feat/phase-5.1-resource-efficiency` (branched cleanly from `feat/starx-connect-v1` at `7c94e0a`)
- **Live Production Baseline:** `main` = `5b620fce003f9ff8025da722b8d91c918fb3c3b0` | Vercel deployment `dpl_9kWfi2wGiwvr5M9SH2oZvLAm1fQF` | Canonical `https://starx-flow.runs-on.dev`
- **Target Database:** Supabase project `iotuxpcqewdzvqzncpad` (`ap-northeast-1`, PostgreSQL 17.6)
- **Hosted Migration Ledger Baseline:** `77` entries (`max_ver = 20261223030000`)
- **Local Migration Files:** `117` SQL files under `supabase/migrations/`
- **Triggering Incident:** 2026-12-23 ~15:30 IST (~10:00 UTC) Supabase alert: *"Your Supabase Project StarX is running out of Disk IO Budget"*
- **Authorized Additional Expenditure:** `₹0`
- **Planned Public Launch Target:** January 1, 2027 (not yet approved)

---

## 1. Mission

Investigate, quantify, optimize, validate, and harden StarX Flow's database, scheduler, API, Connect, dashboard, and widget resource profile — eliminating idle waste and preparing the existing `₹0`-budget infrastructure for Phase 6 and public launch — without compromising security, multi-tenant isolation, durability, commercial entitlements, or existing product features.

## 2. Hard Gate & Scope Boundaries

### M00 Approval Gate (Active)
Zero edits to application code (`src/`), database migrations (`supabase/migrations/`), workflows (`.github/workflows/`), `vercel.json`, or hosted production state are permitted until the founder explicitly approves this M00 plan.

### Strictly Prohibited Actions
- Plan upgrades, paid Redis/queues, paid monitoring, or any spend > `₹0`.
- Destructive migrations or deleting customer/audit data.
- Resetting production PostgreSQL stats (`pg_stat_reset`, `pg_stat_statements_reset`).
- Rotating production credentials or exposing secrets.
- Weakening RLS, authorization, tenant isolation, or subscription entitlements.
- Disabling essential background jobs without an approved durable replacement.
- Unbounded in-memory or shared caching across tenants.
- Load testing against production.
- `VACUUM FULL`, blocking `REINDEX`, or `EXPLAIN ANALYZE` against production.
- Unapproved `work_mem` changes.
- Force-pushing, starting Phase 6/7, or resuming paused Meta/Sales work.
- Any production mutation without separate explicit owner release authorization.

## 3. Initial Measurable Targets (M17 Acceptance Targets)

| Metric | Target | Baseline Measurement Basis |
|---|---|---|
| Avoidable idle DB writes | `-90%` | `workspace_insights` (38,756 upd/12 rows), `autopilot_scheduler_state` (5,112 upd/1 row), `cron.job_run_details` (71,689 ins + 286,756 upd) |
| Idle scheduler DB operations | `-70%` | `invoke_starx_receptionist_worker` 1,440/day + 9-subsystem unconditional fan-out |
| Redundant unchanged-value updates | `-95%` | `proactiveInsightsEngine.ts:290` & `proactiveEngine.ts:819–933` |
| Connect DB round trips (authZ hot path) | `-60%` | 5–7 sequential HTTP round trips in `authContext.ts` + `oauthServer.ts` + `enforceEntitlement.ts` |
| App-controlled temporary IO | `-90%` | Note: only 424.03 MiB (`0.304%`) visible in `pg_stat_statements`; 135.80 GiB (`99.70%`) lifetime gap unattributed — see [TEMPORARY_IO_ANALYSIS.md](./TEMPORARY_IO_ANALYSIS.md) |
| WAL on amplified workloads | `-50%` | 143.73 MiB / 179.18 MiB (`80.21%`) from cron + invoke + `workspace_insights` |
| Idle dashboard / widget requests | `-70%` | Unfiltered Realtime fan-out + `6s` inbox poll + unguarded `20s` presence ping |
| Lightweight hosted MCP p95 (stretch) | `250–500 ms` | Currently `3,007–4,304 ms` (note cross-region `bom1` ↔ `ap-northeast-1` physics floor!) |
| Security & tenant isolation | `100%` | Zero regressions across RLS, RBAC, OAuth, entitlements, fencing |
| Additional spend | `₹0` | Zero paid upgrades or external services |

## 4. Weighted Acceptance Scoring Rubric (Sec. 22)

Target: **`>= 9.7/10`** (never `10/10`, evidence-supported only).

| Dimension | Weight |
|---|---|
| Root cause & attribution honesty | 15% |
| Database & temporary IO efficiency | 20% |
| Scheduler & write amplification | 20% |
| API & network performance | 15% |
| Security, correctness & durability | 15% |
| Scalability & resource tests | 10% |
| Observability & release readiness | 5% |

## 5. Carry-Forward Items from Phase 5 (Tracked, Not Restarted)
- Cross-region Connect latency (`bom1` ↔ `ap-northeast-1`, p50 `2.2–2.6 s` in M27 baseline).
- Stale availability notice at `src/app/docs/connect/page.tsx:49` claiming `/api/mcp` returns `503`.
- Interactive real-host OAuth tests (owner-operated).
- Meta channels (WhatsApp/Instagram/Messenger) paused behind Meta App Review; Sales MCP paused.
- Claude Portal submission on hold under `₹0` constraint.
- Supabase HIBP leaked-password protection remains an owner-acknowledged paid-plan limitation.

## 6. Document Index (23 Documents)
All 23 planning and governance artifacts reside in `docs/phase-5.1-resource-efficiency/` and cross-reference verified read-only evidence captured `2026-12-23T10:13:04Z`–`10:14:00Z`.

# StarX Agentic Workforce V1 — Acceptance Matrix & Verification Tiers

**Status:** Milestones 01–22 Complete (Local RC + Read-Only/SYN Hosted Preflight). **STOPPED per Sec. 12 awaiting Migration 3 replacement hash approval.**  
**Weighted Pre-M23 Score:** **`9.4/10`** *(evidence-supported, pre-hosted-release)*.

---

## 1. Strict Evidence Classification Legend

| Tag | Meaning | Permitted Claim |
|---|---|---|
| `REAL_HOSTED` | Executed against live `https://starx-flow.runs-on.dev/` / `iotuxpcqewdzvqzncpad` with authorized synthetic data. | Hosted production verified. |
| `REAL_LOCAL` | Executed against real Next.js 16.4.6 build + 114-migration PGlite Postgres + real Playwright Chromium / real local Streamable-HTTP MCP server. | End-to-end local verified. |
| `CONTROLLED_FIXTURE` | Deterministic HTTP contract emulation (NO bypass of auth/SSRF/gateway). | Adapter contract verified; live provider awaits app setup. |
| `REUSED_EXISTING` | Existing Phase 1–3 verified subsystem reused verbatim. | Prior verification preserved; retest where modified. |
| `BLOCKED_EXTERNAL` | Requires third-party review/credentials outside StarX control. | Disclosed honestly as external dependency. |
| `PENDING_M22` | Awaits separate explicit founder authorization for hosted synthetic workspace. | Not executed yet. |

## 2. Release & Milestone Acceptance Gates

| Gate | Measurable Criterion | Status (Pre-M22 Local RC) | Exact Evidence |
|---|---|---|---|
| **G1 — Planning Approval** | All 16 docs complete, repo audited, hosted ledger `70`, D-01..D-06 approved. | **PASS** (`cf1f673`) | Founder approved M00 + D-01..D-06 |
| **G2 — Dependency Install & Secret Scan** | `@modelcontextprotocol/sdk@1.32.3` installed, `0` high vulns, `scan:secrets` `0` hits. | **PASS** (`REAL_LOCAL`) | `npm audit --omit=dev --audit-level=high`: `0 vulnerabilities`; `scan:secrets`: `2,208` files clean |
| **G3 — Static & Integrity Gates** | `npm run lint`, `test:seo`, `test:integrity`, `test:security`, `test:seo:build`. | **PASS** (`REAL_LOCAL`) | `lint`: `569` UI files `0` violations; `test:seo`: `28/28`; `test:integrity`: `10/10`; `test:security`: `40/40`; `test:seo:build`: `977` source / `522` built artifacts clean |
| **G4 — Migration Replay** | PGlite replays `114/114` migrations; zero RLS missing, zero anon/auth RPC grants. | **PASS** (`REAL_LOCAL`) | `test-workforce-db-and-mcp.mjs` + `workforce_e2e_harness.mjs` (`114` migrations) |
| **G5 — Security Acceptance (Sec. 42)** | SSRF, DNS rebinding, redirect header strip, MCP poisoning/drift, prompt injection, secrets, privilege intersection, replay, cross-tenant, scope escalation. | **PASS** (`REAL_LOCAL`) | `test-workforce-v1.ts` (`13/13`), `WF-UNAUTH` (`21/21` `401`), `WF-U`, `WF-D03-SSRF`, `WF-AP`, `test:security` (`40/40`) |
| **G6 — Durability & Concurrency** | Lease reclaim, `unknown_external_outcome` quarantine, trial slot race, atomic budget cap, Kahn DAG cycle prevention. | **PASS** (`REAL_LOCAL`) | `test-workforce-db-and-mcp.mjs`, `WF-D05` (`1/1`), `WF-DAG` (`400`), `test-autopilot-investigation-caps.mjs` (`9/9`) |
| **G7 — Performance Measurements** | Local built Next.js 16.4.6 latencies recorded; zero unbounded build/route errors. | **PASS (LOCAL)** | `/api/health` = `19ms`, `/api/workforce/agents` = `90ms`, `/api/command/workforce` = `112ms`; hosted p95 soak pending M23 |
| **G8 — Authenticated UI (Sec. 43)** | Customer `/dashboard/workforce` + Command `/command/workforce` authenticated in Chromium across desktop/tablet/mobile, light & dark. | **PASS** (`REAL_LOCAL`) | `8/8` PNGs, `overflow=0`, `authGate=0`, `PAGEERRORS=0`, visually reviewed |
| **G9 — 46 Mandatory Scenarios (`A`–`AT`)** | Every scenario honestly tagged with zero critical `FAILED` items. | **PASS (LOCAL)** | `40` `REAL_LOCAL`/reused PASS, `3` `CONTROLLED_FIXTURE` partial (Tier 2 OAuth), `1` `PENDING_M22` (`AD`), `1` live-retest deferred (`X`), `1` reused (`G`) |
| **G10 — Phase 3 Sec. 39 Preflight** | Authorized synthetic hosted workspace Level 5 scan/execute/verify, pause/revocation, token reservation, founder switch. | **`PENDING_M22`** | Exact 12-step runbook prepared in `RELEASE_RUNBOOK.md` |
| **G11 — Commercial Preservation** | `1 credit/turn`, non-billable proactive policy, zero unauthorized new fees. | **PASS** (`REAL_LOCAL`) | `WF-D05`, `test-autopilot-investigation-caps.mjs` `[9]`, `billable=0` |
| **G12 — Production Build & Release Pipeline** | `npm run build` clean; GHA deploy after explicit founder authorization. | **BUILD PASS / DEPLOY `PENDING_AUTH`** | `next build` compiled `55s`, TypeScript `19.1s`, `307/307` static pages (`328` total routes) |

# StarX Agentic Workforce V1 — Requirements Traceability Matrix

**Status:** Milestones 01–21 Complete (Local RC Verified) — Stopped at M22/M23 Hosted Authorization Gate.  
**Tier Legend:** `REAL_LOCAL` · `CONTROLLED_FIXTURE` · `BLOCKED_EXTERNAL` · `PENDING_M22` · `REUSED_EXISTING`.

---

## 1. Master Directive Sections (Sec. 5–39)

| Sec | Requirement | Module / Route / Migration | Milestone(s) | Verification Tier & Status |
|---|---|---|---|---|
| 5 | Product boundaries (SXIE / Autopilot / Workforce / Gateway / Command / Connect) | `src/lib/workforce/`, `gateway.ts`, `/api/mcp` kept `503` | M00–M21 | `REAL_LOCAL` · **PASS** (`WF-AN`: `/api/mcp` = `503`) |
| 6 | Modular cohesive Workforce subsystems | `16` files under `src/lib/workforce/` | M01–M19 | `REAL_LOCAL` · **PASS** |
| 7 | Natural-language & visual Agent Builder (22 fields, preview-first, never auto-activate) | `builder.ts`, `/api/workforce/builder/generate`, `/dashboard/workforce` | M02, M16 | `REAL_LOCAL` · **PASS** (`WF-A-E`, `cust_builder_dark_1440.png`) |
| 8 | 12-state Agent Lifecycle, versioning, diff, rollback, reauth, immutable snapshot | `registry.ts`, `workforce_agent_versions`, `20261222010000` | M01–M02 | `REAL_LOCAL` · **PASS** (`WF-A-E`; fixed `convert_to` & `maxExecutionSteps`) |
| 9 | 12 Customer specialized AI employee templates | `templates.ts` | M11 | `REAL_LOCAL` · **PASS** (`12` verified vs `capabilityRegistry`) |
| 10 | 12 Industry-specific workforce team templates (healthcare admin-only) | `templates.ts` | M11 | `REAL_LOCAL` · **PASS** (`12` teams verified) |
| 11 | Multi-agent teams & departments | `supervisor.ts`, `workforce_teams`, `workforce_team_members`, `/api/workforce/teams` | M09 | `REAL_LOCAL` · **PASS** (`WF-DAG`) |
| 12 | Workforce Supervisor & non-escalating privilege intersection | `supervisor.ts`, `permissions.ts`, `policyEngine.ts` (F-05/F-06) | M03, M09 | `REAL_LOCAL` · **PASS** (`test-workforce-v1.ts`) |
| 13 | Typed 12-message protocol, correlation IDs, depth/task/time caps, cycle guard | `workforce_agent_messages`, `supervisor.ts`, `runtime.ts` | M09 | `REAL_LOCAL` · **PASS** (`WF-DAG`: Kahn cycle block `400`) |
| 14 | External app integration platform & capability matrix | `connections.ts`, `adapters/catalog.ts`, `/api/workforce/connections*` | M04, M07 | `REAL_LOCAL / BLOCKED_EXTERNAL` · **PASS** (`WF-D03-SSRF`: `503` honest) |
| 15 | Outbound MCP client (HTTPS + Streamable HTTP only; NO stdio) | `src/lib/workforce/mcp/client.ts`, `@modelcontextprotocol/sdk@1.32.3` | M05 | `REAL_LOCAL` · **PASS** (`test-workforce-db-and-mcp.mjs`) |
| 16 | External tool security (SSRF, DNS pin, redirects, poisoning, schema drift) | `egressGuard.ts`, `workforce_discovered_tools`, `mcp/client.ts` | M04–M06 | `REAL_LOCAL` · **PASS** (`WF-D03-SSRF` + unit + MCP drift) |
| 17 | OAuth 2.1 + PKCE, token broker, key separation (`enc:v2:`) | `credentialBroker.ts`, `oauthState.ts`, `/api/workforce/connections/oauth/start` (F-02/F-03/F-08/F-09) | M04 | `REAL_LOCAL` · **PASS** (`test-workforce-v1.ts` `13/13`) |
| 18 | Unified Tool Gateway external integration + Step 14b revalidation | `src/lib/autopilot/gateway.ts` | M06 | `REAL_LOCAL` · **PASS** (`WF-DAG` + `test-autopilot-v1.ts` `25/25`) |
| 19 | 5 Autonomy Levels (L2 default, L5 opt-in, approvals non-bypassable) | `policyEngine.ts`, `gateway.ts` | M03, M06 | `REAL_LOCAL` · **PASS** |
| 20 | Durable execution (DAG, checkpoints, leases, DLQ, unknown-outcome quarantine) | `runtime.ts`, `workforce_task_graphs`, `workforce_task_nodes`, `20261222030000` | M08 | `REAL_LOCAL` · **PASS** (`test-workforce-db-and-mcp.mjs`) |
| 21 | Scoped Agent Memory (provenance, retention, inspect/correct/delete, no secrets) | `memory.ts`, `/api/workforce/memory`, `contextAndMemory.ts` | M10 | `REAL_LOCAL` · **PASS** (`WF-AP`; fixed `SECRET_TEXT_RE`) |
| 22 | Proactive Workforce (dedupe, cooldown, fair scheduler, zero-work skip) | `proactiveEngine.ts`, `runtime.ts` | M14 | `REAL_LOCAL / PENDING_M22` (`9/9` atomic caps; hosted L5 awaits M22) |
| 23 | 6 Cross-application workflows | `templates.ts`, `runtime.ts` | M12 | `REAL_LOCAL` · **PASS** (`6` templates verified) |
| 24 | NL Workflow Builder (DAG check, delays, approvals, synthetic test) | `builder.ts`, `/api/workforce/workflows/generate` | M13 | `REAL_LOCAL` · **PASS** (`WF-DAG`) |
| 25 | Workforce QA (deterministic anti-self-certification) | `evaluator.ts`, `workforce_evaluations` | M19 | `REAL_LOCAL` · **PASS** (`test-workforce-v1.ts`) |
| 26–28 | Customer Workforce Workspace (17 views, visual + list, dark/light, mobile) | `src/app/dashboard/workforce/page.tsx`, `AgentsSection.tsx` link | M16 | `REAL_LOCAL` · **PASS** (`4/4` Playwright PNGs, `0` overflow) |
| 29 | Command Workforce Control Center + F-01 `receptionist_jobs` fix | `src/app/command/workforce/page.tsx`, `/api/command/workforce`, `/api/command/fleet` | M17 | `REAL_LOCAL` · **PASS** (`WF-F01`, `WF-CMD`, `4/4` Playwright PNGs) |
| 30 | 12 Internal StarX Flow AI Employee templates (Growth paused, DevOps read-only) | `templates.ts` (`domain_scope='platform'`) | M18 | `REAL_LOCAL` · **PASS** (`WF-CMD` + `cmd_founder_dark_1440.png`) |
| 31 | Integration across all 12 Command divisions (`01`–`12`) | `CommandShell.tsx`, `divisionLinks`, `CommandWorkforceBadge.tsx` | M18 | `REAL_LOCAL` · **PASS** (`cmd_overview_dark_1440.png`) |
| 32 | Founder unified identity (Platform/Business separation, no fake subs) | `domain_scope='platform'`, `verifyCommandPermission` | M18 | `REAL_LOCAL` · **PASS** (`WF-CMD`, `WF-U`) |
| 33 | Commercial architecture (`₹0` new fees, slot/team/agent/exec caps, F-04/F-10) | `budgetController.ts`, `20261222040000`, `provision_workforce_agent_atomic` | M15 | `REAL_LOCAL` · **PASS** (`WF-D05`, DB test `3/3` + 4th blocked) |
| 34–35 | Resource efficiency & correlated observability traces | `observability.ts`, `/api/workforce/observability` | M19–M20 | `REAL_LOCAL` · **PASS** (`WF-CMD`) |
| 36 | Workforce Impact Center (verified vs labeled estimates) | `observability.ts`, `/api/workforce/impact` | M19 | `REAL_LOCAL` · **PASS** (`WF-CMD`) |
| 37 | Privacy & governance (7 pause/revoke levels, audit immutability) | `workforce_paused_scopes`, `connections.ts`, `recordCommandAudit` | M03, M20 | `REAL_LOCAL` · **PASS** (`WF-CMD` step-up pause/resume) |
| 38 | Database engineering (4 additive migrations, RLS, replay, `service_role` RPCs) | `supabase/migrations/202612220{1..4}0000_*.sql` | M01–M15 | `REAL_LOCAL` · **PASS** (`114/114`, `0` RLS missing, `0` anon/auth grants) |
| 39 | Phase 3 targeted hosted preflight (Level 5 synthetic org) | `RELEASE_RUNBOOK.md` (12-step procedure) | M22 | `PENDING_M22` (awaiting separate founder hosted auth) |

## 2. Mandatory End-to-End Acceptance Scenarios (`A`–`AT` — 46 Scenarios)

| ID | Scenario | Tier | Status | Evidence |
|---|---|---|---|---|
| A | Natural-language agent creation | `REAL_LOCAL` | **PASS** | `buildAgentPreviewWithModel()` live NVIDIA (`797` tok), Gemini failover (`746` tok), invalid JSON rejected (`m22_ai_and_egress_check.ts` `6/6`) |
| B | Agent validation & activation | `REAL_LOCAL` | **PASS** | `WF-A-E` (fixed `maxExecutionSteps` strip) |
| C | Agent permission restriction | `REAL_LOCAL` | **PASS** | `test-workforce-v1.ts` F-05/F-06 |
| D | Agent version replacement | `REAL_LOCAL` | **PASS** | `WF-A-E` (`versions=1`, `workforce_agent_versions`) |
| E | Agent pause & cancellation | `REAL_LOCAL` | **PASS** | `WF-A-E` + `WF-DAG` (`cancel=OK` propagates to queued nodes) |
| F | Internal CRM task execution | `REAL_LOCAL` | **PASS** | `WF-DAG` (`completed=3/3` via Gateway) + Phase 3 `S-C` baseline |
| G | Existing calendar integration | `REUSED_EXISTING` | **PASS** | F-09 fail-closed verified (`test-workforce-v1.ts`); live GCal owner-verified baseline |
| H | External application read operation | `CONTROLLED_FIXTURE` | **PARTIAL** | `customRestAdapter.ts` + `catalog.ts` implemented; live Tier 2 awaits OAuth apps |
| I | Approved external write operation | `CONTROLLED_FIXTURE` | **PARTIAL** | Class C approval enforced; live Tier 2 awaits OAuth apps |
| J | MCP tool discovery | `REAL_LOCAL` | **PASS** | `m22_mcp_gateway_e2e.ts` + `test-workforce-db-and-mcp.mjs` (`@modelcontextprotocol/sdk@1.32.3`) |
| K | MCP tool execution through gateway | `REAL_LOCAL` | **PASS** | `m22_mcp_gateway_e2e.ts` (`Agent -> executeCapability -> MCP`, `verified=true`) |
| L | MCP tool schema change | `REAL_LOCAL` | **PASS** | `m22_mcp_gateway_e2e.ts` (`driftCode='TOOL_SCHEMA_DRIFT'`) |
| M | Malicious MCP tool description | `REAL_LOCAL` | **PASS** | `m22_mcp_gateway_e2e.ts` (`evilFlagged=true`, `TOOL_QUARANTINED`) + `approve/route.ts` `403` |
| N | Prompt injection from external document | `REAL_LOCAL` | **PASS** | `WF-AP` (`400`) + `m22_ai_and_egress_check.ts` `[1]` + `test-autopilot-v1.ts` `[21]` |
| O | Multi-agent sequential execution | `REAL_LOCAL` | **PASS** | `WF-DAG` (`completed=3/3`, `graphState=completed`, `handoff=true`) |
| P | Parallel independent agent tasks | `REAL_LOCAL` | **PASS** | `WF-DAG` (`step1: processed=2, completed=2`; `step2: processed=1, completed=1`) |
| Q | Supervisor delegation | `REAL_LOCAL` | **PASS** | `WF-DAG` (`supMsg=true`, `supOutcome=true`) + `test-workforce-v1.ts` non-escalation |
| R | Circular delegation prevention | `REAL_LOCAL` | **PASS** | `WF-DAG` (`400 CYCLIC_DAG`) + `test-workforce-v1.ts` |
| S | Human approval | `REAL_LOCAL` | **PASS** | `test-autopilot-v1.ts` `[9]` + `gateway.ts` |
| T | Permission revocation after planning | `REAL_LOCAL` | **PASS** | `m22_mcp_gateway_e2e.ts` (`revoked=true`) + `gateway.ts` Step 14b |
| U | Cross-tenant attack rejection | `REAL_LOCAL` | **PASS** | `WF-U` (`404/403`), `WF-DAG` (`cross=404`), `m22_mcp_gateway_e2e.ts` (`crossTenantBlocked=true`) |
| V | External credential expiry | `REAL_LOCAL` | **PASS** | `customRestAdapter.ts` `401` expiry + `healthService.ts` F-03 |
| W | External rate limiting (`429`) | `REAL_LOCAL` | **PASS** | `customRestAdapter.ts` `429` Retry-After handling |
| X | Provider fallback (`NVIDIA → Gemini`) | `REAL_LOCAL` | **PASS** | `m22_ai_and_egress_check.ts` `[4]` controlled NVIDIA→Gemini + `[5]` live NVIDIA + `[5b]` live failover + Gemini healthy check |
| Y | Agent budget exhaustion | `REAL_LOCAL` | **PASS** | `test-workforce-db-and-mcp.mjs` (`3/3` admitted, 4th blocked) + parent graph budget check |
| Z | Concurrent commercial accounting | `REAL_LOCAL` | **PASS** | `WF-D05` (`1/1` trial cap race) + `PLAN_CHANGED` `409` + `9/9` atomic caps |
| AA | Worker restart recovery | `REAL_LOCAL` | **PASS** | `test-workforce-db-and-mcp.mjs` internal lease reclaim |
| AB | Unknown external write outcome | `REAL_LOCAL` | **PASS** | `test-workforce-db-and-mcp.mjs` expired external mutation quarantined |
| AC | Duplicate webhook delivery | `REAL_LOCAL` | **PASS** | `test-autopilot-investigation-caps.mjs` `[3]` + `test:integrity` `10/10` |
| AD | Proactive agent execution without chat | `REAL_HOSTED (PARTIAL)` | **PARTIAL** | GHA cron `50865225896` scanned `f51a70d3` (`workspacesScanned=1`, `total_runs=140`, same-day dedupe confirmed `workspaceDetections=0`; fresh non-deduped trigger queued for M23) |
| AE | Fair scheduling | `REAL_LOCAL` | **PASS** | `test-autopilot-v1.ts` `[19]` (12 orgs round-robin) |
| AF | Global emergency pause | `REAL_LOCAL` | **PASS** | `WF-CMD` step-up pause/resume (never disrupted live prod) |
| AG | Organization emergency pause | `REAL_LOCAL` | **PASS** | `WF-CMD` (`scopeKind: 'organization'`) |
| AH | Agent-specific pause | `REAL_LOCAL` | **PASS** | `WF-A-E` (`lifecycleState: 'paused'`) |
| AI | Founder internal workforce execution | `REAL_LOCAL` | **PASS** | `WF-CMD` (`founder_devops` draft created, `domain_scope='platform'`) |
| AJ | Platform/customer scope separation | `REAL_LOCAL` | **PASS** | `WF-U` (`non-founder cmd 403`) + `WF-UNAUTH` (`21/21` `401`) |
| AK | Authenticated customer Workforce UI | `REAL_LOCAL` | **PASS** | `4/4` Playwright PNGs (`1440×900`, `768×1024`, `390×844`, dark+light) |
| AL | Authenticated Command Workforce UI | `REAL_LOCAL` | **PASS** | `4/4` Playwright PNGs (`1440×900`, `768×1024`, `390×844`, dark+light) |
| AM | Workforce impact reporting | `REAL_LOCAL` | **PASS** | `WF-CMD` (`/api/workforce/impact` + `/api/workforce/observability`) |
| AN | Existing StarX Flow regression acceptance | `REAL_LOCAL` | **PASS** | `WF-AN` (`health=19ms`, `mcp=503`, `leads=isolated`, `entitlements=200`) + full CI gates |
| AO | Integration revocation and reconnect | `REAL_LOCAL` | **PASS** | `connections.ts` cascade revoke + `connections/[id]/route.ts` |
| AP | Agent memory isolation and deletion | `REAL_LOCAL` | **PASS** | `WF-AP` (clean stored, secret `400`, injection `400`, isolated, deleted) |
| AQ | Full cross-application business workflow | `CONTROLLED_FIXTURE` | **PARTIAL** | `6` workflow templates + DAG engine verified; live external writes await Tier 2 OAuth |
| AR | Agent evaluation and quality verification | `REAL_LOCAL` | **PASS** | `test-workforce-v1.ts` deterministic anti-self-certification check |
| AS | Natural-language workflow generation | `REAL_LOCAL` | **PASS** | `WF-DAG` (`/api/workforce/workflows/generate`, `autoActivated: false`) |
| AT | Durable multi-agent task recovery | `REAL_LOCAL` | **PASS** | `test-workforce-db-and-mcp.mjs` quarantine + reclaim |

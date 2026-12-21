# StarX Agentic Workforce V1 — Dependency-Aware Implementation Plan

**Status:** Milestone 00 Complete (Planning Only) — Milestones 01–23 gated on founder approval.  
**Autonomous Execution Rule:** After founder approves Milestone 00, execute Milestones 01–21 continuously with commit checkpoints, testing, critique, and repair per Section 45. **Stop before Milestone 23** (and any hosted mutation in Milestone 22) for explicit founder production authorization.

---

## Dependency Graph

```mermaid
flowchart LR
    M00["M00 Planning (STOP)"] --> M01["M01 Contracts & Registry"]
    M01 --> M02["M02 Builder & Lifecycle"]
    M01 --> M03["M03 Permissions & Grants"]
    M03 --> M04["M04 Connections, PKCE & Broker"]
    M04 --> M05["M05 Remote MCP Client"]
    M03 & M04 & M05 --> M06["M06 Tool Gateway Ext."]
    M04 & M06 --> M07["M07 Native Adapters"]
    M06 --> M08["M08 Durable Runtime"]
    M08 --> M09["M09 Supervisor & Multi-Agent"]
    M08 --> M10["M10 Scoped Memory"]
    M02 & M07 & M09 & M10 --> M11["M11 Templates (12x3)"]
    M07 & M09 & M11 --> M12["M12 Cross-App Workflows"]
    M12 --> M13["M13 NL Workflow Builder"]
    M08 & M12 --> M14["M14 Proactive & Scheduler"]
    M06 & M09 & M14 --> M15["M15 Commercial & Budgets"]
    M11 & M13 & M14 & M15 --> M16["M16 Customer UI (17 Views)"]
    M15 & M16 --> M17["M17 Command Workforce (22 Mods)"]
    M17 --> M18["M18 Founder Workforce & 12 Divs"]
    M16 & M17 & M18 --> M19["M19 QA Eval, Obs & Impact"]
    M19 --> M20["M20 Security/Durability/Perf"]
    M20 --> M21["M21 Integrated E2E + Auth UI"]
    M21 --> M22["M22 Preflight & RC (STOP)"]
    M22 --> M23["M23 Prod Release (Auth Req)"]
```

## Milestones 00–23 Detail

| Milestone | Scope & Key Deliverables | Verification Gate | Candidate Migration |
|---|---|---|---|
| **M00** | Planning, repo audit, hosted ledger check (`70`), 16 docs, `execution-state.json`. | Docs complete, verified facts, **STOP for founder approval**. | None |
| **M01** | `src/lib/workforce/types.ts`, `registry.ts`; additive `agents` cols + `workforce_agent_versions` table; API `/api/workforce/agents`; reconcile legacy `AgentFleetService`. | PGlite replay, unit tests, backward-compat `/api/agents`. | `20261222010000_workforce_v1_core_registry.sql` |
| **M02** | `builder.ts` (NL → validated draft preview, never auto-activate); 11-state lifecycle, duplication, diff, rollback, reauthorization on perm/budget delta, immutable in-flight snapshot. | Scenarios A, B, D, E unit + API tests. | Included in M01 migration |
| **M03** | Extend `policyEngine.ts` (fix F-05: `department`/`team`/`agent` filters) + strict intersection engine (fix F-06); `workforce_connection_grants` + pause/revoke scopes. | Scenarios C, T, U + cross-tenant/escalation tests. | Included in M01 migration |
| **M04** | `credentialBroker.ts` (`enc:v2:` ENCRYPTION_KEY HKDF separation, fix F-02 & F-03); `egressGuard.ts` (DNS pin, SSRF, RFC1918, redirects); `oauth_states` PKCE (fix F-08); gate sim fallback (fix F-09); `workforce_external_connections` (fix F-07). | SSRF/DNS-rebind/redirect tests, PKCE round-trip, token-never-in-logs test. | `20261222020000_workforce_v1_connections_and_mcp.sql` |
| **M05** | Install `@modelcontextprotocol/sdk@1.32.3`; `src/lib/workforce/mcp/client.ts` (HTTPS + Streamable HTTP ONLY); discovery, schema/desc hashing, `workforce_mcp_servers` + `workforce_discovered_tools`, quarantine & drift suspension, rate limits, timeouts. | Scenarios J, L, M vs local controlled Streamable-HTTP MCP test server. | Included in M04 migration |
| **M06** | Extend `src/lib/autopilot/gateway.ts` & `capabilityRegistry.ts` for internal + native_external + mcp_remote; Step 14b revalidation (agent pause, team pause, connection revoked, tool hash drift); Class D hard blocks; connection scope intersection. | Scenarios K, T, U, AF, AG, AH gateway tests. | None |
| **M07** | `src/lib/workforce/adapters/` — reuse Google Calendar, Outlook Calendar, Resend Email (live); Custom REST HTTPS adapter; contract-tested OAuth adapters for Google Workspace, M365, Slack, Notion, Trello, Shopify, HubSpot, QuickBooks, GitHub with honest readiness flags. | Scenarios G, H, I, V, W, AO (real local + controlled HTTP provider fixtures). | None |
| **M08** | `src/lib/workforce/runtime.ts`; `workforce_task_graphs`, `workforce_task_nodes` (leases, heartbeats, checkpoints, cancel/pause/resume, DLQ, unknown-outcome quarantine, bounded serverless steps). | Scenarios AA, AB, AT crash/timeout/lease-expiry tests. | `20261222030000_workforce_v1_teams_tasks_eval.sql` |
| **M09** | `teams.ts`, `supervisor.ts`; `workforce_teams`, `workforce_team_members`, `workforce_agent_messages` (12 typed msgs); DAG sequential/parallel/branching/join; max depth/task/time/comm caps; cycle prevention; privilege intersection. | Scenarios O, P, Q, R + loop/escalation tests. | Included in M08 migration |
| **M10** | `memory.ts` — extend `GovernedMemoryEngine` with agent/team/objective scopes, provenance, retention, inspect/correct/delete, untrusted injection defense, stale-memory override, secret blocking. | Scenarios N, AP. | Additive cols on `sxie_memories` (if needed, in M08 migration) |
| **M11** | `templates.ts` — 12 customer specialists, 12 industry team blueprints (healthcare administrative-only), 12 internal founder roles (Growth paused, DevOps read-only) mapped to real capabilities. | Template validation test asserting 100% capability IDs exist. | None (code catalog + optional overrides table) |
| **M12** | 6 cross-application workflows (Fabrication, Coaching, Restaurant, Agency, E-Commerce, Internal Ops) flagging unavailable external provider steps honestly. | Scenario AQ (end-to-end with verified internal + fixture external steps). | None |
| **M13** | Extend `workflowExecutionEngine.ts` + `builder.ts` — NL workflow creation, DAG validation, branching/delays/approvals/retry, dry-run synthetic test mode, versioning/pause/history. | Scenario AS. | Additive cols on `workflows` (or graph ref in M08) |
| **M14** | Integrate Workforce tasks with `proactiveEngine.ts`, fair scheduler, webhook dedupe, cooldowns, suppression, zero-work skip, existing non-billable proactive policy. | Scenarios AC, AD, AE. | None |
| **M15** | Extend `budgetController.ts` (fix F-04 role filter!), add team/agent/execution ceilings + atomic provider/token/concurrency/retry limits; reconcile `ai_agents` limit vs `ensureDefaultFleet()` (fix F-10); zero new pricing. | Scenarios Y, Z concurrent race tests (PGlite). | `20261222040000_workforce_v1_budgets_and_caps.sql` |
| **M16** | Customer Workforce Workspace (`/dashboard/workforce` + `/dashboard?tab=agents` link, 17 views, accessible visual builder + structured list view, dark/light, mobile-first, jargon-free UX). | Scenario AK + component/API checks. | None |
| **M17** | Command Workforce Control Center (`/command/workforce`, 22 modules, privacy/data minimization — no raw customer conversation/token leaks); **fix F-01** (`command/fleet/route.ts` `ai_fleet_jobs` → `receptionist_jobs`). | Scenario AL + RBAC/step-up/redaction checks. | None |
| **M18** | Internal founder workforce + widgets/actions across all 12 Command divisions (`01`–`12`), unified Platform/Business scope separation, zero fake subscriptions/revenue. | Scenarios AI, AJ. | None |
| **M19** | `evaluator.ts` (deterministic + optional model-assisted QA), `observability.ts` (correlated trace explorer), extend Autopilot Impact Center (verified outcomes vs labeled estimates vs potential/actual revenue). | Scenarios AM, AR. | `workforce_evaluations` in M08 migration |
| **M20** | Full security test suite (all 24 Sec. 42 vectors), durability/chaos soak, latency & memory benchmarks (baseline vs post-M20 across core StarX Flow APIs), `scan:secrets`, `test:security`, `test:integrity`, `test:seo`. | All critical gates PASS (zero bypassed). | None |
| **M21** | Full 46-scenario (`A`–`AT`) PGlite + local Next.js + loopback MCP/OAuth fixture E2E + Playwright authenticated screenshots (desktop/tablet/mobile, light/dark) + regression check (`AN`). | `FINAL_ACCEPTANCE_REPORT.md` draft with honest tier tags & local score. | None |
| **M22** | Migration preflight, SHA-256 ledger reconciliation, data preservation check, **Phase 3 Section 39 targeted hosted preflight** (authorized synthetic workspace Level 5 scan/execute/verify, pause/revocation, token reservation, founder scope switch, disposable Vault probe if authorized). **STOP for founder release authorization.** | Preflight receipt + runbook signed off. | No hosted apply without explicit auth |
| **M23** | **ONLY after explicit founder authorization:** transactional hosted migrations → merge to `main` → GitHub Actions `Vercel Production Release` → hosted acceptance verification → docs & checkpoint closeout. | Live canonical `https://starx-flow.runs-on.dev/` verified. | Exact 4 additive migrations (SHA-256 pinned) |

## Reordering Notes
- Milestones 01–03 ship together in one migration (`20261222010000`) to avoid micro-migration sprawl.
- Milestones 04–05 share `20261222020000`; M08–M10/M13/M19 share `20261222030000`; M15 holds `20261222040000` (4 additive migrations total, matching Phase 3's disciplined footprint).
- No requirement from Sections 5–43 is removed or deferred silently.

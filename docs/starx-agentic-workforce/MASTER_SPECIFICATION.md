# StarX Agentic Workforce V1 — Master Specification (Phase 4)

**Status:** Milestone 00 — Planning Package (Awaiting Founder Approval)  
**Branch:** `feat/starx-agentic-workforce-v1` (branched from Phase 3 docs checkpoint `92e7fbd`)  
**Production Baseline (`origin/main`):** `1f794e79ba2269e3059c1c6f21bf756a14c005a5` (`dpl_CfdCk3kGxbjFgW6uAY41Cu1JA8Vp`)  
**Hosted Supabase Project:** `iotuxpcqewdzvqzncpad` (`70` ledger entries, `max_ver = 20261221040000`)  
**Local Migration Baseline:** `110` SQL migrations under `supabase/migrations/`  
**Additional Expenditure Authorized:** `₹0`  
**Target Acceptance Score (Post-Execution):** `>= 9.7/10` evidence-supported (never claimed `10/10`, never manufactured)

---

## 1. Mission

Transform StarX Flow's existing AI Fleet (`public.agents`, `src/lib/ai/agentFleetService.ts`), Autopilot & Unified Tool Gateway (`src/lib/autopilot/`), StarX Intelligence Engine (`src/lib/sxie/`), and StarX Command 2.0 (`src/lib/command/`) into a production-grade, multi-tenant, governed **digital workforce platform** — **StarX Agentic Workforce V1**.

Customers must be able to create, configure, version, employ, supervise, coordinate, and audit specialized AI employees and multi-agent teams operating across internal StarX Flow services and explicitly authorized external applications (native REST/OAuth adapters and governed remote HTTPS / Streamable-HTTP MCP servers). StarX Command 2.0 gains equivalent platform-level workforce control and internal founder AI employees without building a separate admin application.

## 2. Product Separation & Boundaries

| Layer | Responsibility | Phase 4 Boundary |
|---|---|---|
| **StarX Intelligence Engine (`src/lib/sxie/`)** | Reasoning, context assembly, hybrid retrieval, grounding, conflict detection, memory engine, model routing (`NVIDIA Lightning` + `Gemini Flash-Lite`). | **Reuse.** Do not duplicate retrieval/model gateway. |
| **StarX Autopilot (`src/lib/autopilot/`)** | Objectives, proactive monitoring/event detection, planning DAGs, business supervision, recovery, impact accounting. | **Extend** to dispatch multi-agent Workforce tasks & consume Workforce outcomes. |
| **StarX Agentic Workforce (`src/lib/workforce/` — new cohesive module)** | Agent definitions/versioning/lifecycle, teams/departments, supervisor & bounded delegation, typed inter-agent messages, scoped memory, external connection manager, MCP client, native app adapters, durable task graph execution, QA evaluation. | **Build in Phase 4** as one cohesive modular subsystem reusing existing `public.agents`, `receptionist_jobs`, `autopilot_*`, `sxie_*`, `connected_accounts`, `oauth_states`. |
| **Unified Tool Gateway (`src/lib/autopilot/gateway.ts`)** | Single server-authoritative execution entrypoint: intent → capability → actor/scope → policy → risk → approval → budget → execute → verify → settle → audit. | **Extend in place.** Never create a parallel execution gateway. |
| **StarX Command 2.0 (`src/lib/command/`, `/command/**`)** | Platform governance, vault, CMS, commercial, customers, growth, infra, integrations, config, security, executive intelligence. | **Extend** with Workforce Command Center + integrate all 12 divisions + internal founder workforce templates. |
| **StarX Connect (Phase 5 — OUT OF SCOPE)** | Public inbound MCP server, external AI assistant access, plugin packaging, marketplace submission. | **Preserve compatible contracts only.** Keep `src/app/api/mcp/route.ts` disabled (`SALES_MCP_ENABLED !== 'true'`). |

## 3. Non-Negotiable Constraints

1. **Additional expenditure: `₹0`.** No paid infra, VPS, subscriptions, paid external agent framework, or unapproved paid models.
2. **Existing baseline preserved:** All 70 hosted migrations, customer records (`active_orgs=44`, `profiles=36`, `subs=38`, `leads=35`, `orders=4`, `appointments=6`), commercial contracts, Phase 3 `1 credit/turn` interactive billing + non-billable proactive policy, and active `main` release pipeline (`check.yml` + `vercel-deploy.yml`).
3. **Hard security bans:** No arbitrary AI-generated shell/SQL execution, no local stdio MCP servers on Vercel, no filesystem/process/terminal exposure, no plaintext secrets in DB/logs/model context, no weakening RLS or `prevent_platform_audit_mutation()`, no blanket `supabase db push`.
4. **Operational honesty:** No fabricated integrations or simulated success presented as real. Distinguish real hosted, real local, controlled provider fixture, mock-only, and externally blocked statuses everywhere.
5. **External comms safety:** No unauthorized customer messages; **Star outbound-sales pause remains active**; **Meta App Review pending restrictions remain enforced**; **Metricool remains `not_integrated`**.
6. **Repository hygiene:** Preserve `docs/audit/` (immutable `58cc08a` baseline) and all owner dirty/untracked files. Do not start Phase 5, 6, or 7.
7. **Authorization gates:** Planning approval gates Milestone 01–21 implementation. Separate explicit founder authorization gates **any** hosted migration, `main` merge, production deployment, or new commercial charge.

## 4. Functional Scope Summary (Sections 6–38)

- **30 Logical Workforce Subsystems** (cohesive modular code under `src/lib/workforce/` + extended `src/lib/autopilot/` + `src/lib/command/` — NOT 30 microservices).
- **Agent Builder (Sec. 7) & Lifecycle (Sec. 8):** Visual + natural-language builder translating prompts into validated, previewable, never-auto-activated drafts; 11 lifecycle states (`draft`, `validation`, `testing`, `approval`, `activation`, `running`, `paused`, `suspended`, `degraded`, `archived`, `version_replacement`), duplication, diff, version history, rollback, permission/budget change reauthorization, immutable in-flight snapshot respecting live revocation/pause.
- **12 Customer Specialist Templates (Sec. 9):** Mapped onto canonical `INTERNAL_AI_ROLE_TEMPLATES` (`ai_receptionist`/Customer Support, Sales, Marketing, Scheduling, Finance Assistant, Operations, Commerce/Order, Business Analyst, Knowledge, Relationship, Quality & Compliance, Custom Agent). Healthcare templates strictly administrative.
- **12 Industry Team Templates (Sec. 10):** Extending `INDUSTRY_INTELLIGENCE_TEMPLATES` with team compositions, knowledge requirements, recommended integrations, safe permission defaults.
- **Multi-Agent Teams (Sec. 11), Supervisor (Sec. 12) & Protocol (Sec. 13):** Supervisor + specialists, sequential/parallel/dependency/branching DAGs, typed structured messages (12 types), correlation/parent execution IDs, max delegation depth/task count/time/budget, cycle prevention, privilege intersection (never privilege escalation).
- **External Integrations (Sec. 14), Remote MCP Client (Sec. 15) & OAuth (Sec. 17):** Native REST/OAuth adapters + remote HTTPS / Streamable-HTTP MCP client (`@modelcontextprotocol/sdk@1.32.3`, Zod v4 compatible) reusing `connected_accounts` & extending `oauth_states` with PKCE. Honest capability matrix for Google Workspace, Microsoft 365, Slack, Notion, Trello, Shopify, HubSpot, QuickBooks, GitHub, custom REST, and remote MCP.
- **External Tool Security (Sec. 16) & Unified Tool Gateway Integration (Sec. 18):** Prompt-injection defense, schema validation, SSRF/DNS-rebinding/private-IP/redirect blocking, secret isolation, tool-hash/schema drift detection & reapproval, write authorization, data minimization, Class D hard blocks, pre-execution Step 14b revalidation.
- **5 Autonomy Levels (Sec. 19):** Safe Level 2 default; explicit Level 5 opt-in; policy ceiling never widened by child or autonomy setting.
- **Durable Execution (Sec. 20):** Persistent task graphs, checkpoints, leases, heartbeats, retries, timeouts, cancel/pause/resume, restart/deploy recovery, DLQ, idempotency, unknown-outcome quarantine. No indefinitely running Vercel functions.
- **Memory & Context (Sec. 21):** Reusing `GovernedMemoryEngine` (`sxie_memories`) with agent/team/objective scopes, provenance, retention, inspect/correct/delete, tenant isolation, secret blocking, no self-modification of code/policies/weights.
- **Proactive Workforce (Sec. 22), Cross-App Workflows (Sec. 23) & NL Workflow Builder (Sec. 24):** Integrating with Autopilot objectives/events/fair scheduler, 6 representative workflows (Fabrication, Coaching, Restaurant, Agency, E-Commerce, Internal Ops), extended workflow builder with DAG validation, dry-run test mode, versioning.
- **QA & Verification (Sec. 25), Observability (Sec. 35) & Impact Center (Sec. 36):** Deterministic verification for facts/math/state/permissions, independent cross-check, correlated traces across entire execution chain, extended Impact Center distinguishing verified outcomes vs labeled time-savings estimates vs potential vs actual revenue.
- **Customer Workforce Workspace (Sec. 26–28):** Unified 17-view IA reconciled cleanly with existing `/dashboard?tab=agents` and `/dashboard/autopilot` (zero duplicate pages!), accessible visual builder + list view, dark/light themes, mobile-first, jargon hidden in advanced views.
- **StarX Command 2.0 Workforce Control Center (Sec. 29–32):** 22 control modules integrated into Command (`/command/workforce`, plus existing `/command/autopilot` cross-link), 12 internal founder AI employee templates (Growth respects outbound pause; DevOps strictly read-only), integration across all 12 Command divisions, unified founder Platform/Business identity with strict scope separation and zero fake subscriptions/revenue.
- **Commercial & Resource Controls (Sec. 33–34):** Zero new pricing/charges pending approval; atomic org/workspace/team/agent/objective/execution/tool/provider/token/concurrency/retry limits; multi-agent cannot bypass existing credit/plan limits.
- **Phase 3 Dependency Preflight (Sec. 39):** Targeted live hosted verification closure (Level 5 synthetic workspace scan/execute/verify, pause/revocation, token reservation, founder scope switch, disposable Vault probe if authorized).

## 5. Flagship Success Criteria

1. Natural-language prompt → structured team + digital employees + validated DAG + explicit permissions + human approvals + real execution + independent verification + transparent accounting + honest business impact.
2. Equivalent founder workflow inside StarX Command 2.0 for internal StarX operations with strict Platform vs Business isolation.
3. Zero critical security/tenant/commercial regressions across `46` mandatory scenarios (`A`–`AT`), honestly classified by verification tier.
4. All local release gates (`npm ci`, `scan:secrets`, `lint`, `test:seo`, `test:integrity`, `test:security`, migration replay, `build`, Workforce E2E + Playwright authenticated desktop/tablet/mobile light/dark screenshots) pass after final code edit.

## 6. Milestone 00 Stop Gate

Implementation (Milestones 01–21) MUST NOT start until the founder reviews this planning package and explicitly resolves the decisions documented in `ARCHITECTURE_DECISIONS.md` and `COMMERCIAL_RESOURCE_POLICY.md`.

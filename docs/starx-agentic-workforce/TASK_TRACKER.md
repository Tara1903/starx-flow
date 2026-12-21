# StarX Agentic Workforce V1 — Task Tracker

**Branch:** `feat/starx-agentic-workforce-v1`  
**Phase Status:** **Milestones 01–21 Complete (Local RC Verified `9.4/10`) — STOPPED at M22/M23 Hosted Authorization Gate.**

| Milestone | Title | Status | Checkpoint | Notes |
|---|---|---|---|---|
| **M00** | Planning, Repository Audit & Baseline Verification | **DONE** | `cf1f673` | 16 docs, hosted ledger `70`, `F-01`–`F-12`, D-01..D-06 approved. |
| **M01** | Canonical Agent Contracts & Registry (`20261222010000`) | **DONE (LOCAL)** | Local RC commit | Extends `public.agents`, `workforce_agent_versions`, `convert_to` UTF-8 fix. |
| **M02** | Agent Builder & 12-State Lifecycle | **DONE (LOCAL)** | Local RC commit | `builder.ts` preview-first, `registry.ts` validate fix (`maxExecutionSteps`). |
| **M03** | Agent Permissions & Connection Authorization | **DONE (LOCAL)** | Local RC commit | Fixes F-05 (`policyEngine`) & F-06 (no external/MCP wildcard). |
| **M04** | External Connections, PKCE & Credential Broker (`20261222020000`) | **DONE (LOCAL)** | Local RC commit | Fixes F-02 (`enc:v2:`), F-03, F-07, F-08 (`oauthState` + `/oauth/start`), F-09 + `egressGuard.ts`. |
| **M05** | Outbound MCP Client & Tool Discovery | **DONE (LOCAL)** | Local RC commit | `@modelcontextprotocol/sdk@1.32.3` Streamable HTTP only; `0` vulns; drift SHA-256. |
| **M06** | Unified Tool Gateway External Integration | **DONE (LOCAL)** | Local RC commit | Dynamic `mcp.*`/`ext.*` + Step 14b live pause/intersection. |
| **M07** | Native Integration Adapters & Reuse | **DONE (LOCAL)** | Local RC commit | Tier 1 live/extensible + Tier 2 honest contracts (`503 requires_provider_app_setup`). |
| **M08** | Durable Agent Runtime (`20261222030000`) | **DONE (LOCAL)** | Local RC commit | Kahn DAG cycle guard, cross-tenant `agentId` guard, quarantine & reclaim. |
| **M09** | Supervisor, Delegation & Multi-Agent Coordination | **DONE (LOCAL)** | Local RC commit | Teams, 12 typed messages, non-escalation, cycle guard (`WF-DAG`). |
| **M10** | Agent Memory & Context | **DONE (LOCAL)** | Local RC commit | `sxie_memories` bridge; expanded `SECRET_TEXT_RE` (`sk_live_`/`ghp_`/`xoxb-`/`AKIA`/JWT). |
| **M11** | Specialist Employees & Industry Templates | **DONE (LOCAL)** | Local RC commit | 12 customer + 12 industry + 12 founder templates verified vs real caps. |
| **M12** | Cross-Application Workflows | **DONE (LOCAL)** | Local RC commit | 6 workflow templates verified. |
| **M13** | Natural-Language Workflow Builder | **DONE (LOCAL)** | Local RC commit | `/api/workforce/workflows/generate`, `autoActivated: false`. |
| **M14** | Proactive Workforce & Scheduling | **DONE (LOCAL)** | Local RC commit | Fair round-robin & `9/9` atomic investigation caps preserved. |
| **M15** | Commercial Accounting & Resource Controls (`20261222040000`) | **DONE (LOCAL)** | Local RC commit | F-04 `agent_role_key` fix, F-10 D-05 atomic cap (`1/1` race), budget `3/3` + 4th blocked. |
| **M16** | Customer Workforce Workspace (17 Views) | **DONE (LOCAL)** | Local RC commit | `/dashboard/workforce` + `AgentsSection` link; `4/4` Playwright PNGs clean. |
| **M17** | Command Workforce Control Center | **DONE (LOCAL)** | Local RC commit | `/command/workforce` + F-01 `receptionist_jobs` + auth-before-parse fix; `4/4` PNGs clean. |
| **M18** | Internal Founder Workforce & 12-Division Integration | **DONE (LOCAL)** | Local RC commit | 12 divisions, Growth paused, DevOps read-only, F-11 honest `unknown_external_store`. |
| **M19** | Quality Evaluation, Observability & Impact Center | **DONE (LOCAL)** | Local RC commit | Anti-self-certification evaluator, correlated snapshot, honest impact reporting. |
| **M20** | Security, Durability & Performance Hardening | **DONE (LOCAL)** | Local RC commit | `13/13` unit, `7/7` DB+MCP, `40/40` security, `2,208` secret scan, latencies `19/90/112ms`. |
| **M21** | Integrated Functional & Authenticated UI Acceptance | **DONE (LOCAL)** | Local RC commit | `10/10` real Next.js E2E + `8/8` authenticated PNGs (`overflow=0, gated=0, pageErrors=0`). |
| **M22** | Migration Preflight & Sec. 39 Hosted Preflight | **STOP GATE (`PENDING_AUTH`)** | — | Hashes + 12-step hosted synthetic Level 5 procedure ready in `RELEASE_RUNBOOK.md`. |
| **M23** | Controlled Production Release & Hosted Acceptance | **`PENDING_AUTH`** | — | Requires separate explicit founder authorization (`70 → 74`, merge, GHA deploy). |

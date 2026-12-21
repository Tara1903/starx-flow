# StarX Agentic Workforce V1 — System Architecture

**Status:** Milestone 00 Draft — Awaiting Founder Approval  
**Style:** Cohesive modular monolith inside existing Next.js 16 + Supabase PostgreSQL + Vercel serverless architecture (NO 30 microservices, NO new VPS, `₹0` extra spend).

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph UI["Surfaces (Preserved Design System, Dark/Light, Mobile-First)"]
        CW["Customer Workforce Workspace (/dashboard/workforce + Agents tab)"]
        CMD["StarX Command 2.0 Workforce Control Center (/command/workforce + 12 divisions)"]
        APUI["Existing Autopilot Assistant & Impact Center"]
    end

    subgraph WF["src/lib/workforce/ (Cohesive Phase 4 Module)"]
        REG["Registry, Versioning & Lifecycle Manager"]
        BLD["NL Agent & Workflow Builder (Preview-First)"]
        TEAM["Teams, Departments & Supervisor / Delegation Engine"]
        PROTO["Typed Inter-Agent Protocol & Cycle/Depth Guards"]
        CONN["External Connection Manager & OAuth 2.1 + PKCE"]
        CRED["Credential Broker (enc:v2:, Isolated Key Separation)"]
        MCP["Outbound MCP Client (Remote HTTPS / Streamable HTTP)"]
        ADAPT["Native API Adapters (Google/MS Reuse + Catalog)"]
        RUN["Durable Task Graph Runtime (Resumable Units)"]
        MEM["Scoped Memory Bridge (sxie_memories)"]
        EVAL["Deterministic + Model-Assisted QA Evaluator"]
        TPL["12 Customer Roles, 12 Industry Teams, 12 Founder Roles"]
    end

    subgraph CORE["Existing Canonical StarX Core (Extended, NOT Duplicated)"]
        GW["Unified Tool Gateway (src/lib/autopilot/gateway.ts)"]
        POL["Hierarchical Policy Engine (9 Levels + Connection Scope)"]
        APP["Bound Approval Engine (autopilot_approvals)"]
        BUD["Atomic Budget & Provider Cap Controller"]
        SXIE["StarX Intelligence Engine (NVIDIA Lightning -> Gemini Fallback)"]
        JOBS["Durable Queues (receptionist_jobs + workspace_event_outbox)"]
        IMP["Impact Engine & Correlated Telemetry"]
        AUD["Immutable Audit (platform_audit_logs)"]
    end

    subgraph EXT["External World (Zero-Trust Boundary)"]
        EXT_API["Authorized REST/OAuth APIs (SSRF/DNS/Redirect Guarded)"]
        EXT_MCP["Authorized Remote HTTPS MCP Servers"]
    end

    CW --> REG & BLD & TEAM & CONN & RUN & EVAL
    CMD --> REG & TEAM & CONN & MCP & RUN & EVAL
    APUI --> TEAM & RUN

    BLD --> SXIE
    BLD --> REG
    TEAM --> PROTO --> RUN
    RUN --> JOBS
    RUN --> MEM --> SXIE
    RUN --> EVAL
    RUN --> GW

    MCP --> CRED
    ADAPT --> CRED
    CONN --> CRED
    MCP --> EXT_MCP
    ADAPT --> EXT_API

    GW --> POL & APP & BUD & IMP & AUD
    GW --> ADAPT & MCP
```

## 2. Canonical Execution Flow (Every Agent Action)

```
Intent / Trigger (User, Objective, Schedule, Webhook, Proactive Event)
  → Agent Snapshot Resolution (immutable approved version + active status check)
  → Effective Permission Intersection (Actor ∩ Org ∩ Workspace ∩ Dept/Team ∩ Agent ∩ Connection Scopes ∩ Objective ∩ Action)
  → Capability Resolution (internal | native_external | mcp_remote; schema hash & pin check)
  → Strict Zod Input Validation + Untrusted Data Boundary Tagging
  → 9-Level Policy Evaluation + Autonomy Ceiling (default L2; L5 opt-in; Class D hard block)
  → Approval Evaluation (mandatory gates never overridden by autonomy level)
  → Atomic Budget Reservation (global, org, workspace, team, agent, objective, execution, provider req/token)
  → Idempotent Durable Execution Intent (autopilot_executions + lease token)
  → Step 14b Pre-Execution Revalidation (live pause, revocation, policy drift, connection status, tool hash)
  → Execute via Internal Service / Credential-Brokered Native Adapter / Governed Remote MCP Client
  → Independent Deterministic Verification (state readback, math, schema, business constraints)
  → Exact-Once Commercial Settlement & Usage Attribution (9 categories + team/agent/exec dims)
  → Immutable Audit Record (redacted, correlationId linked across parent/child delegation chain)
```

## 3. Module Map (`src/lib/workforce/` — Cohesive Modular Boundaries)

| Module Path | Logical Subsystems Covered (Sec. 6) | Key Existing Asset Reused |
|---|---|---|
| `src/lib/workforce/types.ts` | Shared contracts for agents, versions, teams, tasks, DAGs, messages, connections, MCP tools, evaluations. | `src/lib/autopilot/types.ts`, `src/lib/ai/types.ts` |
| `src/lib/workforce/registry.ts` | 1–3, 5: Agent registry, versioning, immutable snapshots, 11-state lifecycle, duplication, diff, rollback. | `public.agents`, `AgentFleetService`, `protect_fleet_config()` |
| `src/lib/workforce/builder.ts` | Natural-language & visual Agent Builder + NL Workflow Builder (preview-first, never auto-activate). | `modelGateway.ts`, `evaluateProhibitedSexualContent()`, `workflowExecutionEngine.ts` |
| `src/lib/workforce/teams.ts` | 6: Departments, teams, memberships, supervisor bindings, pause/revoke scopes. | `organizations`, `organization_members` |
| `src/lib/workforce/supervisor.ts` | 7–10: Objective decomposition, specialist selection, DAG validation (acyclic!), typed 12-message protocol, depth/loop/task caps, privilege intersection. | `planningEngine.ts`, `executionStateMachine.ts` |
| `src/lib/workforce/runtime.ts` | 4, 22, 23: Bounded resumable task-graph execution units (serverless-safe!), leases, heartbeats, pause/resume/cancel, restart/deploy recovery, DLQ, unknown-outcome quarantine, trigger integration. | `receptionist_jobs`, `autopilot_executions`, `proactiveEngine.ts`, hybrid PQC cron |
| `src/lib/workforce/memory.ts` | 11–12: Shared team context + agent/objective/task scoped memory, provenance, retention, inspect/correct/delete, untrusted screening, stale-memory precedence. | `GovernedMemoryEngine` (`sxie_memories`), `contextAndMemory.ts` |
| `src/lib/workforce/connections.ts` | 14, 19: External connection manager, OAuth 2.1 + PKCE, lifecycle/expiry/revocation/health, per-agent grants & scope limits. | `connected_accounts`, `oauth_states` / `OAuthStateManager`, `healthService.ts` |
| `src/lib/workforce/credentialBroker.ts` | 19: Server-only decrypted token delivery to adapters/MCP (NEVER to model/UI/logs), `enc:v2:` key separation (`ENCRYPTION_KEY` vs `VAULT_ENCRYPTION_KEY`), token refresh lock. | `encryption.ts`, `vault.ts` (strictly separated!) |
| `src/lib/workforce/egressGuard.ts` | 16 (security): DNS resolution pinning, SSRF / RFC1918 / link-local / metadata-IP / IPv6-mapped blocking, HTTPS-only, redirect revalidation, size & timeout caps. | New pure Node `node:dns`/`node:net` guard |
| `src/lib/workforce/mcp/client.ts` | 13, 15: Official `@modelcontextprotocol/sdk@1.32.3` Streamable HTTP remote client, capability negotiation, tool/resource/prompt discovery, schema/description hashing, drift quarantine, timeouts, rate limits. | Registered dynamically into `capabilityRegistry.ts` |
| `src/lib/workforce/adapters/` | 16: Native REST/OAuth adapters reusing `googleCalendarAdapter.ts` & `outlookCalendarAdapter.ts`, plus catalog-driven adapters (`google_workspace`, `microsoft_365`, `slack`, `notion`, `trello`, `shopify`, `hubspot`, `quickbooks`, `github`, `custom_rest`). | `src/lib/integrations/` |
| `src/lib/workforce/evaluator.ts` | 25–26: Deterministic verification + optional model-assisted QA scoring, anti-self-certification, grounding & business-constraint checks. | `capability.verify`, `conflictDetector.ts` |
| `src/lib/workforce/templates.ts` | 12 customer specialists, 12 industry team blueprints, 12 internal founder AI employee templates, 6 cross-app workflow templates. | `rolesAndIndustries.ts`, `industryTemplates.ts` |
| `src/lib/workforce/observability.ts` | 29: Correlated trace assembler across request → objective → supervisor → agent → task → model → tool → approval → external → verify → settlement → audit. | `tracer.ts`, `autopilot_execution_events`, `platform_audit_logs` |

## 4. Serverless-Safe Durable Execution Model (Vercel Friendly)

Vercel serverless functions have finite execution timeouts. Workforce MUST NEVER hold an open HTTP request or infinite `while` loop for multi-step or multi-agent graphs:

1. **Enqueue:** Creating a run persists a `workforce_task_runs` DAG (nodes + edges + immutable agent version snapshot refs) and inserts ready leaf tasks into the durable worker queue (`receptionist_jobs` / `autopilot_executions` tick pattern).
2. **Bounded Step Worker:** Existing hybrid-PQC cron (`Process Scheduled Jobs`) + explicit bounded user-triggered step endpoint execute **at most N ready task steps per invocation** (budgeted wall-clock deadline, e.g., `<= 25s` per batch, hard per-step timeout `<= 10s–15s`).
3. **Checkpoint & Lease Fencing:** Each node holds a DB `lease_owner` + `lease_token` + `lease_expires_at`. Every state write matches `lease_token`. Expired leases on *unstarted* reads/drafts may be reclaimed safely; expired leases on *potentially-executed external mutations* transition to `unknown_external_outcome` quarantine — **NEVER blindly retried**.
4. **Wake-Up & Dependency Unblock:** Completing node `A` verifies output deterministically, records checkpoint, and atomically marks dependent nodes `B, C` as `ready` if all `depends_on` edges succeeded (supports sequential, parallel fan-out, conditional branch evaluation, and join).
5. **Cancellation & Revocation Propagation:** Every worker claim and Step 14b pre-execution gate re-checks global pause, org pause, team pause, agent pause, objective pause, connection revocation, and approval validity.
6. **StarX Connect Preservation (Phase 5):** All capability descriptors carry `{ id, version, inputSchema, outputSchema, riskClass, scope, externalDependency }` in a transport-agnostic JSON-Schema-exportable shape so Phase 5 can expose authorized capabilities over inbound MCP later without refactoring Workforce.

# StarX Agentic Workforce V1 — Architecture Decision Records (ADRs)

**Status:** Milestone 00 — Pending Founder Approval where marked `PROPOSED`.

---

## ADR-WF-001: Extend Canonical `public.agents` & `autopilot_*` Instead of Parallel Workforce Tables
- **Status:** `PROPOSED`
- **Context:** Audit found `public.agents`, `fleet_emergency_stops`, `receptionist_jobs` (`agent_execution`), and 23 `autopilot_*` tables already live in production (`ledger_count=70`).
- **Decision:** Keep `public.agents` as the single canonical agent identity (add nullable lifecycle/version/team/department columns additively), store immutable revisions in `workforce_agent_versions`, keep `autopilot_executions` / `autopilot_approvals` / `autopilot_budget_*` / `autopilot_impact_events` as the canonical execution, approval, budget, and impact records, and add only genuinely missing entities (`workforce_agent_versions`, `workforce_teams`, `workforce_team_members`, `workforce_external_connections`, `workforce_connection_grants`, `workforce_mcp_servers`, `workforce_discovered_tools`, `workforce_task_graphs`, `workforce_task_nodes`, `workforce_agent_messages`, `workforce_evaluations`).
- **Consequences:** Zero split-brain agent IDs, zero migration breakages for mobile/legacy Fleet, clean rollback safety.

## ADR-WF-002: Outbound MCP Client Transport & SDK Choice
- **Status:** `PROPOSED` (**Requires Founder Approval — D-01**)
- **Context:** `src/app/api/mcp/route.ts` is an inbound Sales MCP *server* (disabled, `503`). Vercel serverless cannot safely run arbitrary local `stdio` child processes. Verified via `npm view`: `@modelcontextprotocol/sdk@1.32.3` supports `zod: "^3.25 || ^4.0"` and `node >= 18` at `₹0` cost.
- **Decision:** Install `@modelcontextprotocol/sdk@1.32.3` strictly for **outbound remote HTTPS + Streamable HTTP** client connections (with legacy SSE fallback only if required and HTTPS-guarded). **Prohibit local `stdio` transport**, arbitrary binaries, shell, filesystem, or terminal access unconditionally. Wrap every outbound HTTP call through `egressGuard.ts` (SSRF, DNS rebinding, redirect revalidation, response byte limits, timeouts).
- **Alternatives Rejected:** Building a custom incomplete MCP protocol parser (drift risk); allowing `stdio` subprocesses (security/serverless violation); paid hosted MCP proxy (`₹0` violation).

## ADR-WF-003: Strict Separation of Platform Vault vs Customer Connection Credentials
- **Status:** `PROPOSED` (**Requires Founder Approval — D-02**)
- **Context:** Audit finding F-02 (`src/lib/security/encryption.ts`) showed `enc:v1:` falls back to `SUPABASE_SERVICE_ROLE_KEY`/`JWT_SECRET` and parses plaintext. Meanwhile `src/lib/command/vault.ts` uses `enc:v2:` with `VAULT_ENCRYPTION_KEY` for platform Tier 1 credentials.
- **Decision:** Maintain strict cryptographic separation:
  - **Platform-owned credentials** (NVIDIA, Gemini, Resend, Creem test): continue using `VAULT_ENCRYPTION_KEY` (`platform_provider_credentials`).
  - **Customer-owned external credentials** (OAuth tokens, API keys, MCP bearer tokens): encrypt via dedicated `credentialBroker.ts` using `ENCRYPTION_KEY` (with HKDF domain-separation label `starx-customer-conn-v2`) producing `enc:v2:<iv>:<tag>:<ct>`. **Never** fall back to `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, or plaintext for new/updated external connections. Dual-read legacy `enc:v1:` rows safely; update `healthService.ts` `canDecryptSecret()` to recognize `enc:v1:` and `enc:v2:`.
- **Note:** Zero rotation of existing production `ENCRYPTION_KEY` or `VAULT_ENCRYPTION_KEY` required!

## ADR-WF-004: Multi-Instance External Connections Alongside `connected_accounts`
- **Status:** `PROPOSED`
- **Context:** Audit finding F-07: `connected_accounts` enforces `UNIQUE (organization_id, provider)` and `VARCHAR(32)`. Organizations may connect multiple MCP servers, REST APIs, or Slack/GitHub workspaces.
- **Decision:** Keep `connected_accounts` authoritative for existing single-slot providers (`google_calendar`, `microsoft_calendar`, `whatsapp`, `instagram`, `messenger`, `resend_email`). Add `workforce_external_connections` supporting multiple named instances per org, with nullable `linked_connected_account_id UUID REFERENCES public.connected_accounts(id) ON DELETE SET NULL` so existing Calendar/Meta/Email connections appear seamlessly inside Workforce with zero duplication or re-authentication.

## ADR-WF-005: OAuth 2.1 + PKCE Additive Upgrade on Existing `oauth_states`
- **Status:** `PROPOSED`
- **Context:** Audit finding F-08: `OAuthStateManager` already enforces HMAC-SHA256, 256-bit nonce, HttpOnly session cookie binding, 10-min TTL, and atomic DB consumption (`consume_oauth_state`), lacking PKCE.
- **Decision:** Add nullable `code_challenge`, `code_challenge_method`, `encrypted_code_verifier`, `requested_scopes TEXT[]`, and `connection_instance_id` columns additively to `oauth_states` and extend `OAuthStateManager` with S256 PKCE for all new OAuth providers. Existing Google/Microsoft callbacks remain 100% backward compatible.

## ADR-WF-006: Fail-Closed External Tool Drift & Poisoning Governance
- **Status:** `PROPOSED`
- **Context:** External MCP servers can silently alter tool descriptions (prompt-injection poisoning) or JSON schemas (parameter hijacking / mutation escalation) after initial approval.
- **Decision:** Every discovered external tool is persisted in `workforce_discovered_tools` with:
  - `schema_sha256` (canonical JSON hash of `inputSchema` + `outputSchema`)
  - `description_sha256`
  - `approval_state` (`quarantined_pending_review` | `approved_read` | `approved_write` | `drift_suspended` | `revoked`)
  - **Default for newly discovered tools:** `quarantined_pending_review` (cannot execute mutations; read-only discovery only).
  - **On refresh/call:** if server identity, `schema_sha256`, or `description_sha256` diverges from approved pin → automatically transition to `drift_suspended`, block execution in Step 14b, emit security event + operator notification, require explicit human reapproval.

## ADR-WF-007: Privilege-Intersection & Zero-Wildcard Workforce Authorization
- **Status:** `PROPOSED`
- **Context:** Audit findings F-05 and F-06: `policyEngine.ts` didn't filter `department`/`agent` scopes yet; legacy `agentFleetService.ts` maps wildcard `'*'` and auto-grants `lookupCustomer`/`escalateToHuman`.
- **Decision:** Compute effective permissions strictly as the mathematical set intersection:
  `P_eff = P_actor ∩ P_org ∩ P_workspace ∩ P_department ∩ P_team ∩ P_agent_version ∩ P_connection_grant ∩ P_oauth_scopes ∩ P_objective ∩ P_capability_class`.
  Delegation from Supervisor `S` to Specialist `A` further intersects `P_task ⊆ P_eff(S) ∩ P_eff(A)`. No wildcard expansion allowed on Workforce agents; legacy Phase 1 Fleet rows keep backward-compatible mapping strictly for existing receptionist/chat paths.

## ADR-WF-008: Cohesive Reconciled Customer & Command UI Architecture
- **Status:** `PROPOSED` (**Requires Founder Approval — D-04**)
- **Context:** `/dashboard?tab=agents` (`AgentsSection.tsx`) and `/dashboard/autopilot` exist today; `/command` has 12 divisions + `/command/autopilot`.
- **Decision:**
  - Customer side: Create `/dashboard/workforce` as the unified 17-view Workforce Hub (reusing `AgentsSection`, `FleetExecutions`, `WorkflowEditor`, Autopilot Approvals/Objectives/Impact components cleanly via deep-linked tabs/sub-views) and add a direct `"Workforce"` link from `/dashboard?tab=agents` and DashboardLayout nav — zero duplicate state stores.
  - Command side: Add `/command/workforce` as the unified 22-module Control Center (linked alongside the 12 divisions in `CommandShell.tsx` and cross-integrated into every division 01–12 via reusable Workforce widgets/actions). Do **not** build a separate admin app.
  - Fix `src/app/api/command/fleet/route.ts` (`ai_fleet_jobs` → `receptionist_jobs`).

## ADR-WF-009: Natural-Language Builder Preview-First & Deterministic Workflow Graph
- **Status:** `PROPOSED`
- **Context:** Unreviewed LLM-generated agent permissions or looping workflows risk privilege escalation and token burn.
- **Decision:** NL Agent Builder and NL Workflow Builder output **structured Zod-validated JSON drafts** referencing ONLY registered capabilities and existing org connections. Output is rendered in preview/diff mode with explicit warning badges for Class B/C permissions, estimated cost, and missing integrations — **always saved as `draft`, never auto-activated**. Workflows compile into acyclic DAGs checked by deterministic cycle/depth/reachability validators (`validatePlanDag`).

## ADR-WF-010: Commercial & Seed Limit Reconciliation (Default Fleet vs `ai_agents` Plan Limit)
- **Status:** `PROPOSED` (**Requires Founder Approval — D-05**)
- **Context:** Audit finding F-10: `ensureDefaultFleet()` inserts `4` agents while `trial` allows `ai_agents: 1` and `single_platform` allows `3`.
- **Decision Proposal (awaiting founder confirmation):** Keep existing plan limits unchanged (`1 / 3 / 5 / 15 / 30` custom/active autonomous Workforce agents) and count **active custom/promoted agents** against the cap while grandfathering existing seeded legacy rows without breaking current customers, OR adjust core-template vs custom counts transparently. Zero new fees, seat charges, or add-on SKUs until founder approves.

## ADR-WF-011: Honest Tiered Integration Rollout (No Simulated Live Claims)
- **Status:** `PROPOSED` (**Requires Founder Approval — D-03**)
- **Context:** Only Google Calendar, Microsoft Outlook Calendar, Resend Email, NVIDIA, Gemini, and Creem have configured credentials today. Slack, Notion, Trello, Shopify, HubSpot, QuickBooks, GitHub, and extended Google Workspace/M365 scopes require new external developer apps/OAuth app reviews.
- **Decision:** Ship **real working production adapters** for: (a) existing StarX internal services + Resend Email + Google Calendar + Microsoft Outlook Calendar, (b) Custom REST HTTPS adapter (API key / Bearer / OAuth2 configurable per tenant), (c) Remote HTTPS Streamable-HTTP MCP client (tested live against a controlled local/loopback MCP test server fixture!). Ship **schema-complete, contract-tested OAuth adapter implementations** for Slack, Notion, Trello, Shopify, HubSpot, QuickBooks, GitHub, and extended Google/M365 Workspace scopes marked honestly as `requires_provider_app_setup` / `pending_oauth_verification` in `INTEGRATION_CAPABILITY_MATRIX.md` and UI until founder supplies client IDs/secrets and completes provider reviews.

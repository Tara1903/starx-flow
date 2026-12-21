# StarX Agentic Workforce V1 — Repository Audit (Milestone 00)

**Audit Date:** 2026-12-21  
**Workspace:** `C:\Web Apps\starx-flow`  
**Branch:** `feat/starx-agentic-workforce-v1` (HEAD `92e7fbd`, `origin/main` at `1f794e79ba2269e3059c1c6f21bf756a14c005a5`)  
**Local Migrations:** `110` SQL files in `supabase/migrations/`  
**Hosted Ledger Verified Read-Only:** `ledger_count = 70`, `max_ver = 20261221040000` (`iotuxpcqewdzvqzncpad`)

---

## 1. Verified Runtime Dependencies (`package.json`)

| Dependency | Installed Version | Relevance to Phase 4 |
|---|---|---|
| `next` | `16.4.6` | App Router, Route Handlers, serverless execution limits apply (no long-lived loops). |
| `react` / `react-dom` | `19.0.1` | Customer Workforce + Command Workforce UIs. |
| `typescript` | `~5.8.2` | Strict typecheck gate (`tsc --noEmit`). |
| `zod` | `4.6.7` | Canonical input/output schema validation. |
| `@supabase/supabase-js` / `@supabase/ssr` | `^2.118.0` / `^0.12.7` | Multi-tenant DB, Auth, RLS, RPCs. |
| `zustand` | `^5.0.13` | Existing client stores (`useAgentStore`, `useCrmStore`, `useUIStore`). |
| `lucide-react` / `motion` | `^0.546.0` / `^12.23.24` | Shared design system icons & motion. |
| `@electric-sql/pglite` | `^0.5.14` | Full 110+ migration local Postgres compatibility replay harness. |
| `playwright` | `^1.65.0` | Authenticated desktop/tablet/mobile light/dark screenshot + E2E verification. |
| `@modelcontextprotocol/sdk` | **NOT installed** | Verified via `npm view`: **`1.32.3`** supports `zod: "^3.25 || ^4.0"` and `node >= 18` (`₹0`, MIT/Apache-2.0). Candidate dependency for Milestone 05. |

## 2. Reusable Existing Subsystems (DO NOT DUPLICATE)

### A. AI Agent Fleet (Legacy Phase 1 Foundation)
- **Files:** `src/lib/ai/agentFleetService.ts` (640 lines), `src/app/api/agents/route.ts`, `src/app/api/agents/[id]/route.ts`, `src/app/api/agents/[id]/execute/route.ts`, `src/app/api/agents/jobs/route.ts`, `src/screens/dashboard/AgentsSection.tsx` (1,765 lines), `src/screens/dashboard/FleetExecutions.tsx`.
- **Tables:** `public.agents` (extended by `20261201144500`, `20261203090000`), `public.fleet_emergency_stops`, `public.receptionist_jobs` (`job_type = 'agent_execution'`), `public.ai_intelligence_traces`.
- **Existing RPCs (`service_role`-only):** `configure_fleet_agent`, `enqueue_fleet_execution`, `control_fleet_execution`, `fleet_execution_guard`, `fleet_begin_execution`, `settle_fleet_execution`, `claim_receptionist_jobs`, `admit_lead_finder_search`.
- **Existing Safety:** `protect_fleet_config()` trigger prevents `authenticated`/`anon` from modifying `fleet_paused` or schedule fields directly; restrictive RLS (`fleet_agent_admin_*`) requires `owner`/`admin`; `cancel_inactive_fleet_agent()` cancels queued work on deactivate/delete; `evaluateProhibitedSexualContent()` screens agent prompts.
- **Reuse Verdict:** **Extend `public.agents`** with version/lifecycle/team pointers rather than creating a second agent identity table!

### B. StarX Autopilot & Unified Tool Gateway (Phase 3 — Live on `1f794e7`)
- **Files (`src/lib/autopilot/` — 17 modules):** `capabilityRegistry.ts` (`55` capabilities, `2,345` lines), `gateway.ts` (20-step canonical execution), `policyEngine.ts`, `approvalEngine.ts`, `budgetController.ts`, `planningEngine.ts`, `executionStateMachine.ts`, `proactiveEngine.ts`, `selfHealingEngine.ts`, `objectiveManager.ts`, `orchestrator.ts`, `contextAndMemory.ts`, `rolesAndIndustries.ts`, `impactEngine.ts`, `quotationsAndWaitlist.ts`, `types.ts`, `workspaceContext.ts`.
- **Tables (`23` tables across `20261221010000`–`20261221040000`):** `autopilot_policies`, `autopilot_conversations`, `autopilot_messages`, `autopilot_objectives`, `autopilot_objective_observations`, `autopilot_plans`, `autopilot_executions`, `autopilot_execution_events`, `autopilot_approvals`, `autopilot_budget_limits`, `autopilot_budget_reservations`, `autopilot_usage_attribution`, `autopilot_role_profiles`, `autopilot_detections`, `autopilot_detection_policies`, `autopilot_recovery_records`, `autopilot_notifications`, `autopilot_quotations`, `autopilot_waitlist_entries`, `autopilot_impact_events`, `autopilot_scheduler_state`, `autopilot_investigation_counters`, `autopilot_investigation_events`.
- **Atomic RPCs (`service_role`-only):** `admit_autopilot_investigation`, `release_autopilot_investigation`, `admit_autopilot_provider_inference`, `record_autopilot_provider_tokens`.
- **Seeded Templates (`rolesAndIndustries.ts`):** 12 specialized internal AI roles, 12 versioned industry templates, 15 customer objective templates, 11 platform objective templates.
- **Reuse Verdict:** **Extend `gateway.ts`, `capabilityRegistry.ts`, `policyEngine.ts`, `budgetController.ts`, `impactEngine.ts`, `rolesAndIndustries.ts`.** Zero competing gateway, zero competing approval/impact/budget table!

### C. StarX Intelligence Engine (`src/lib/sxie/`)
- **Reusable:** `modelGateway.ts` (NVIDIA Lightning default `nvidia/nemotron-3.5-lightning-30b-a3b` + Gemini Flash-Lite fallback, 0 internal retries per provider, clean SSE usage accounting), `memoryEngine.ts` (`GovernedMemoryEngine` + `detectMaliciousMemoryPayload`), `hybridRetrievalEngine.ts`, `knowledgeGraphService.ts`, `conflictDetector.ts`, `factExtractor.ts`, `versioningService.ts`, `publicationWorker.ts`, `proactiveInsightsEngine.ts`, `eventOutbox.ts` (`workspace_event_outbox`), `tracer.ts`.
- **Note:** `contextAndMemory.ts` bridges `GovernedMemoryEngine` and secret stripping (`stripSecretsFromText`, `screenUntrustedContent`). Reuse and extend for agent/team/objective scoped memory!

### D. StarX Command 2.0 (`src/lib/command/`, `src/app/command/**`, `src/components/command/**`)
- **Existing 12 Divisions:** `01` Global Command, `02` Intelligence Control, `03` Vault, `04` Website & CMS, `05` Commercial, `06` Customers, `07` Growth, `08` Infrastructure, `09` Integrations, `10` Config, `11` Security/Gov, `12` Executive Intelligence — plus `src/app/command/autopilot/page.tsx`.
- **Reusable Infrastructure:** `verifyCommandPermission()`, `command_step_up_grants`, `recordCommandAudit()` → immutable `platform_audit_logs`, `actionContracts.ts` + `enforceActionContract.ts`, `vault.ts` (Tier 1 `enc:v2:` with `VAULT_ENCRYPTION_KEY`, Tier 2 metadata-only), `cmsResolver.ts`, `configResolver.ts`, `promptRegistry.ts`, `CommandShell.tsx`, `CommandPalette.tsx`, `CommandContext.tsx`.

### E. Existing Integrations, OAuth & Security
- **Integrations (`src/lib/integrations/`):** `googleCalendarAdapter.ts` (`calendar.events`, `calendar.calendarlist.readonly`, `openid`, `email`), `outlookCalendarAdapter.ts` (`Calendars.ReadWrite`, `offline_access`, `User.Read`, `openid`, `email`), `calendarSyncService.ts`, `resendEmailAdapter.ts`, `receiveResendEmail.ts`, `whatsappCloudProvider.ts`, `instagramAdapter.ts`, `healthService.ts` (7-dimension status model separating 9 customer items vs 8 platform items).
- **Tables:** `public.connected_accounts` (`UNIQUE (organization_id, provider)`), `external_calendars`, `external_calendar_events`, `email_threads`, `oauth_states` (`consume_oauth_state` RPC), `customer_channel_windows`.
- **Security:** `src/lib/security/encryption.ts` (`enc:v1:` AES-256-GCM), `src/lib/security/oauthState.ts` (256-bit nonce, HMAC-SHA256, HttpOnly session binding cookie, 10-min TTL, atomic one-time DB consume).
- **Existing Sales Inbound MCP (`src/app/api/mcp/route.ts`):** Inbound Sales-only JSON-RPC 2.0 *server* (`SALES_MCP_ENABLED !== 'true'` → `503`). **NOT** an outbound MCP client. Outbound sales pause lives in `src/lib/sales/capabilityProfile.ts`.

### F. Workflows, Jobs & Commercial Entitlements
- **Workflows:** `src/lib/workflows/workflowExecutionEngine.ts`, `industryTemplates.ts`, `src/screens/dashboard/WorkflowEditor.tsx`, `WorkflowsSection.tsx`, `public.workflows`.
- **Jobs & Cron:** `src/lib/jobs/jobBatchProcessor.ts`, `receptionistJobScheduler.ts`, `queuedMarketingConsent.ts`, hybrid Ed25519 + ML-DSA-65 cron (`Process Scheduled Jobs`).
- **Entitlements (`src/lib/plans.ts`, `src/lib/entitlements/entitlementEngine.ts`):** Enforced limits already exist for `ai_agents` (`trial: 1`, `single_platform: 3`, `starter: 5`, `growth: 15`, `pro: 30`, `free: 1`) and `active_workflows` (`3 / 10 / 25 / 100 / 250 / 3`). `PROTECTED_REVIEWER_ORG_IDS` protects `16d2ff94-4ff4-4909-a93b-25ffcb12df29`.

## 3. Real Defects, Security Gaps & Architectural Risks Found (MUST FIX OR ACCOUNT FOR)

| # | Severity | Location | Verified Finding | Phase 4 Resolution |
|---|---|---|---|---|
| **F-01** | **HIGH (Bug)** | `src/app/api/command/fleet/route.ts:14,52` | Queries/updates `ai_fleet_jobs`, which **does not exist in any migration**! Real Fleet durable jobs live in `public.receptionist_jobs` (`job_type = 'agent_execution'`). Command Fleet silently returns `{ jobs: [], unavailable: true }`. | Re-point to `receptionist_jobs` + new Workforce execution views in Milestone 17. |
| **F-02** | **HIGH (Security)** | `src/lib/security/encryption.ts:26-39,95-102` | Falls back to `SUPABASE_SERVICE_ROLE_KEY` / `JWT_SECRET` when `ENCRYPTION_KEY` missing, and silently parses non-`enc:v1:` plaintext strings as decrypted output. | New `credentialBroker.ts` (Milestone 04) enforces strict `ENCRYPTION_KEY`-derived `enc:v2:` envelopes for customer credentials (separate from `VAULT_ENCRYPTION_KEY`), zero plaintext fallback, zero root-key fallback for new external connections; dual-read legacy `enc:v1:` only. |
| **F-03** | **MEDIUM (Bug)** | `src/lib/integrations/healthService.ts:156` | `canDecryptSecret()` checks `encrypted.startsWith('enc:v1:')` only — will falsely mark `enc:v2:` customer credentials as `incomplete`. | Update `canDecryptSecret()` in Milestone 04 to recognize both `enc:v1:` and `enc:v2:`. |
| **F-04** | **HIGH (Bug)** | `src/lib/autopilot/budgetController.ts:337-343` | `roleUsage` query checks a role-level ceiling by summing **all** org `autopilot_usage_attribution` rows without filtering by `agent_role_key`/role! | Fix filter + add `team_id`, `agent_id`, `execution_id` attribution & atomic ceilings in Milestone 15. |
| **F-05** | **HIGH (Gap)** | `src/lib/autopilot/policyEngine.ts:317-337` | `POLICY_HIERARCHY_ORDER` defines 9 levels including `department` and `agent`, but `resolveEffectiveAutonomy()` has no `agentId`, `teamId`, or `departmentId` branch to filter them. | Extend `TrustedExecutionContext` + `resolveEffectiveAutonomy()` in Milestones 01 & 03 to enforce strict intersection across all 9 levels + connection scope. |
| **F-06** | **MEDIUM (Security)** | `src/lib/ai/agentFleetService.ts:130-134` | `mapPermissionsToAllowedTools()` auto-grants `lookupCustomer` + `escalateToHuman` unconditionally and honors wildcard `'*'`. | Workforce permission intersection (Milestone 03) replaces implicit wildcards with explicit grant evaluation for all new/versioned agents while preserving legacy receptionist compatibility. |
| **F-07** | **MEDIUM (Schema)** | `005_external_integrations_and_sync.sql:22` | `connected_accounts` has `UNIQUE (organization_id, provider)` and `VARCHAR(32)` provider column — cannot represent multiple remote MCP servers or custom REST endpoints per org. | Create `workforce_external_connections` for multi-instance external apps & MCP servers, optionally referencing `connected_accounts.id` for existing single-slot OAuth providers (zero duplication!). |
| **F-08** | **MEDIUM (Security)** | `src/lib/security/oauthState.ts` & `oauth_states` | Strong HMAC + session cookie + one-time consume, but **lacks PKCE (`code_challenge` / encrypted `code_verifier`)** required by OAuth 2.1 providers (e.g. modern Slack/Notion/Atlassian/MCP OAuth). | Additive migration adds PKCE columns + `OAuthStateManager` S256 support in Milestone 04. |
| **F-09** | **MEDIUM (Safety)** | `googleCalendarAdapter.ts:43`, `outlookCalendarAdapter.ts:43` | Silently return `/api/.../callback?code=simulated_...&simulated=true` when OAuth client ID/secret are unset. | Gate simulation strictly behind explicit non-production test flag (`NODE_ENV !== 'production' && ALLOW_OAUTH_SIMULATION === 'true'`), fail closed as `unavailable` in production. |
| **F-10** | **MEDIUM (Commercial)** | `agentFleetService.ts:240` vs `plans.ts:360` | `ensureDefaultFleet()` inserts `4` core agents on first console open, whereas `trial` limit is `ai_agents: 1` and `single_platform` is `3`! | Reconcile default seeding vs active-agent quota cleanly in Milestone 01/15 (only count/enforce custom/active agents per founder decision D-05 — never silently break existing workspaces). |
| **F-11** | **LOW (Info)** | `src/lib/command/vault.ts:187-201` | `listTier2RootSecrets()` hardcodes `configured: false` for GitHub Actions PQC secrets (`HYBRID_CRON_*`) since Vercel cannot read GitHub Actions secrets. | Document clearly in UI tooltip as `managed_in_github_actions` (not `missing`). |
| **F-12** | **HIGH (Preflight)** | Hosted `autopilot_scheduler_state` | Live Phase 3 cron ran cleanly (`total_runs=12`, `consecutive_failures=0`, `workspacesScanned=0`), proving scheduler health ONLY — **NOT** hosted Level 5 proactive execution. | Mandatory Section 39 preflight check in Milestone 22 (with founder-authorized synthetic workspace!). |

## 4. Environment Variable Inventory (Names Only — Zero Values)

- **Hosted `connected_accounts` encryption-format inventory (read-only counts only, 2026-12-21, zero secret values inspected):** `catalog: 2 enc_v1`, `google_calendar: 1 enc_v1`, `instagram: 2 enc_v1`, `messenger: 1 enc_v1`, `microsoft_calendar: 1 enc_v1`, `whatsapp: 2 enc_v1`, `resend_email: 1 null` (**`0` plaintext, `0` unknown formats**).

## 4B. `F-01`–`F-12` Defect Resolution Matrix (Updated Post-M21)

| Finding | Status | Exact Fix & Evidence |
|---|---|---|
| **F-01** | **FIXED (`REAL_LOCAL`)** | `src/app/api/command/fleet/route.ts` re-pointed from nonexistent `ai_fleet_jobs` to `public.receptionist_jobs` (`job_type = 'agent_execution'`). Verified by `WF-F01` (`sourceTable=receptionist_jobs`, `jobs=1`) & `test-workforce-v1.ts`. |
| **F-02** | **FIXED (`REAL_LOCAL`)** | `src/lib/workforce/credentialBroker.ts` implements HKDF-SHA256 `enc:v2:` with `ENCRYPTION_KEY` strictly separated from `VAULT_ENCRYPTION_KEY`, tenant+connection+purpose AAD, zero plaintext/service-key fallback, dual-read legitimate `enc:v1:`. Verified in `test-workforce-v1.ts` (incl. `NODE_ENV=production` shared/missing key rejections). |
| **F-03** | **FIXED (`REAL_LOCAL`)** | `src/lib/integrations/healthService.ts` `canDecryptSecret()` recognizes both `enc:v1:` and `enc:v2:`. Verified by `test-workforce-v1.ts`. |
| **F-04** | **FIXED (`REAL_LOCAL`)** | `src/lib/autopilot/budgetController.ts` filters `roleUsage` strictly by `.eq('agent_role_key', input.agentRoleKey)` and fails closed (`ROLE_USAGE_UNAVAILABLE`). Verified by `test-workforce-v1.ts`. |
| **F-05** | **FIXED (`REAL_LOCAL`)** | `src/lib/autopilot/policyEngine.ts` filters `department`/`role`/`agent`/`objective`/`capability`/`action` scoped to org/platform; `gateway.ts` Step 14b enforces live pause + intersection. Verified by `test-workforce-v1.ts` & `test-autopilot-v1.ts`. |
| **F-06** | **FIXED (`REAL_LOCAL`)** | `src/lib/ai/agentFleetService.ts` `mapPermissionsToAllowedTools(['*'])` expands only to finite internal receptionist tools; `permissions.ts` blocks wildcards on external/MCP tools. Verified by `test-workforce-v1.ts`. |
| **F-07** | **FIXED (`REAL_LOCAL`)** | `workforce_external_connections` (`20261222020000`) enables multi-instance MCP/REST connections without altering `connected_accounts UNIQUE (organization_id, provider)`. Verified in `114`-migration PGlite. |
| **F-08** | **FIXED (`REAL_LOCAL`)** | Additive PKCE columns on `oauth_states` (`20261222020000`), `generatePkcePair()` + persistence inside `OAuthStateManager.generateStateWithBinding()` / `verifyAndConsumeState()`, plus `/api/workforce/connections/oauth/start`. Verified by `test-workforce-v1.ts` & `WF-D03-SSRF`. |
| **F-09** | **FIXED (`REAL_LOCAL`)** | `googleCalendarAdapter.ts` & `outlookCalendarAdapter.ts` fail closed (`*_UNAVAILABLE`) unless `NODE_ENV !== 'production' && ALLOW_OAUTH_SIMULATION === 'true'`. Verified by `test-workforce-v1.ts`. |
| **F-10** | **FIXED (`REAL_LOCAL`)** | D-05 grandfathering (`is_legacy_core_grandfathered`, `is_custom_billable_slot`, `protect_workforce_config()` trigger, atomic `provision_workforce_agent_atomic()` RPC). Verified by `WF-D05` (`1/1` concurrent trial race) & DB test. |
| **F-11** | **FIXED (`REAL_LOCAL`)** | `src/lib/command/vault.ts` `listTier2RootSecrets()` reports `configured: null`, `availability: 'unknown_external_store'` for GitHub Actions `HYBRID_CRON_*` secrets. Verified by `WF-CMD` & `cmd_budgets_dark_390.png`. |
| **F-12** | **`PENDING_M22`** | Hosted Level 5 synthetic proactive execution preflight awaits separate founder hosted authorization (12-step procedure in `RELEASE_RUNBOOK.md`). |

## 4C. Additional Bugs Caught & Fixed During M21 E2E Testing

- **E2E-01:** `POST /api/command/workforce` returned `400` instead of `401` on anonymous empty `{}` body → moved `verifyCommandPermission()` before `ActionSchema.safeParse()`.
- **E2E-02:** `provision_workforce_agent_atomic()` used `::bytea` instead of `convert_to(..., 'UTF8')` → threw `invalid input syntax for type bytea` on JSON escaped sequences (`\n`). Fixed in `20261222010000`.
- **E2E-03:** `transitionAgentLifecycle('validate')` rejected `maxExecutionSteps` inside `.strict()` `WorkforceAgentDefinitionSchema` → stripped DB helper field before validation in `registry.ts`.
- **E2E-04:** `stripSecretsFromText()` missed `sk_live_`/`sk_test_`/`sk-`, `ghp_`/`github_pat_`, `xoxb-`, `AKIA`, and JWT patterns → expanded `SECRET_TEXT_RE` in `contextAndMemory.ts`.
- **E2E-05:** `enqueueWorkforceTaskGraph()` admitted cyclic DAGs (`201` instead of `400`) and lacked cross-tenant `agentId` verification → added Kahn topological validation + `AGENT_SCOPE_MISMATCH` check in `runtime.ts`.

## 4D. Environment Variable Inventory (Names Only — Zero Values)

- **Present in `.env.local`:** `APP_URL`, `CREEM_API_KEY`, `CREEM_LIVE_ENABLED`, `CREEM_MODE`, `CREEM_TEST_API_KEY`, `CREEM_WEBHOOK_SECRET`, `DEFAULT_AI_PROVIDER`, `ENCRYPTION_KEY`, `GEMINI_API_KEY`, `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, `META_*`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `NEXT_PUBLIC_SUPABASE_*`, `NVIDIA_API_KEY`, `NVIDIA_MODEL`, `RESEND_*`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `WHATSAPP_*`. *(Note: legacy `STRIPE_*` keys exist locally but billing is Creem.)*
- **Verified in Vercel Production (Phase 3 record):** `VAULT_ENCRYPTION_KEY`, `VAULT_KEY_VERSION`, `HYBRID_SERVICE_AUTH_MODE`, `ENCRYPTION_KEY`, `NVIDIA_MODEL`, `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `NVIDIA_API_KEY`, `CREEM_*`, `META_*`.
- **Missing (New Developer Apps Needed for Live External OAuth):** Slack, Notion, Trello, Shopify, HubSpot, QuickBooks, GitHub OAuth app, extended Google Workspace scopes, extended Microsoft 365 scopes.
- **Note on Immutable Audit Trigger:** Hosted `platform_audit_logs` has `prevent_platform_audit_mutation()`, blocking DELETE of any org referenced in audit rows (2 empty suspended `SYN` org shells remain from Phase 3). Synthetic tests MUST reuse those or avoid creating audit-linked disposable orgs unnecessarily.

## 5. Duplication Risks Explicitly Avoided

1. **No second `agents` table** — extend `public.agents` + add `workforce_agent_versions` snapshots.
2. **No second tool execution gateway** — extend `src/lib/autopilot/gateway.ts`.
3. **No second approval/audit/impact/budget table** — extend `autopilot_approvals`, `platform_audit_logs`, `autopilot_impact_events`, `autopilot_budget_*`, `autopilot_investigation_counters`.
4. **No second OAuth state table** — extend `oauth_states` + `OAuthStateManager`.
5. **No second AI memory engine** — extend `GovernedMemoryEngine` (`sxie_memories`).
6. **No second admin console** — extend StarX Command 2.0 (`/command/workforce` + all 12 divisions).
7. **No second customer agent page competing with `/dashboard?tab=agents`** — evolve `AgentsSection.tsx` + `/dashboard/workforce` unified nav cleanly.
8. **No `src/app/api/mcp/route.ts` repurposing** — keep inbound Sales MCP disabled (`503`), build outbound MCP client cleanly under `src/lib/workforce/mcp/`.

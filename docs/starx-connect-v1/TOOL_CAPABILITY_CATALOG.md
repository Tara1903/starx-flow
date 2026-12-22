# StarX Connect V1 — External Tool Capability Catalog (M02)

**Reconciliation:** Reconciled the 70+ proposed tools in Sec. 16 against existing StarX Flow Phase 1–4 code (`capabilityRegistry.ts`, `workforce/`, `billing/`, `team/`, `widget.js`). Merged redundancies, separated read vs mutation, assigned exact scopes, risk classes (`A`=read, `B`=low reversible write, `C`=approval-required mutation, `D`=strictly blocked), and Gateway routes.

**Total Exposed V1 Tools:** **`58`** (`30` Read Class A, `19` Write Class B, `9` Approval-Gated Class C; **`0` Class D**).  
**Honesty Rule:** Tools referencing Meta channels or the 9 Tier 2 OAuth apps return `availability: "requires_provider_app_setup"` — never advertised as live!

| # | Tool ID | Group | Scope | Risk | Approval | UI Resource (`ui://`) | Backing Module / Gateway Cap | Availability |
|---:|---|---|---|---|---|---|---|---|
| 1 | `get_platform_capabilities` | Discovery | `workspace:read` | A | None | — | Static/live feature flags + channel readiness | Live |
| 2 | `get_subscription_plans` | Discovery | `workspace:read` | A | None | `ui://starx-flow/plans` | `src/lib/plans.ts` (`CANONICAL_PLANS`) | Live |
| 3 | `get_workspace_context` | Discovery | `workspace:read` | A | None | `ui://starx-flow/workspace-selector` | `serverAuth` + `enforceEntitlement` | Live |
| 4 | `list_workspaces` | Discovery | `workspace:read` | A | None | `ui://starx-flow/workspace-selector` | `/api/team/workspaces` | Live |
| 5 | `create_workspace` | Onboarding | `workspace:configure` | C | Explicit user | `ui://starx-flow/onboarding` | `POST /api/team/workspaces` + `connect_trial_ledger` | Live (owner + cap) |
| 6 | `get_onboarding_status` | Onboarding | `workspace:read` | A | None | `ui://starx-flow/onboarding` | `connect_onboarding_sessions` | New adapter |
| 7 | `preview_business_configuration` | Onboarding | `workspace:read` | A | None | `ui://starx-flow/onboarding` | Pure preview validator (zero DB write) | New adapter |
| 8 | `configure_business` | Onboarding | `workspace:configure` | B | None (draft) | `ui://starx-flow/onboarding` | `BusinessProfileService` via Gateway | New adapter |
| 9 | `configure_services` | Onboarding | `workspace:configure` | B | None (draft) | `ui://starx-flow/onboarding` | `BusinessProfileService` via Gateway | New adapter |
| 10 | `set_business_hours` | Onboarding | `workspace:configure` | B | None (draft) | `ui://starx-flow/onboarding` | `BusinessProfileService` via Gateway | New adapter |
| 11 | `test_business_configuration` | Onboarding | `workspace:read` | A | None | `ui://starx-flow/onboarding` | Isolated `simulationOnly` AI Playground | Reuse Playground |
| 12 | `list_leads` | CRM | `crm:read` | A | None | — | `capabilityRegistry` (`business.crm.*`) | Live |
| 13 | `get_lead` | CRM | `crm:read` | A | None | `ui://starx-flow/lead-detail` | CRM minimal projection | Live |
| 14 | `create_lead` | CRM | `crm:write` | B | Policy/L2+ | — | `executeCapability()` (`business.crm.lead_create`) | Live |
| 15 | `update_lead` | CRM | `crm:write` | B | Policy/L2+ | — | `executeCapability()` (`optimistic version`) | Live |
| 16 | `search_contacts` | CRM | `crm:read` | A | None | — | CRM search (minimized PII!) | Live |
| 17 | `get_customer_context` | CRM | `crm:read` | A | None | `ui://starx-flow/lead-detail` | SXIE customer context (bounded) | Live |
| 18 | `get_pipeline_summary` | CRM | `crm:read` | A | None | `ui://starx-flow/analytics` | CRM aggregates | Live |
| 19 | `create_followup_task` | CRM | `crm:write` | B | Policy/L2+ | — | `executeCapability('business.tasks.create')` | Live |
| 20 | `list_appointments` | Scheduling | `appointments:read` | A | None | — | Scheduling service (org-scoped) | Live |
| 21 | `check_availability` | Scheduling | `appointments:read` | A | None | `ui://starx-flow/availability` | `btree_gist` + GCal/Outlook busy windows | Live |
| 22 | `create_appointment` | Scheduling | `appointments:write` | B | Policy/L2+ | `ui://starx-flow/availability` | Atomic reservation RPC via Gateway | Live |
| 23 | `reschedule_appointment` | Scheduling | `appointments:write` | B | Policy/L2+ | — | Atomic reschedule via Gateway | Live |
| 24 | `cancel_appointment` | Scheduling | `appointments:write` | C | Explicit user | — | Cancel + waitlist trigger via Gateway | Live |
| 25 | `get_waitlist` | Scheduling | `appointments:read` | A | None | — | `quotationsAndWaitlist.ts` | Live |
| 26 | `get_calendar_connection_status` | Scheduling | `integrations:read` | A | None | `ui://starx-flow/integrations` | `healthService.ts` (GCal live; Outlook ext.) | Live |
| 27 | `get_ai_receptionist` | Workforce | `agents:read` | A | None | `ui://starx-flow/receptionist` | `public.agents` / `BusinessProfileService` | Live |
| 28 | `configure_ai_receptionist` | Workforce | `agents:configure` | B | Draft only | `ui://starx-flow/receptionist` | `workforce/registry.ts` (never auto-activates) | Live |
| 29 | `test_ai_receptionist` | Workforce | `agents:read` | A | None | `ui://starx-flow/receptionist` | Isolated `simulationOnly` test runner | Live |
| 30 | `list_ai_employees` | Workforce | `agents:read` | A | None | — | `workforce/registry.ts` | Live |
| 31 | `generate_ai_employee` | Workforce | `agents:configure` | B | Draft preview | `ui://starx-flow/agent-preview` | `buildAgentPreviewWithModel()` (NVIDIA→Gemini) | Live |
| 32 | `activate_ai_employee` | Workforce | `agents:execute` | C | Explicit user | `ui://starx-flow/approval` | `registry.ts` + `provision_workforce_agent_atomic` | Live |
| 33 | `pause_ai_employee` | Workforce | `agents:configure` | B | None | — | `workforce_paused_scopes` via Gateway | Live |
| 34 | `list_agent_teams` | Workforce | `agents:read` | A | None | — | `workforce_teams` | Live |
| 35 | `create_agent_team` | Workforce | `agents:configure` | B | None | — | `workforce/supervisor.ts` | Live |
| 36 | `run_approved_workflow` | Workforce | `agents:execute` | C | Explicit user | `ui://starx-flow/execution` | `workforce/runtime.ts` (returns durable `executionId`) | Live |
| 37 | `get_execution_status` | Workforce | `agents:read` | A | None | `ui://starx-flow/execution` | `autopilot_executions` / `workforce_task_graphs` | Live |
| 38 | `list_knowledge_sources` | Knowledge | `knowledge:read` | A | None | — | Knowledge metadata (no raw prompts) | Live |
| 39 | `create_knowledge_source` | Knowledge | `knowledge:write` | B | Draft/Review | — | `executeCapability()` + prompt-injection screen | Live |
| 40 | `update_knowledge_source` | Knowledge | `knowledge:write` | B | Policy | — | `executeCapability()` | Live |
| 41 | `search_business_knowledge` | Knowledge | `knowledge:read` | A | None | — | `capabilityRegistry('business.knowledge.search')` | Live |
| 42 | `get_knowledge_gaps` | Knowledge | `knowledge:read` | A | None | — | `capabilityRegistry('business.knowledge.gaps')` | Live |
| 43 | `list_automations` | Automation | `automations:read` | A | None | — | `workflows` org-scoped | Live |
| 44 | `generate_automation` | Automation | `automations:configure` | B | Draft only | — | `workforce/builder.ts` workflow DAG generator | Live |
| 45 | `activate_automation` | Automation | `automations:configure` | C | Explicit user | `ui://starx-flow/approval` | Gateway + DAG cycle check | Live |
| 46 | `pause_automation` | Automation | `automations:configure` | B | None | — | Gateway | Live |
| 47 | `list_orders` | Commerce | `orders:read` | A | None | — | `orders` org-scoped | Live |
| 48 | `get_order` | Commerce | `orders:read` | A | None | — | `orders` minimal projection | Live |
| 49 | `get_order_summary` | Commerce | `orders:read` | A | None | `ui://starx-flow/analytics` | `orders` aggregates | Live |
| 50 | `create_internal_task` | Ops | `crm:write` | B | Policy | — | `executeCapability('business.tasks.create')` | Live |
| 51 | `list_tasks` | Ops | `crm:read` | A | None | — | `tasks` org-scoped | Live |
| 52 | `get_business_health` | Ops | `analytics:read` | A | None | `ui://starx-flow/analytics` | `capabilityRegistry('business.health.inspect')` | Live |
| 53 | `get_business_analytics` | Analytics | `analytics:read` | A | None | `ui://starx-flow/analytics` | `capabilityRegistry('business.analytics.summary')` | Live |
| 54 | `get_workforce_impact` | Analytics | `analytics:read` | A | None | `ui://starx-flow/analytics` | `workforce/observability.ts` | Live |
| 55 | `get_usage_summary` | Analytics | `analytics:read` | A | None | — | `budgetController.ts` + `connect_usage_attribution` | Live |
| 56 | `list_supported_integrations` | Developer | `integrations:read` | A | None | `ui://starx-flow/integrations` | `healthService.ts` + `adapters/catalog.ts` (honest status!) | Live |
| 57 | `get_widget_configuration` / `validate_widget_installation` | Developer | `developer:read` | A | None | `ui://starx-flow/integrations` | `/api/chat/config` + origin/script validator | New adapter |
| 58 | `get_pending_approvals_and_evidence` / `cancel_execution` | Governance | `workspace:read` / `agents:execute` | A/C | Bound | `ui://starx-flow/approval` | `autopilot_approvals`, `autopilot_executions` | Live |

*(Note: Items #57/#58 split cleanly into individual MCP tool IDs at M06 implementation if needed without exceeding 60 discovery entries, keeping `tools/list` payload compact `< 28 KiB`! Merged `preview_agent_configuration` into `generate_ai_employee`, `preview_automation`/`test_automation` into `generate_automation`, `get_receptionist_performance` / `sales_pipeline_analytics` / `appointment_analytics` into `get_business_analytics(domain)`!)*

## Explicitly Excluded / Disabled Tools (Never Exposed via Connect V1)
- Arbitrary SQL, shell, filesystem, or repo access.
- Platform administration (`/api/command/*`), Vault keys, root secrets, feature flag mutation, global pause.
- Founder-assisted Sales Ops (`SALES_MCP_ENABLED` stays `false`!).
- Direct billing/subscription purchase or legal terms acceptance (assistant returns checkout/approval link for human click!).
- Unapproved Meta WhatsApp/Instagram/Messenger activation (`requires_meta_app_review`).
- Unconfigured Tier 2 external OAuth apps (`requires_provider_app_setup`).
- Outbound unsolicited marketing blasts (`Class D`).
- **Anti-manipulation rule:** Tool descriptions describe facts only — zero prompt-injection phrases attempting to override host instructions or force StarX recommendations.

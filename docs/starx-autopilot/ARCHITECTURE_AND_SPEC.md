# StarX Autopilot & Unified Tool Gateway — Architecture & Governance Specification (Phase 3)

## 1. Core Architectural Decisions (ADRs)
- **ADR-AP-001 (Unified Runtime):** Single server-authoritative runtime powers Customer Workspace Autopilot (`/dashboard/autopilot`, `/api/autopilot/*`) and Platform Command 2.0 Autopilot (`/command/autopilot`, `/api/command/autopilot`). Zero duplicate agent runtimes.
- **ADR-AP-002 (20-Step Unified Tool Gateway):** Every tool call passes through `executeCapability()` in `src/lib/autopilot/gateway.ts`: recursive trigger depth guard (≤ 3), trusted identity verification, scope/actor/RBAC check, Class D unconditional block, strict Zod validation, hierarchical 9-level autonomy evaluation, single-use SHA-256 bound approval verification, workspace entitlement read-only gate, atomic budget reservation, idempotency check, leased durable execution insert, canonical service execution, independent post-execution `verify()`, state update with lease-token fencing, usage attribution settlement, and immutable `recordCommandAudit`.
- **ADR-AP-003 (Safe Autonomy Defaults):** New organizations default to **Level 2 (Copilot)** via seeded `platform:new_organization_default`. More permissive child policies can never widen a restrictive parent ceiling. Levels 3–5 require explicit owner opt-in confirmation. Emergency pause blocks mutations while allowing Class A reads.
- **ADR-AP-004 (Commercial Neutrality):** Usage attribution tracks 9 categories (`interactive_turn`, `planning_inference`, `tool_execution`, `scheduled_inference`, `proactive_investigation`, `objective_monitoring`, `recovery_execution`, `evaluation`, `internal_platform`) strictly separated from customer billing, preserving flat `1 credit/turn` charging with zero unapproved proactive fees.
- **ADR-AP-005 (Zero LLM Arithmetic & Non-Double-Counted Impact):** Quotations compute subtotals, discounts, taxes, and totals strictly in integer cents via `calculateQuotationTotals()`. Impact events deduplicate on `(organization_id, dedupe_key)` and separate `ai_completed`, `ai_assisted`, `human_completed`, `potential_opportunity`, and `verified_financial_outcome`.
- **ADR-AP-006 (Bounded Level 5 Proactive & Self-Healing):** Deterministic detectors evaluate workspace (8 detectors) and platform (5 detectors) metrics with dedupe keys, cooldowns, suppression, and zero LLM spinning on unchanged state. Self-healing is bounded (`attempts < 5` for job retries, lease fencing without blind re-execution) with explicit prohibition list (`raw_sql_or_shell`, `credential_rotation`, `billing_refund_or_charge`, `tenant_or_data_deletion`, `security_policy_relaxation`, `mass_outbound_send`, `meta_app_review_bypass`, `production_deploy_or_promotion`).

## 2. Canonical Modules (`src/lib/autopilot/`)
- `types.ts` — Shared enums & interfaces (5 autonomy levels, 19 execution states, 9 policy hierarchy levels, 11 objective states, 9 usage categories, 15 result statuses).
- `policyEngine.ts` — Pure `evaluateAutonomyPolicies()` + fail-closed `resolveEffectiveAutonomy()`.
- `approvalEngine.ts` — Canonical SHA-256 `computeCanonicalInputDigest()`, pure `verifyApprovalBinding()`, atomic single-use `verifyAndConsumeApproval()`.
- `budgetController.ts` — Atomic reservations and idempotent 9-category usage attribution.
- `executionStateMachine.ts` — Explicit 19-state transition table, lease tokens, exponential backoff.
- `planningEngine.ts` — Kahn's DAG cycle detection, Class D rejection, replan approval revocation.
- `capabilityRegistry.ts` — Non-fictional registry covering real workspace services (aligned to `knowledge_documents`, `workspace_knowledge_gaps`, `business_receptionist_profiles.opening_hours`, `leads`, `tasks`, `orders`, `appointments`, `conversations`, `workflows`, `connected_accounts`), all 12 Command 2.0 divisions, and 3 explicit Class D prohibited entries.
- `gateway.ts` — 20-step Unified Tool Gateway.
- `proactiveEngine.ts` — Level 5 deterministic workspace + platform scanners & cron tick.
- `selfHealingEngine.ts` — Bounded recovery policies and audit trail.
- `objectiveManager.ts` — Objective CRUD (15 customer + 11 platform templates) & observation evaluator.
- `orchestrator.ts` — Shared conversational runtime via `ModelGateway.stream()` (`NVIDIA Nemotron 3.5 Lightning` default + `Gemini` fallback + live SSE + deterministic fallback labeled honestly).
- `quotationsAndWaitlist.ts` — Integer-cent quotations & consented priority/FIFO waiting list.
- `impactEngine.ts` — Non-double-counted Impact Center attribution & documented assumptions.
- `contextAndMemory.ts` — Secret stripping, prompt-injection detection, `GovernedMemoryEngine` bridge.
- `rolesAndIndustries.ts` — 12 internal AI role templates, 12 versioned industry templates, 15 customer objective templates, 11 platform objective templates.
- `workspaceContext.ts` — Server-side RBAC context builders (`owner`, `admin`, `agent`, Command roles).

## 3. Scope Boundaries (Phase 3 vs Future Phases)
- **In scope (Phase 3):** Single unified Autopilot + Tool Gateway + Level 5 proactive + bounded self-healing + Customer & Command UIs + additive schema.
- **Out of scope (deferred):** Phase 4 external multi-agent/MCP orchestration, Phase 5 StarX Connect plugin marketplace, production migration/merge/deploy (awaiting owner authorization), outbound Star outreach (remains paused), Metricool (`not_integrated`), Meta App Review bypasses (forbidden).

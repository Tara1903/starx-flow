# Agent Runtime, Decision & Planning Architecture

## 1. Cognitive Router (`CognitiveEngine`)
Classifies inbound requests deterministically first (fast lexical + regex + entity hints) before invoking expensive multi-turn AI loops:
- **Deterministic Direct Resolution:** Exact business hours check, canonical catalog pricing lookup (`services`), permission rejection, read-only subscription mode, and human takeover checks bypass unnecessary LLM steps.
- **Complexity Tiers:** `simple` (FAQ/greeting, max 1 LLM call / no delegation), `operational` (tool-assisted booking/CRM lookup, bounded tool loop), `multi_step` (delegated or planned task with durable state).

## 2. Native TypeScript Agent Runtime & Coordination (`AgentRuntime`)
- Preserves `AgentFleetService` permission-to-tool filtering (`mapPermissionsToAllowedTools`), activation status, and hop ceiling (`hopCount`), adding shared execution budgets (`remainingSteps`, `remainingTokenBudget`, `remainingCostUsd`).
- No agent delegates extra permissions: child agent effective toolset is strictly the intersection `parentTools ∩ childRoleTools`.

## 3. Decision & Bounded Planning (`DecisionEngine`, `PlanningEngine`)
- **Explicit Decision Outcomes:** `answer_directly` | `retrieve_more` | `request_clarification` | `propose_action` | `execute_action` | `request_approval` | `escalate_human` | `reject_prohibited` | `insufficient_evidence`.
- **Durable Plans (`sxie_execution_plans`):** Objective, bounded steps (`max <= 8`), checkpoints, dependencies, failure policy (`halt|compensate|escalate`), resume cursor, and cancellation state persisted in PostgreSQL/memory fallback.

## 4. Governed Action Registry (`ActionRegistry`)
Every action wraps `ToolExecutor` + CRM/Calendar/Workflow operations with:
- Risk classification: `read_only`, `internal_write`, `external_comm`, `booking_mutation`, `financial`, `destructive`.
- Explicit approval enforcement when `requireHumanApproval` or high-risk threshold is active (`pending_approval` -> `approved`/`rejected`).
- Idempotency digest (`organization_id`, `idempotency_key`), input Zod validation, execution outcome verification, and audit logging into `sxie_action_executions`.

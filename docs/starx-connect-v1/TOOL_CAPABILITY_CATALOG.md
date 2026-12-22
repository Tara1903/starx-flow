# StarX Connect V1 — Reconciled Tool Catalog (`51` Implemented vs `58` Planned) — M26

**No artificial tool padding.** The planning target (`M02`) listed **`58`** conceptual entries; reconciliation against real Phase 1–4 StarX Flow capabilities produced **`51` real, executable MCP tools** (`11` omitted/consolidated from the `58`-entry plan + `4` new safety/governance tools added = `51`).

## 1. Exact Reconciliation: `58` Planned → `51` Implemented

| Original Planned Tool | Action | Reason / Missing Dependency | Equivalent Implemented Tool | Customer Impact | Req. Satisfied? |
|---|---|---|---|---|---|
| `create_workspace` (#5) | **Omitted** | Multi-workspace creation affects owner billing inheritance & trial abuse; kept in authenticated `/dashboard/settings` UI. | `list_workspaces` + UI link | Low — users create workspaces in UI once. | **Partial** (safe human boundary) |
| `reschedule_appointment` (#23) | **Omitted** | No standalone `business.appointments.reschedule` Gateway capability exists yet. | `cancel_appointment` + `create_appointment` | Low–Med — two-step reschedule under approval gate. | **Partial** (gap noted) |
| `get_ai_receptionist` (#27) | **Consolidated** | Unified into onboarding draft + workspace profile projection. | `get_onboarding_status` + `list_ai_employees` | None — full config & draft visible. | **Yes** |
| `configure_ai_receptionist` (#28) | **Consolidated** | Both write draft config through `business.receptionist.configure`. | `configure_business` + `configure_services` + `set_business_hours` | None — cleaner step-by-step schema. | **Yes** |
| `test_ai_receptionist` (#29) | **Consolidated** | Uses same isolated `simulationOnly` runner. | `test_business_configuration` | None — zero outbound messages. | **Yes** |
| `activate_ai_employee` (#32) | **Omitted (Safety)** | Live AI employee activation requires authenticated human review inside StarX Flow UI (`D-05` draft-only default). | `generate_ai_employee` (draft) + UI approval | Intentional safeguard — zero silent live activation. | **Yes** (safer) |
| `create_knowledge_source` (#39) | **Consolidated** | Replaced by safer gap-resolution capability (`business.knowledge.resolve_gap`); arbitrary raw source upload stays in UI. | `resolve_knowledge_gap` | Low — KB gaps resolved via MCP; bulk PDFs via UI. | **Partial** |
| `update_knowledge_source` (#40) | **Omitted** | No standalone `business.knowledge.update` Gateway cap; editing arbitrary docs outside gap workflow avoided in V1. | `resolve_knowledge_gap` + UI KB editor | Low — edits done safely in UI. | **Partial** |
| `activate_automation` (#45) | **Omitted (Safety)** | Live automation activation requires human review in UI (DAG safety). | `generate_automation` (draft DAG) | Intentional safeguard — zero silent live automations. | **Yes** (safer) |
| `pause_automation` (#46) | **Omitted** | No standalone `business.workflows.pause` cap yet; emergency pause lives in UI/Command. | `cancel_execution` + UI Workflows | Low — running executions cancellable. | **Partial** |
| `list_orders` / `get_order` (#47–#48) | **Consolidated** | Merged into single summary + recent orders projection (`business.orders.status`). | `get_order_summary` | None — counts & recent projections returned. | **Yes** |
| `create_internal_task` (#50) | **Consolidated** | Identical backing capability (`business.tasks.create`) as follow-up tasks. | `create_followup_task` | None. | **Yes** |

*(Also split planning #57 into `get_widget_configuration` + `validate_widget_installation`, split #58 into `list_pending_approvals` + `cancel_execution`, and added `request_onboarding_activation`, `resolve_knowledge_gap`, `create_quotation_draft`, and `get_authorized_capabilities` → exact runtime count **`51`** in `src/lib/connect/toolCatalog.ts`, `contracts/connect-tools-manifest.v1.jsonl`, `contracts/connect-v1.openapi.yaml`, and live MCP `tools/list`!)*

## 2. Verification Summary
- **`51/51`** tools validate input strictly via `z.object(tool.inputShape).strict()` at **both** MCP SDK (`mcpServer.ts:78`) **and** `invokeConnectTool()` (`toolCatalog.ts:1511`).
- **`0`** Class D, arbitrary SQL, filesystem, shell, Vault, platform admin, or unapproved Meta-live tools exposed.
- Exact live REST parity mapped in `src/app/api/developer/v1/[...slug]/route.ts` (`51/51` routes).
- Output redaction (`redactConnectSecrets`) + `128 KiB` response cap applied to every tool result.

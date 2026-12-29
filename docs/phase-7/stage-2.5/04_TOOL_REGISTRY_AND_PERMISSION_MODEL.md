# StarX Flow Phase 7, Stage 2.5 — Tool Registry & Permission Model

## Authoritative Registries (Zero Duplication)
1. **Unified Tool Gateway (`src/lib/autopilot/capabilityRegistry.ts`):** **55 registered capabilities (`31` `business.*` customer, `21` `command.*` command, `3` prohibited)**, dynamically extended with admin-approved remote `mcp.*` and allowlisted `ext.*` tools in `src/lib/autopilot/gateway.ts`.
2. **Legacy Interactive AI Tools (`src/lib/ai/tools/schemas.ts`):** **12 Zod-validated customer/staff tools** (`checkCalendarAvailability`, `bookAppointment`, `modifyAppointment`, `cancelAppointment`, `lookupCustomer`, `updateCustomerProfile`, `getOrderStatus`, `escalateToHuman`, `saveCustomerPreference`, `createBookingPaymentLink`, `searchCatalogProducts`, `compareCatalogProducts`). Unattended durable fleet is restricted to **5 read/escalate tools** (`DURABLE_FLEET_TOOLS`).
3. **StarX Connect External MCP Catalog (`src/lib/connect/toolCatalog.ts`):** **51 external tools** routed through `gatewayAdapter.ts -> executeCapability()`. Zero SQL, shell, filesystem, Vault, platform-admin, or billing-purchase tools exposed.

## Required Contract Fields (Enforced by Gateway)
Every registered capability/tool carries: unique `id` + `version`, description, Zod `inputSchema` & output contract, `requiredPermissions`, `domainScope` (`workspace` vs `command`) + `organizationId` tenant binding, `riskClass` (`class_a_read` .. `class_d_prohibited`), read/write classification, `approvalPolicy`, timeout & `AbortSignal` handling, idempotency key (`(organization_id, idempotency_key)` / `23505` race-safe), immutable audit record, structured error codes, and explicit compensation/quarantine policy (`unknown_external_outcome` when external mutation outcome is ambiguous — **no blind retry, no fabricated Saga rollback**).

## 9-Level Policy & Permission Intersection
`platform → organization → workspace → department → role → agent → objective → capability → action`
- **Effective Autonomy:** `Math.min(...)` across all applicable levels — child NEVER widens parent ceiling.
- **Explicit Deny Wins:** Any level prohibiting a capability blocks execution unconditionally.
- **Permission Intersection (`src/lib/workforce/permissions.ts`):** `Actor ∩ Org ∩ Dept ∩ Team ∩ Agent ∩ Connection Grant ∩ OAuth Scope ∩ Autonomy` (wildcard `*` forbidden on external/MCP/Workforce agents; fail-closed).
- **Delegation Non-Escalation:** Delegated child agents inherit **at most** the intersection of parent task scope and their own authorized tools/knowledge.
- **Emergency Pause & Step 14b Re-check:** Immediately prior to handler execution, `gateway.ts` re-verifies revoked grants/keys, `workforce_paused_scopes`, privilege intersection, and policy version drift.
- **Watch Companion Rule:** `/api/mobile/v1/watch/approvals` fails closed to `riskClass = 'high'`, forcing phone/desktop confirmation for sensitive actions.

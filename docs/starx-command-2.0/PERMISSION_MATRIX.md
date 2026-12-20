# StarX Command 2.0 — Permission Matrix & Five-Taxonomy Separation

**Status:** `REVISED_PHASE_0_PLANNING_ONLY`  
**Core Rule:** Authorize by **granular permission key**, never by broad role name, email address, client flag, or tenant `organization_members.role`.

---

## 1. Five Separated Authorization Taxonomies

| Taxonomy | Authoritative Store | Scope | Never Implies |
|---|---|---|---|
| 1. Platform Roles | `platform_user_roles` → `platform_roles` → `platform_role_permissions` | Domain B (`/command/*`, `/api/command/*`) | Access to private tenant content without active `support_access_grants` |
| 2. Workspace Roles | `organization_members.role` (`owner/admin/member`) | Domain A (one workspace) | Any Domain B permission |
| 3. Sales Actor Profiles | `sales_agent_profiles` | Internal Command Workspace Sales Ops | Implicit `founder_approver` from workspace `admin` role |
| 4. AI Execution Identities | `ai_agent` / `ai_executive` actor tags on `sxie_action_executions` | Allowlisted Class A/B/C tools | Self-approval, Class D actions, or permission bypass |
| 5. Service Identities | `service_identities` + PQC keys (`Ed25519 + ML-DSA-65`) | Scheduled cron / internal M2M | Interactive founder/operator actions |

*(Legacy `profiles.role` retained only as deprecated compatibility column mapped in Phase 1 seed: `super_admin` → `founder_owner`, `admin` → `platform_admin`.)*

---

## 2. Nine Validated Platform Roles × Expanded Twelve-Division Permissions

Legend: `✓` Allowed · `S` Allowed **with Step-Up Auth (`428`)** · `P` Read-only aggregate / redacted metadata · `—` Denied

| Permission Key | Div | `founder_owner` | `platform_admin` | `operations_admin` | `finance_admin` | `ai_infra_admin` | `security_admin` | `support_operator` | `analyst` | `readonly_auditor` |
|---|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| `overview.read` | 01 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `actions.read` / `actions.update` | 01 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — |
| `ai.read` / `ai.execute` (non-billed eval) | 02 | ✓ | ✓ | P | P | ✓ | P | — | P | P |
| `ai.configure` (routing draft/publish) | 02 | S | S | — | — | S | — | — | — | — |
| `fleet.read` / `fleet.execute` (retry/cancel) | 02 | ✓ / S | ✓ / S | ✓ / S | — | ✓ / ✓ | — | P / — | P / — | P / — |
| `fleet.suspend` / `fleet.restore` / `fleet.approve` | 02 | S | S | S | — | S | — | — | — | — |
| `sxie.read` (meta) / `sxie.execute` (replay) | 02 | ✓ / S | ✓ / S | P / — | — | ✓ / S | P / — | — | P / — | P / — |
| `vault.read` (metadata only!) | 03 | ✓ | P | — | — | P (AI) | ✓ | — | — | P |
| `vault.rotate` / `vault.revoke` | 03 | S | — | — | — | S (AI) | S | — | — | — |
| `website.read` / `website.update` (draft) | 04 | ✓ | ✓ | ✓ (draft) | — | — | — | P | P | P |
| `website.media` | 04 | ✓ | ✓ | ✓ | — | — | — | — | — | — |
| `website.publish` (incl. SEO/robots/llms/legal) | 04 | S | S (non-legal) | — | — | — | — | — | — | — |
| `commercial.read` (`billing/catalog/offers/ent`) | 05 | ✓ | ✓ | P | ✓ | P (usage) | — | P | P | P |
| `catalog.create` / `catalog.update` (draft) | 05 | ✓ | ✓ | — | ✓ | — | — | — | — | — |
| `catalog.approve` / `offers.approve` / `offers.suspend` | 05 | S | S (offers) | — | S (offers/prop) | — | — | — | — | — |
| `billing.execute` (refund/reconcile) | 05 | S | — | — | S | — | — | — | — | — |
| `entitlements.configure` (override grant/revoke) | 05 | S | S | — | S | — | — | — | — | — |
| `customers.read` / `workspaces.read` | 06 | ✓ | ✓ | ✓ | ✓ | P | P | ✓ | P | P |
| `customers.update` (notes/demo leads) | 06 | ✓ | ✓ | ✓ | — | — | — | ✓ | — | — |
| `customers.export` / `billing.export` | 05/06 | S | S | — | S | — | — | — | P | — |
| `workspaces.suspend` / `workspaces.restore` | 06 | S | S | S | — | — | S (suspend) | — | — | — |
| `workspaces.delete` | 06 | S | — | — | — | — | — | — | — | — |
| `support.access_sensitive` / `support.approve` | 06 | S / S | — / S | — / S | — | — | S (audit) / S | S (TTL) / — | — | — |
| `growth.read` | 07 | ✓ | ✓ | ✓ | P | — | — | P | P | P |
| `growth.sales` (reuses Sales Ops caps) | 07 | ✓ | ✓ | — | — | — | — | — | — | — |
| `growth.marketing` (calendar/assets) | 07 | ✓ | ✓ | — | — | — | — | — | — | — |
| `growth.approve` (Star outreach/commercial) | 07 | S | — | — | — | — | — | — | — | — |
| `infra.read` / `releases.read` | 08 | ✓ | ✓ | ✓ | — | ✓ | ✓ | — | P | P |
| `releases.deploy` / `releases.approve` | 08 | S | S | — | — | — | — | — | — | — |
| `incidents.read` / `create` / `update` | 08 | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ (draft) | P | ✓ |
| `integrations.read` / `execute` (probe/retry) | 09 | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | — | P / ✓ | P / — | ✓ / — | — | P / — |
| `integrations.configure` | 09 | S | S | S | — | — | — | — | — | — |
| `developer.read` / `developer.manage` (API keys) | 09 | ✓ / S | ✓ / S | — | — | ✓ / S | P / — | — | — | P / — |
| `config.read` / `config.configure` | 10 | ✓ / S | ✓ / S | P / — | P / — | P / S (ai) | P / S (sec) | — | — | ✓ / — |
| `flags.read` / `flags.configure` | 10 | ✓ / S | ✓ / S | ✓ / — | ✓ / — | ✓ / S (ai) | ✓ / — | ✓ / — | ✓ / — | ✓ / — |
| `automation.read` / `automation.execute` | 10 | ✓ / S | ✓ / S | ✓ / S | — | ✓ / S | — | — | — | ✓ / — |
| `security.read` / `security.rotate` / `security.suspend` | 11 | ✓ / S / S | ✓ / — / S | — | — | — | ✓ / S / S | — | — | ✓ / — / — |
| `roles.read` / `roles.configure` / `roles.delete` | 11 | ✓ / S / S | ✓ / — / — | — | — | — | ✓ / S (non-founder) / S | — | — | ✓ / — / — |
| `audit.read` / `audit.export` | 11 | ✓ / S | ✓ / — | P (ops) | P (comm) | P (ai) | ✓ / S | — | — | ✓ / S |
| `gdpr.read` / `gdpr.execute` | 11 | S / S | — | — | — | — | S / S | — | — | P / — |
| `executive.read` / `executive.ask` | 12 | ✓ | ✓ (scoped) | — | — | — | — | — | — | P (reports) |
| `executive.reports` | 12 | ✓ | ✓ | — | P (comm) | P (ai) | P (sec) | — | P | P |
| `executive.approve` (Class C human approval) | 12 | S | — | — | — | — | — | — | — | — |

## 3. Enforcement Layers (8 Surfaces)
1. **Routes** (`src/proxy.ts` + `src/app/command/layout.tsx`)
2. **Server Actions / APIs** (`verifyCommandPermission` — auth `401` before validation `400`/`422`/`503`, CSRF fail-closed, distributed rate limit)
3. **Database** (Category A default-deny RLS, `service_role`-only)
4. **Background Jobs** (re-check suspension, emergency stop, entitlement before side effect)
5. **Exports** (`*.export`, formula-injection escaping, row cap, audit event)
6. **Global Search** (`/api/command/search` strips entity types caller cannot read)
7. **AI Tools** (Class A/B/C/D allowlist; model **cannot** self-approve; prompt injection cannot elevate)
8. **Step-Up Verification** (10-min `command_step_up_grants` via Passkey/WebAuthn, MFA AAL2, or server-verified password re-auth; preserves **8-char OTP** sign-in flow)

# Entitlement Matrix — Canonical Commercial Alignment

> Source of truth: [src/lib/plans.ts](../../src/lib/plans.ts) (v1.0.0) & [src/lib/addonsCatalog.ts](../../src/lib/addonsCatalog.ts) (v1.0.0). **Phase 6 MUST NOT alter any price, quota, limit, or billing policy.**

## 1. Canonical Plans
| Plan (`PlanTier`) | Monthly | Annual | Workspaces | Members | Platforms | AI Credits/mo | Contacts | Storage / BW |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| `trial` (`free` alias) | `$0` (7d) | `$0` | 1 | 2 | 5 | 100 (non-renew) | 100 | 100 MB / 500 MB |
| `single_platform` | `$19` | `$190` | 1 | 3 | 1 | 2,000 | 2,500 | 1 GB / 5 GB |
| `starter` | `$29` | `$290` | 1 | 5 | 5 | 4,000 | 5,000 | 5 GB / 15 GB |
| `growth` *(popular)* | `$59` | `$590` | 3 | 15 | 5 | 10,000 | 25,000 | 20 GB / 50 GB |
| `pro` | `$99` | `$990` | 5 | 30 | 5 | 20,000 | 100,000 | 50 GB / 150 GB |

- **`single_platform` availability:** `web_chat` & `email` = live; `whatsapp`, `instagram`, `messenger` = unavailable pending Meta App Review.
- **Add-ons:** Min standalone `$5`; AI credits (`1k/$5`, `2k/$8`, `5k/$18`, `10k/$34`), automation (`2.5k/$5`, `5k/$8`, `10k/$12`), messages (`5k/$5`, `10k/$9`), team members (`+2/$9`), connected account (`+1/$7`), AI agents (`+3/$9`), storage (`+20GB/$9`), CRM contacts (`+10k/$12`).
- **API key caps (Connect V1):** Verified in `test-connect-v1.ts` (`1 / 2 / 5 / 15 / 30` by tier).

## 2. Customer UI Entitlement States (M04/M21)
| Lifecycle / State | Expected Customer Shell & Action UX | Server Guarantee |
|---|---|---|
| `trialing` | Persistent subtle trial countdown pill in workspace sidebar/settings; upgrade CTA | `enforceEntitlement` enforces trial quotas + 7d expiry |
| `active` | Full plan features; usage bars warn at `80%` (`warning_80`), `90%` (`warning_90`), `100%` (`exhausted_100`) | Atomic quota/credit reservation (`admit_billed_ai_turn`) |
| `grace_period` | Non-dismissible amber banner linking to Billing portal | Preserves read/write during grace period |
| `read_only` | **Wire `isReadOnly` in `DashboardSidebar.tsx:239`!** Clear read-only banner; disable mutating controls via `PermissionGate` while keeping read/export/billing accessible | Server returns `403` on mutations (`enforceEntitlement.ts`) |
| Feature-locked | Visible with lock badge + clear upgrade explanation (never cryptic 403 toast!) | Server returns `403` |
| Unverified / DB error | Fail closed (`503`) with retry button — never show fake `trial` or open access | `loadOrganizationEntitlements` defaults `requireConfirmedRead: true` in prod |

## 3. Single Source of Truth Fetching Rule
Fetch entitlements **once** inside `WorkspaceContextProvider` (backed by Phase 5.1's `get_organization_entitlements_snapshot` single-hop RPC via `/api/entitlements`), emitting `starx:entitlements-refresh` after billing/add-on/workspace changes. Do not fire redundant per-component fetches.

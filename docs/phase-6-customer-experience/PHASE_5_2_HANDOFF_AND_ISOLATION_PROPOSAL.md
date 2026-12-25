# Phase 5.2 Coordination Handoff & Workspace Isolation Schema Proposal

> **Scope Boundary:** This document coordinates Phase 6 M26.3 findings for Codex's independent Phase 5.2.1 branch (`feat/phase-5.2-deep-resource-optimization` at `C:\Web Apps\starx-flow-phase52`). **Zero** files in Codex's worktree were inspected or modified, **zero** production DB IO queries were duplicated, and **zero** speculative migrations were created or applied in Phase 6.

## 1. Phase 5.2 Database-Level Findings (From Local M26.2 Dashboard Load Trace)
During local clean-copy PGlite dashboard load (`docs/phase-6-customer-experience/evidence/m26.2/visual-a11y-report.json`), initial `/dashboard?section=overview` load generated `20` API requests and `125` fixture DB ops:
- **Resolved client-side in Phase 6 M26.3 (no DB changes):**
  - Eliminated concurrent duplicate hydration in `src/store/authStore.ts` (`hydratingUserId` + `hydratingPromise` single-flight guard).
  - Eliminated duplicate `/api/team/workspaces` fetch by passing pre-verified `scope.organizationId` into `subscribeToInbox(scope.organizationId)`.
- **Observed DB-layer opportunities handed off to Phase 5.2 (not duplicated here):**
  - `GET organization_members` hit **`20`×** and `GET organizations` hit **`13`×** across the initial dashboard mount fan-out (`/api/entitlements`, `/api/notifications`, `/api/conversations`, `/api/onboarding/checklist`, `/api/sxie/overview`, `/api/ai/activity`, `/api/integrations/health`, `/api/dashboard/overview`). Request-scoped auth/membership caching or an optional coalesced bootstrap endpoint would cut round-trips further while keeping fresh authorization per request.
  - `POST rpc/get_organization_entitlements_snapshot` hit **`5`×** alongside fallback reads (`subscriptions: 6`, `subscription_addons: 6`, `entitlement_overrides: 5`, `internal_business_entitlements: 5`) when the local fixture returned `404` or fell back — verify hosted `get_organization_entitlements_snapshot` hit rate and avoid repeated per-request recomputation across parallel overview BFF calls.
  - `src/app/api/dashboard/overview/route.ts` uses `HEAD` exact counts across `leads`, `tasks`, `workflows`, `appointments`, `orders`, `knowledge_documents`, `workspace_knowledge_gaps`, `ai_intelligence_traces`, `connected_accounts`, `connected_channels`, `conversations` (`2`× each when combined with `/api/onboarding/checklist`). Verify index coverage on `(organization_id, status/created_at)` in Phase 5.2.

## 2. User-Level vs Organization-Level Isolation Review (`connected_channels`, `execution_logs`)

### Current Schema & RLS (Verified in `001_initial_schema.sql:77-108`)
| Table | Scoping Columns | Uniqueness | RLS Policy | Encrypted Secrets? |
|---|---|---|---|---|
| `public.connected_channels` | `user_id` (`NOT NULL`), **no `organization_id`** | `UNIQUE (user_id, channel_key)` | `auth.uid() = user_id` | **No** — masked metadata only; real OAuth/API secrets live in org-scoped `connected_accounts` |
| `public.execution_logs` | `user_id` (`NOT NULL`), nullable `workflow_id -> workflows(id)`, **no `organization_id`** | PK `id` | `auth.uid() = user_id` | No |

### Security & Product Assessment
- **Cross-user isolation:** **SAFE.** Neither table can leak records between two different users (strict `auth.uid() = user_id` RLS + server-side `user_id` filters).
- **Same-user multi-workspace switching:** **INCONSISTENT WITH WORKSPACE-FIRST UX.**
  - `connected_channels`: If a single owner operates **Org A (Dental)** and **Org B (Fabrication)**, connecting WhatsApp in Org A sets `is_connected = true` on `UNIQUE (user_id, 'WhatsApp')`, so `ChannelGrid`, `ChannelHealth`, and `DashboardSidebar` show `"1 channel"` even when viewing Org B. Meanwhile, actual credentials in `connected_accounts` are org-scoped, creating a UI/backend mismatch!
  - `execution_logs`: `src/app/api/analytics/summary/route.ts:121-128` already skips unscoped `execution_logs` when an organization scope is active, and `src/app/api/gdpr/export/route.ts:82-83` joins via `workflows!inner(organization_id)`. However, `authStore.fetchLogs()` + `execution_logs:${userId}` Realtime still displays a user's personal & Org A workflow logs when viewing Org B.

### Additive Owner-Approval Schema Proposal (NOT Applied in Phase 6)
No speculative migration was introduced. When the owner authorizes a future additive migration batch:

1. **Migration A — `connected_channels` workspace scoping (nullable-first, zero downtime):**
   - `ALTER TABLE public.connected_channels ADD COLUMN organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE;`
   - Backfill existing rows from each user's earliest `organization_members` row (matching `lookupExistingOrganizationId` ordering).
   - Add unique partial/composite index `(organization_id, channel_key)` where `organization_id IS NOT NULL` (retaining `(user_id, channel_key)` fallback during dual-read rollout).
   - Update `POST /api/integrations/channels/connect`, Meta callbacks, and `GET /api/integrations/health` to write/read `organization_id` alongside `user_id`.
   - Update `authStore.fetchChannels(orgId)` (or route through `GET /api/integrations/health`) so `ChannelGrid`/`ChannelHealth`/`DashboardSidebar` reflect only the active workspace.
   - Update RLS policy to authorize active workspace members (`private.is_org_member(organization_id)`) instead of solely `auth.uid() = user_id`.

2. **Migration B — `execution_logs` workspace scoping (nullable-first, zero downtime):**
   - `ALTER TABLE public.execution_logs ADD COLUMN organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;`
   - Backfill `organization_id` from `public.workflows` via `workflow_id` where linked; backfill remaining rows from earliest `organization_members` row only if unambiguous (leave `NULL` for personal/unscoped legacy logs).
   - Add composite index `(organization_id, timestamp DESC)` for fast workspace-scoped reads.
   - Update `POST /api/dashboard/logs`, webhook loggers, and `orchestrator.ts` to populate `organization_id`.
   - Switch `authStore.fetchLogs` Realtime filter from `user_id=eq.${userId}` to `organization_id=eq.${orgId}` (matching `inbox_changes:${orgId}`).

3. **Rollback Compatibility:** Both migrations are strictly additive (nullable columns + new indexes); prior app builds continue operating safely until dual-read switches over.

## 3. Initial `.next/static/chunks` Clarification (`446` Files / `5.96 MiB`)
- `446` JS files (`6,254,007 B` / `5.96 MiB` uncompressed) represents the **entire multi-app production build** across **324 routes** (public Three.js homepage, Admin, Command 2.0, `optical-studio`, `cursor-playground`, Customer Dashboard, Docs).
- All 10 `/dashboard/**` route-specific chunks combined total **`211.3 KiB` uncompressed** (`workforce` `105.1 KiB`, `autopilot` `74.0 KiB`, `connect` `18.2 KiB`, `dashboard/page` `4.2 KiB`, `sales` `3.5 KiB`, `settings` `1.2 KiB`, `layout` `0.7 KiB`, API stubs `4.4 KiB`).
- Actual per-route loaded vs prefetched scripts and transferred/decoded bytes are recorded in `evidence/m26.3/m263-verification-report.json`.

# Application Architecture — Phase 6

## 1. Unified App Router Shell (`src/app/dashboard/layout.tsx`)
Replace the current fragmented layout (where `DashboardLayout` only lives inside `src/app/dashboard/page.tsx`) with a **single persistent layout** `src/app/dashboard/layout.tsx`:
```text
src/app/dashboard/layout.tsx
 ├── WorkspaceContextProvider (auth, active org, role, workspaces, entitlements, locale/tz/currency, abort controller)
 ├── Shared Customer Shell (DashboardSidebar + DashboardTopBar + NotificationBell + Mobile Nav)
 ├── NetworkStatusBanner
 ├── Route Viewport (children: /dashboard, /dashboard/autopilot, /dashboard/workforce, /dashboard/connect, /dashboard/settings)
 ├── Lazy Modals (IntegrationModal, CreateWorkflowWizard)
 └── Single <AutopilotAssistant scope="workspace" activeContext={...} />
```
- **Exception:** `/dashboard/sales` stays isolated behind restricted Sales Ops authorization (does NOT leak into ordinary customer sidebar).
- **`src/proxy.ts`:** Add `/dashboard/:path*` to `matcher` so `x-correlation-id` and `X-Robots-Tag: noindex, nofollow, noarchive` apply uniformly across every authenticated workspace route.

## 2. Zero-Reload Workspace Context & Lifecycle (`M05`)
Currently `src/app/dashboard/page.tsx:77,92` calls `window.location.reload()` and fires `/api/team/workspaces` separately from `/api/entitlements` and store fetches.
- **Target `WorkspaceContextProvider`:**
  1. Single initial boot read (session + active workspace + workspace list + role + entitlements via `/api/team/workspaces` + `/api/entitlements` — reused by sidebar, topbar, pages, and `PermissionGate` so **zero duplicate entitlement fetches** occur!).
  2. Monotonic `workspaceGeneration` ref + shared `AbortController` per active `organizationId`.
  3. On workspace switch (`POST /api/team/workspaces { action: 'select' }`):
     - Abort all in-flight module requests.
     - Increment `workspaceGeneration` (stale responses silently dropped).
     - Reset **every** tenant-scoped Zustand store (`dashboardStore`, `crmStore`, `calendarStore`, `orderStore`, `taskStore`, `knowledgeStore`, `agentStore`, `workflowStore`, `billingStore`, `voiceStore`).
     - Cleanly unsubscribe old `inbox_changes:${prevOrgId}` Realtime channel and bind `inbox_changes:${newOrgId}` (Phase 5.1 pattern preserved).
     - Refresh entitlements once (`starx:entitlements-refresh`).
  4. Consistent formatting helpers: `formatWorkspaceDate(iso, tz)`, `formatWorkspaceCurrency(amount, currency)` (eliminating hardcoded `€` in `/api/search/route.ts:241`).

## 3. State & Data Mutation Boundaries
- **Strict Server-Only Writes:** Eliminate ALL 11 remaining direct browser `supabase.from(...)` writes:
  - `onboardingStore.ts` (7 writes → `POST /api/onboarding` actions)
  - `authStore.ts` (3 writes → `POST/PATCH /api/workflows`, server execution logs)
  - `agentStore.ts` (1 write → `DELETE /api/agents/[id]/memories`)
- **Strict Org-Scoped Realtime:** Replace unscoped `supabase.channel('public:execution_logs')` (`authStore.ts:1330`) with org-filtered channel (`organization_id=eq.${orgId}`) or remove if covered by API fetch on mount.

## 4. Overview Aggregation (BFF) Pattern
Consolidate `OverviewSection.tsx`'s ~10 independent fetches into one lightweight server endpoint (or extend `/api/sxie/overview`) returning bounded, workspace-scoped aggregates in parallel server-side using existing Phase 5.1 RPCs (`get_organization_entitlements_snapshot`, `get_sxie_workspace_anomaly_counts`) with explicit per-section `status: 'ok' | 'unavailable' | 'stale'` flags.

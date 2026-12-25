# Component Inventory (UI Primitives, Dashboard Chrome & Screens)

## 1. Shared UI Primitives (`src/components/ui/`, 33 Files, 31 Barrel Exports)
- **Ready / Reusable As-Is:** `GlassButton` *(fix L67 `ring-offset-black`)*, `GlassCard`, `GlassDropdown`, `GlassModal` *(strong: portal, focus trap, return focus, `90dvh`, safe-area)*, `GlassPanel`, `GlassInput` (+ `GlassTextarea`), `GlassSkeleton`, `LoadingState`, `EmptyState`, `ErrorState`, `SuccessState`, `CopyButton`, `PermissionGate`, `NetworkStatusBanner`, `ResponsiveDataTable`, `PageTransition`, `ScrollReveal`, `AnimatedSection`, `AnimatedText`, `AnimatedStatsCard`, `SpatialPrimitives` (`SolidSurface`, `StatusIndicator`, `Timeline`, `ConversationBubble`, `DeviceFrame`, `Breadcrumbs`, `Pagination`), `VisitorWelcomeOverlay`.
- **Light-Mode Token Drift (fix in M03):** `GlassChip`, `GlassToggle`, `GlassSwitch`, `GlassSegmentedControl`, `GlassSlider`, `GlassTooltip`, `AnimatedTabs`, `OTPInput`, `ToastViewport`.
- **Accessibility Fixes Required (M03/M23):**
  - `GlassSheet.tsx`: add portal, `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap, and focus restoration.
  - `GlassTooltip.tsx`: add `aria-describedby` linking + Escape key dismissal.
- **No `src/components/providers/` folder:** Providers live in `ClientShell.tsx` (`MotionConfig`, `MotionProvider`, `CursorProvider`, `DemoBusinessProvider`). Add dedicated `WorkspaceContextProvider` under `src/components/workspace/` (NOT modifying public marketing `ClientShell` unnecessarily!).

## 2. Dashboard Shell & Shared Components (`src/components/dashboard/`, 26 Files)
| Component | LOC | Role | Phase 6 Action |
|---|---:|---|---|
| `DashboardSidebar.tsx` | 284 | Nav config wrapper over `ConsoleSidebar` | Refactor into shared `app/dashboard/layout.tsx`, integrate workspace switcher, wire `isReadOnly`/role/entitlement gating, remove hardcoded `"Receptionist live"` & eager Sales Ops probe |
| `DashboardTopBar.tsx` | 295 | Section header + theme + search + logout | Add breadcrumbs, `NotificationBell` popover, approvals badge, AI Assistant trigger, Profile menu |
| `DashboardNotifications.tsx` | 209 | Currently Overview-only banner strip | Extract reusable bell/popover fed by unified `/api/notifications` |
| `KPIGrid.tsx` | 136 | 4 stat cards (20ms counter animation) | Replace w/ real Overview BFF fields, distinguish zero vs unavailable vs stale |
| `WelcomeHeader.tsx` | 43 | Greeting & shortcuts | Connect workspace TZ & active user role |
| `SmartSetupChecklist.tsx` | 204 | Setup progress | Reuse persisted onboarding state |
| `WorkspaceIntelligencePanel.tsx` | 256 | SXIE insights, proposals, approvals | Add direct links to `/dashboard/autopilot` & Knowledge Conflicts |
| `ExecutionChart.tsx` / `ChannelDistribution.tsx` / `ChartShell.tsx` / `ChartTooltip.tsx` | 440 | Charts | Keep `tabular-nums`, add light-mode token parity + empty states |
| `ActivityFeed.tsx` | 309 | Activity ledger | Link rows to target entity IDs |
| `ChannelHealth.tsx` / `ChannelGrid.tsx` | 535 | Integration states | Reflect exact 7-axis health model + Meta pending badge |
| `ConversationList.tsx` / `ConversationThread.tsx` / `ConversationEmpty.tsx` | 1,235 | Unified Inbox UI | Audit attachments, retry/error states, AI draft insertion, decompose `ConversationThread` only if touched |
| `CustomerProfile.tsx` | 355 | Side panel | Link appointments, orders, tasks, consent flags |
| `AIChatTester.tsx` / `AIConfigPanel.tsx` | 697 | Playground / config | Preserve, align tokens |
| `BillingMarketplacePanel.tsx` | 564 | Plans & add-ons | Verify exact canonical `$19/$29/$59/$99` + add-on prices |
| `CreateWorkflowWizard.tsx` / `WorkflowCard.tsx` / `ExecutionConsole.tsx` / `QuickActions.tsx` / `SmartNudge.tsx` | 888 | Workflow/action helpers | Connect QuickActions to Workspace context & entitlements |

## 3. Dashboard Screens (`src/screens/dashboard/`, 20 Files) & Decomposition Candidates
- **Very Large Monoliths (>1,000 LOC — incremental extraction only when modifying, NO speculative rewrites!):**
  - `SettingsSection.tsx` (2,769 LOC) — fix `eu-central-1` literal; split tabs cleanly only where needed in M21.
  - `AgentsSection.tsx` (1,776 LOC) — integrate cleanly inside unified Workforce view (M14).
  - `SalesOpsSection.tsx` (1,613 LOC) — keep restricted/internal.
  - `CrmSection.tsx` (1,385 LOC) — link cross-module drawers (M10).
  - `KnowledgeSection.tsx` (1,227 LOC) — link learning proposals & gaps (M06/M07).
  - `app/dashboard/autopilot/page.tsx` (1,193 LOC) — adopt shared shell (M04/M15).
  - `WorkflowEditor.tsx` (1,037 LOC) — preserve; ensure server mutations only.
  - `BusinessOSSection.tsx` (1,031 LOC) — evaluate consolidation with `/dashboard/autopilot` (D-602).
  - `ConversationThread.tsx` (1,019 LOC) — preserve Phase 5.1 visibility-guarded presence ping.

## 4. Other Key Chrome Components
- `src/components/CommandCenter.tsx` (383 LOC): `⌘K` palette — expand `QUICK_NAV_ITEMS`, wire entity-ID deep links, workspace currency.
- `src/components/autopilot/AutopilotAssistant.tsx` (343 LOC): global assistant drawer — pass structured `activeContext` (module + selected record), fix double mount on `/command/autopilot`.
- `src/components/MobileFloatingNavigation.tsx`: **must** remove hardcoded `"EU-Central"` / `"100% SLA"` (`L667`), `"10:30"` (`L176`), local fake state, and sync to real `DashboardSidebar` destinations & live unread counts.

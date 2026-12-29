# M00 Current State Audit (Repository Evidence)

> Inspected locally on `2026-12-23` at `main` = `47c01f5` (live `origin/main` = `0058e54`). Zero network/production queries executed.

## 1. Key Structural Defects Identified
1. **Fragmented Customer Shell (No `src/app/dashboard/layout.tsx`):**
   - `DashboardLayout` (`src/screens/dashboard/DashboardLayout.tsx`, 207 LOC) renders **only** inside `src/app/dashboard/page.tsx`.
   - `/dashboard/autopilot` (1,193 LOC), `/dashboard/workforce` (794 LOC), `/dashboard/connect` (362 LOC), `/dashboard/settings` (24 LOC redirect), and `/dashboard/sales` (109 LOC) sit **outside** the persistent sidebar, top bar, workspace switcher, and theme toggle.
   - `DashboardSidebar.tsx:255-266` uses `router.push(...)` for Autopilot, Workforce V1, and StarX Connect, ejecting users from the main shell.
2. **Workspace Switcher Placement & Hard Reload:**
   - `src/app/dashboard/page.tsx:98-152` renders a bare `<select>` banner **above** `<DashboardLayout>`, NOT inside the sidebar/header.
   - Switching or creating a workspace triggers `window.location.reload()` (`src/app/dashboard/page.tsx:77,92`).
3. **Overlapping / Confusing AI Navigation & Stale Badges:**
   - Sidebar lists BOTH `AI Workforce` (`section=agents`, `AgentsSection.tsx` 1,776 LOC) AND `Workforce V1` (`/dashboard/workforce`, 794 LOC), alongside `Business OS` (`section=os`, 1,031 LOC), `Autopilot` (`/dashboard/autopilot`, 1,193 LOC), `AI Playground` (`section=playground`), and `Voice AI` (`section=voice`, 902 LOC — simulation timers at L79 & L177!).
   - `DashboardSidebar.tsx:239` computes `isReadOnly` from `useEntitlements()` but never uses it; no module visibility reflects roles/entitlements.
   - `DashboardSidebar.tsx:274-279` hardcodes `"Receptionist live"` and `isHealthy: true`.
   - `DashboardSidebar.tsx:46` fires `fetch('/api/sales/v1/capabilities?probe=1')` on every customer sidebar mount.
4. **Hardcoded Wrong Region / Stale Status Copy:**
   - `src/components/MobileFloatingNavigation.tsx:667`: `"Live DB Node (Supabase EU-Central)"` / `"100% SLA"` (actual: `ap-northeast-1` Tokyo / Vercel `hnd1`). Also L176 hardcodes badge `"10:30"`, L190 lists `"Voice AI"`, and local state backs `isAutoPilotActive`/`isPlayingAudio`.
   - `src/screens/dashboard/SettingsSection.tsx:2169`: `<span className="font-mono text-[11px] text-ink">eu-central-1</span>`.
   - `src/app/dashboard/connect/page.tsx:40-46`: ALL 7 platform cards say stale `"Ready for M27"` / `"Package Validated"` (M27 already deployed; ChatGPT official plugin publication postponed).
5. **Remaining Direct Browser `supabase.from` Mutations & Unscoped Realtime:**
   - `src/store/onboardingStore.ts`: **7 direct mutations** (`L280, L312, L341, L370, L401` `onboarding_progress` upsert; `L416` `profiles` update; `L417` `onboarding_progress` upsert).
   - `src/store/authStore.ts`: **3 direct mutations** (`L1254` `workflows` insert; `L1292` `workflows` update; `L1410` `execution_logs` insert) + **unscoped Realtime channel** `supabase.channel('public:execution_logs')` at `L1330`!
   - `src/store/agentStore.ts`: **1 direct mutation** (`L228` `agent_memories` delete).
   - *(Note: `dashboardStore.ts` is already clean post-Phase 5.1 — org-scoped `inbox_changes:${orgId}`, `350ms` debounce, adaptive 10s/30s poll, zero direct mutations.)*
6. **Global Notification Center Gap:**
   - `DashboardNotifications.tsx` (209 LOC) is mounted **only inside `OverviewSection.tsx:43`**, NOT in `DashboardTopBar.tsx`.
   - No unified customer `/api/notifications` web route exists (fragmented across `/api/autopilot/notifications` and `/api/mobile/v1/notifications/*`).
7. **Overview Fan-Out (`OverviewSection.tsx`):**
   - Renders 10 sub-panels with independent client fetches (`fetchLeads`, `fetchSequences`, `KPIGrid`, `ExecutionChart`, `ChannelDistribution`, `ActivityFeed`, `ChannelHealth`, `SmartSetupChecklist`, `WorkspaceIntelligencePanel`, `DashboardNotifications`) despite `/api/sxie/overview` and `/api/mobile/v1/dashboard/summary` already existing.
8. **Global Search & Command Palette Gaps (`src/app/api/search/route.ts` + `CommandCenter.tsx`):**
   - Deep links omit entity IDs for `knowledge`, `agents`, `appointments`, `tasks`, and `orders` (`L188, L199, L221, L232, L243`).
   - Hardcoded `€` currency in order subtitle (`src/app/api/search/route.ts:241`).
   - `ILIKE '%term%'` leading-wildcard scans across 8 tables in parallel (no trigram index evidence yet locally).
   - `QUICK_NAV_ITEMS` in `CommandCenter.tsx:66-80` omits Autopilot, Workforce V1, StarX Connect, Business OS, and Team.
9. **Double `<AutopilotAssistant>` Mount on `/command/autopilot`:**
   - Mounted in both `src/components/command/CommandShell.tsx` and `src/app/command/autopilot/page.tsx` (outside customer scope, noted for awareness).
10. **Design System / CSS Cascade & Light-Mode Drift:**
    - `tailwind.config.ts` absent (Tailwind v4 CSS-first).
    - **9 font families** loaded globally in `src/app/layout.tsx` (no `Geist` sans — `Geist` only loads in `src/app/command/layout.tsx`).
    - `.glass-panel` defined 3 times (`globals.css:261`, `globals.css:1868`, `spatial-glass.css:158` wins last); `.glass-card` and `.glass-hero` redefined twice in `globals.css` (with `!important` on `.glass-card`).
    - `globals.css:1931-1938` globally clamps Tailwind `.backdrop-blur-*` utilities to `3px–8px`.
    - Light-mode hardcoded dark classes (`text-white`, `text-zinc-400`, `bg-[#060f0c]/94`, `bg-[#09120f]/95`, `bg-white/[0.04]`, `focus-visible:ring-offset-black`) persist across `GlassChip`, `GlassToggle`, `GlassSwitch`, `GlassSegmentedControl`, `GlassSlider`, `GlassTooltip`, `AnimatedTabs`, `OTPInput`, `ToastViewport`, `MobileFloatingNavigation`.
    - `scripts/audit-design-consistency.ts` skips `src/styles/**` and misses `#060f0c`, `#09120f`, `#0c2419`, `#0a1c15`.
11. **Accessibility Gaps:**
    - `GlassSheet.tsx`: lacks `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap, focus return, portal.
    - `GlassTooltip.tsx`: lacks `aria-describedby` and Escape dismissal.
12. **Stale Metadata & Docs Drift:**
    - `docs/development/execution-state.json` has stale `.state` strings on `phase51ResourceEfficiencyCheckpoint` and `starxAgenticWorkforceV1Checkpoint`.
    - `src/lib/entitlements/rateLimiter.ts` is an in-memory per-isolate `Map` despite its `"Distributed"` header comment.
    - `SettingsSection.tsx` is a `2,769 LOC` monolith; `AgentsSection.tsx` (`1,776 LOC`), `SalesOpsSection.tsx` (`1,613 LOC`), `CrmSection.tsx` (`1,385 LOC`), `KnowledgeSection.tsx` (`1,227 LOC`), `autopilot/page.tsx` (`1,193 LOC`), `WorkflowEditor.tsx` (`1,037 LOC`), `BusinessOSSection.tsx` (`1,031 LOC`), `ConversationThread.tsx` (`1,019 LOC`).

## 2. Strong Reusable Foundations to Preserve
- All 17 Zustand stores (`crmStore`, `billingStore`, `dashboardStore`, `knowledgeStore`, `orderStore`, `taskStore`, `calendarStore`, `workflowStore`, `uiStore`, `toastStore`) — zero direct browser mutations in 14 of 17.
- Phase 5.1 atomic RPCs wired in 8 production files (`enforceEntitlement.ts`, `authContext.ts`, `sxieWorker.ts`, `proactiveInsightsEngine.ts`, `proactiveEngine.ts`, `process-jobs/route.ts`).
- `npm run test:schema` CI gate covering 25 canonical tables & 17 RPCs.
- 31 barrel-exported UI primitives in `src/components/ui/index.ts` including `GlassModal` (full focus trap + safe-area), `ResponsiveDataTable`, `OTPInput`, `ToastViewport`, `PermissionGate`, `SpatialPrimitives`.
- `<MotionConfig reducedMotion="user">` + `prefers-reduced-transparency` / `prefers-contrast` / `forced-colors` media rules.
- Full backend engines across **257 API routes** (`src/app/api/`).

# Business OS Overview Specification (M06)

## 1. Objective
Replace `OverviewSection.tsx`'s fragmented ~10-request mount fan-out with a fast, actionable, honest executive workspace cockpit powered by real data.

## 2. Information Blocks & Data Sources
| Block | Metrics / Items | Primary Source | Drill-Down Destination |
|---|---|---|---|
| **Attention Strip** | Unread inbox threads, pending approvals, failed automations, degraded integrations | BFF aggregate | `/dashboard?section=conversations`, `/dashboard/autopilot?tab=approvals`, `/dashboard?section=channels` |
| **Setup Readiness** | Incomplete onboarding steps (hidden when 100% done) | `onboarding_progress` + channel/KB checks | `/setup/*` or target section |
| **KPI Row (4–6 cards)** | New leads, active conversations, unread messages, upcoming appointments, pending tasks, orders | BFF (`count` exact, bounded range) | Corresponding CRM/Inbox/Calendar/Tasks/Orders section |
| **AI & Automation Pulse** | Workforce runs, active workflows, approval queue, recent outcomes | `/api/autopilot/*`, `sxie_action_executions` | `/dashboard/workforce`, `/dashboard/autopilot`, `/dashboard?section=workflows` |
| **Actionable Insights** | Top open `workspace_insights` + recurring `workspace_knowledge_gaps` | `WorkspaceIntelligencePanel` | Knowledge / CRM / Inbox |
| **Usage & Plan Card** | AI credits used vs limit, team seats, workspaces, trial days remaining | `useEntitlements()` (shared context — zero extra call!) | `/dashboard?section=settings` (Billing tab) |
| **Integration Health** | Live status counts across 7-axis model | Existing health service (cached briefly per session) | `/dashboard?section=channels` |
| **Recent Activity** | Deduplicated workspace events with entity links | `audit_logs` / `activity` bounded (`limit 20`) | Target entity deep link |

## 3. Honest Data State Contract (Per Block)
Every block returns `{ status: 'ok' | 'unavailable' | 'stale' | 'empty', asOf: string, data: ... }`:
- **Loading:** `GlassSkeleton` matching final geometry (zero layout shift).
- **Zero / Empty:** Explicit `"0 unread conversations"` or `EmptyState` with 1 primary action.
- **Unavailable:** Explicit `"Temporarily unavailable"` + Retry — **NEVER substitute `0`**!
- **Stale:** Subtle `"Updated Xm ago"` timestamp + manual Refresh button.

## 4. `BusinessOSSection.tsx` (1,031 LOC) Resolution
Evaluate during M06/M15: keep `BusinessOSSection` goals/operating loop accessible inside **`/dashboard/autopilot`** (unified autonomy/goals hub) and redirect `?section=os` cleanly to `/dashboard/autopilot?tab=objectives` (or embed inside Overview tabs) so customers do not see two competing "Operating System" pages! (See `DECISION_LOG.md` D-602.)

# Information Architecture & Navigation Unification

## 1. Guiding Principles
- **One Customer Shell:** Every `/dashboard/**` route renders inside `src/app/dashboard/layout.tsx` (single sidebar, top bar, workspace switcher, notification center, global search, AI assistant entry, mobile nav).
- **Zero Duplicate Concepts:** Collapse overlapping AI/workforce labels so operators know instantly where to click.
- **Role & Entitlement Aware:** Show upgrade/locked states cleanly via `PermissionGate` without leaking platform-admin controls.
- **URL Compatibility:** Preserve ALL existing `?section=...` query params and `/dashboard/{autopilot,workforce,connect,settings}` paths (deep-linkable, bookmarkable, zero broken links).

## 2. Proposed Customer Navigation Structure (5 Groups, 14 Primary Destinations)
| Group | Label | Canonical Route | Absorbs / Notes |
|---|---|---|---|
| **Home** | Overview | `/dashboard?section=overview` | Business OS Overview BFF, Smart Setup, Insights, Approvals summary |
| **Home** | Unified Inbox | `/dashboard?section=conversations` | Live unread badge (real DB count) |
| **Customers** | CRM & Leads | `/dashboard?section=crm` | Sub-tabs: Pipeline, Directory, Lead Finder, Sequences, Revenue |
| **Customers** | Calendar | `/dashboard?section=calendar` | Appointments, Availability, Google/Outlook sync, No-show recovery |
| **Customers** | Orders | `/dashboard?section=orders` | Orders, status transitions, linked customer/conversation |
| **Customers** | Tasks | `/dashboard?section=tasks` | Board/list, due dates, `assignee_id`, linked leads |
| **AI & Automation** | Workforce | `/dashboard/workforce` | **Unifies** `AgentsSection` (`section=agents` renders/links here seamlessly) + employees, teams, builder, tasks, runs, grandfathered agents |
| **AI & Automation** | Autopilot | `/dashboard/autopilot` | **Unifies** `BusinessOSSection` goals/loop + L1–L5 autonomy, approvals badge, quotes, impact, memory |
| **AI & Automation** | Knowledge | `/dashboard?section=knowledge` | Sources, conflicts, knowledge gaps, learning proposals |
| **AI & Automation** | Automations | `/dashboard?section=workflows` | Workflows, builder, templates, recovery, consent enforcement |
| **AI & Automation** | AI Sandbox | `/dashboard?section=playground` | Prompt/tone testing (Voice simulator clearly tagged `Preview` inside or gated!) |
| **Connect & Data** | Analytics | `/dashboard?section=analytics` | Volume, conversion, hours saved, usage vs quota |
| **Connect & Data** | Integrations | `/dashboard?section=channels` | 9 customer integrations w/ 7-axis health + Meta pending badges |
| **Connect & Data** | StarX Connect | `/dashboard/connect` | External AI clients, OAuth grants, API keys, usage, docs link |
| **Workspace** | Team | `/dashboard?section=team` | Invitations, roles, seat limits |
| **Workspace** | Settings & Billing | `/dashboard?section=settings` | Workspace profile, TZ/currency, Creem plan/add-ons, security/passkeys, GDPR, waivers |

### Explicitly Excluded / Separated from Standard Customer Nav
- **StarX Command (`/command/**`) & `/admin/**`:** Strictly separate layout (`src/app/command/layout.tsx`) and authorization. Never linked inside customer nav (even for founder accounts — founder switches explicitly outside the customer shell).
- **Sales Ops (`/dashboard/sales`):** Do **not** probe `/api/sales/v1/capabilities?probe=1` on every ordinary customer sidebar mount! Gate cleanly via user/org capability claim from workspace session/context so non-sales customers make zero unnecessary requests.
- **Voice AI (`section=voice`):** Keep route accessible as `Preview / Simulation` (banner clearly states simulated audio/calls — zero live PSTN claims) rather than prominent primary nav item until real telephony ships.

## 3. Global Header & Utility Bar (`DashboardTopBar`)
1. Left: Breadcrumb (`Workspace / Section / Record`) + concise title & subtitle.
2. Center/Right: `⌘K` Search trigger → Notification Bell (live unread count + dropdown w/ Approvals tab) → Pending Approvals pill (when >0) → Ask StarX AI button → Theme switcher (`Dark / Light / System`) → Profile Menu (name, role, plan badge, Settings, Billing, Security, Sign out).
3. Integrated Workspace Switcher at top of `ConsoleSidebar` (and compact pill on mobile header) — **replaces** the external banner strip in `src/app/dashboard/page.tsx:99`.

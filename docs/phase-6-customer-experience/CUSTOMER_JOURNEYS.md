# Customer Journeys & End-to-End Business Scenarios

## 1. Core Platform Journeys
1. **New User Onboarding:** `/signup` → `/setup/welcome` → workspace creation (idempotent, single trial) → business info & industry → optional channel (Web Chat / Email live; Meta flagged `Pending external approval`) → optional Google/Outlook Calendar → initial knowledge FAQ → AI receptionist/workforce starter → first simulated workflow → `/dashboard`.
2. **Returning Operator Daily Flow:** `/login` → `/dashboard` (Overview BFF loads in 1–2 requests, shows unread inbox count, pending approvals, upcoming appointments, stale leads, open knowledge gaps, usage vs quota) → drill straight to `/dashboard?section=conversations&conversationId=...` or `/dashboard/autopilot?tab=approvals`.
3. **Workspace Switching (Multi-Workspace Growth/Pro):** Integrated switcher in sidebar/topbar → `POST /api/team/workspaces { action: 'select' }` → **zero `window.location.reload()`**; cancels in-flight requests, clears tenant-scoped caches, rebinds `inbox_changes:${orgId}` Realtime channel, refreshes `useEntitlements()`.
4. **Approval-Gated AI Operation:** Operator asks `AutopilotAssistant` *"Follow up with leads untouched for 7 days"* → Assistant returns structured `plan` / `approval_required` card (distinct from completed!) → operator approves in-drawer or `/dashboard/autopilot` → executes through Unified Tool Gateway → updates receipt & activity feed with verified outcome or visible recovery action.
5. **External AI Connection (StarX Connect):** Owner opens `/dashboard/connect` → generates workspace API key or authorizes OAuth 2.1 client via `/oauth/consent` → copies MCP config snippet (honest compatibility label) → audits calls & revokes instantly if needed.

## 2. Five Required Business Scenarios (M25 Acceptance)
| # | Vertical | End-to-End Scenario Flow | Key Modules Exercised |
|---|---|---|---|
| 1 | **Dental Clinic** | Inbound web-chat booking ask → AI receptionist checks Google/Outlook availability → creates lead + atomic appointment (`book_appointment_atomic`) → follow-up task auto-created → human approval on reminder/change → no-show recovery check. | Inbox, Knowledge, Workforce, Calendar, CRM, Tasks, Autopilot |
| 2 | **Fabrication Business** | Inbound RFQ email → lead qualification → quotation draft via Autopilot (`/api/autopilot/quotations`) → owner approval → task assigned to estimator (`owner_id`) → status tracked in CRM pipeline. | Inbox (Email), CRM, Autopilot, Tasks, Orders |
| 3 | **Coaching Business** | Recurring FAQ question hits knowledge gap (`workspace_knowledge_gaps`) → `learning.evaluate` proposes FAQ update → owner approves → published to KB → next inquiry captures lead + books discovery call. | Knowledge, SXIE Learning, Web Chat, CRM, Calendar |
| 4 | **Restaurant** | Web-chat menu/catering inquiry → customer record created/deduped → order placed (`orders` state transition) → follow-up note & receipt link → unread badge clears via server `PATCH /api/conversations/[id]`. | Web Chat, Inbox, CRM, Orders, Notifications |
| 5 | **Service Business** | Multi-member workspace (owner + staff) → WhatsApp/Email thread handoff to human → calendar reschedule conflict caught → AI specialist paused/resumed → team role restriction blocks billing/delete for `staff`/`viewer`. | Team RBAC, Multi-Workspace, Inbox Handoff, Calendar, Workforce, Billing |

## 3. Eight Required Cross-Module Flows (M13)
1. Conversation → Lead (link existing or create deduped lead)
2. Lead → Appointment (prefill customer, atomic slot reservation)
3. Appointment → Follow-up Task (linked `lead_id`, due date, assignee)
4. Customer → Order (linked `lead_id`, canonical currency & statuses)
5. Conversation → Human Handoff (`control_mode: 'human'`, `handoff_reason`, clears AI loop)
6. AI Recommendation → Approved Action (gateway receipt, idempotency key)
7. Failed Action → Visible Recovery State (retry / edit / escalate — never fake success)
8. Customer Consent Change → Automation Enforcement (`outreach_opt_out` / suppression stops sequence immediately)

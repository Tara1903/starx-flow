# Integration Map — Cross-Module & External Providers

## 1. Internal Module Link Graph (Canonical Foreign Keys)
| Source | Target | Canonical Key | Current Status | Phase 6 Action |
|---|---|---|---|---|
| Conversation | Lead | `conversations.lead_id → leads.id` | Partial | Add 1-click "Link/Create Lead" in `ConversationThread` & `CustomerProfile` |
| Lead | Appointment | `appointments.lead_id → leads.id` | Partial | Add "Book Appointment" CTA prefilled from lead profile |
| Appointment | Follow-up Task | `tasks.lead_id → leads.id` | Partial | Offer 1-click "Create follow-up task" on appointment drawer |
| Lead / Customer | Order | `orders.lead_id → leads.id` | Partial | Display linked orders on `CustomerProfile` & CRM drawer |
| Lead | Owner (Staff) | `leads.owner_id` *(NOT `assigned_to`!)* | Fixed (Phase 5.1) | Enforced by `npm run test:schema` |
| Conversation | Assignee | `conversations.assigned_to` | Active | Keep server-validated via `PATCH /api/conversations/[id]` |
| Task | Assignee | `tasks.assignee_id` | Active | Link to team directory |
| Knowledge Gap | Learning Proposal → KB Doc | `workspace_knowledge_gaps` → `learning_proposals` → `knowledge_documents` | Fixed (`learning.evaluate`) | Surface review button inside Overview & Knowledge |
| Assistant Proposal | Tool Gateway Receipt | `sxie_action_executions` + idempotency key | Active | Deep link receipts to `/dashboard/autopilot?tab=executions` |
| Lead Consent | Outreach Sequences | `leads.outreach_opt_out`, `suppressed_at`, `contactability` | Active backend | Surface explicit suppression badge & stop-enforcement confirmation in CRM/Workflows |

## 2. External Channel & Provider Status (Honest 7-Axis Taxonomy)
States: `Connected` | `Disconnected` | `Authorization required` | `Configuration required` | `Degraded` | `Unavailable` | `Pending external approval`.

| Channel / Provider | Category | Implementation Status | Customer Exposure Rules |
|---|---|---|---|
| **Web Chat** (`/widget.js`, `/chat`) | Messaging | Implemented & Live | Available on all plans incl. `single_platform` |
| **Email** (Resend / inbound webhook) | Messaging | Implemented & Live | Available on all plans incl. `single_platform` |
| **WhatsApp Cloud API** | Messaging | Code built; **Meta App Review pending** | Show `Pending external approval` (do NOT allow public activation!) |
| **Instagram DM** | Messaging | Code built; **Meta App Review pending** | Show `Pending external approval` |
| **Facebook Messenger** | Messaging | Code built; **Meta App Review pending** | Show `Pending external approval` |
| **Google Calendar** | Calendar | Visually verified in prior backend phase | Optional during onboarding; verify sync state in M11 |
| **Microsoft Outlook Calendar** | Calendar | Visually verified in prior backend phase | Optional during onboarding; verify sync state in M11 |
| **Creem Billing** | Payments / MoR | Live billing + test sandbox verified | Canonical plans/add-ons; never expose platform keys |
| **Voice / Telephony** | Voice | **Simulation only** (`VoiceSection.tsx`) | Tag clearly as `Preview / Simulation` |
| **StarX Connect (MCP / OAuth 2.1)** | External AI | Live controlled prod (`9.3/10`) | Official ChatGPT plugin publication postponed; update stale `"Ready for M27"` labels |
| **NVIDIA / Gemini AI** | Inference | Live routed via server | Platform-managed keys; never shown to customers |

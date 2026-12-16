# StarX Flow — Neural Capability Content Specification

Unique content, interactive visual roles, operational workflows, honest boundaries, and CTA destinations for all 11 interactive regions of the Hero Neural Explorer (`src/components/blueprint/neuralExplorerCatalog.ts` & `src/components/blueprint/NeuralDetailPanel.tsx`).

---

## Global Explorer Stage Copy

- **Kicker:** `Inside the system`
- **Heading:** `Everything connected.`
- **Subheading:** `Inspect any operational node in the StarX Flow core—from live customer intake and industry knowledge to scheduling, tasks, and human takeover.`
- **Hint:** `Select any 3D region or numbered capability below to inspect how the workspace operates.`

---

## All 11 Junction Specifications

| # | Junction ID | Eyebrow | Title | Unique Narrative & Focus | Diagram / Variant | Truth Boundary Note | Primary CTA |
|---|---|---|---|---|---|---|---|
| 01 | `core` | `Multi-Tenant Intelligence Core` | `StarX Intelligence Core` | Connects inbound customer channels, industry presets (`19 categories / 153 types`), scheduling locks, and operator overrides inside one organization-isolated workspace. | `orchestration-hub` (Central execution topology SVG) | Strict workspace & PostgreSQL RLS isolation per tenant; Gemini primary + NVIDIA fallback inference. | `Explore platform overview` -> `/product` |
| 02 | `ai-workforce` | `Specialist Agents & Playground` | `AI Workforce` | Deploy role-scoped AI assistants with customizable personality tones, automatic multilingual detection, tool allowlists, and step caps—plus an isolated AI Playground (`simulationOnly`). | `ai-pipeline` (Decision & verification cascade) | Playground runs sandboxed without customer dispatch; live messaging requires active workspace credits. | `Explore AI workforce` -> `/ai-agents` |
| 03 | `channels` | `Verified Intake Routing` | `Communication Channels` | Unifies Website Chat Widget (`/widget.js`) and verified DNS Business Email (Resend) today, while preserving clean architecture for Meta channels awaiting App Review. | `channel-matrix` (Verified intake routing list) | **Web Chat & Verified Email:** Available now. **WhatsApp Cloud API, Instagram Direct & Messenger:** Subject to Meta App Review. **SMS / PSTN Voice:** Deferred. | `Inspect channel readiness` -> `/integrations` |
| 04 | `conversations` | `Unified Thread Queue` | `Conversations & Summaries` | Collects inbound threads alongside AI conversation summaries, context-aware smart reply drafts, and real-time operator presence across desktop and Android. | `inbox-stream` (Live thread triage & continuity) | Automated replies pause the moment a human operator intervenes in any active thread. | `See Unified Inbox` -> `/ai-customer-support` |
| 05 | `crm-leads` | `Pipeline, Dedupe & Lead Finder` | `CRM & Leads` | Organizes prospects across stages, flags duplicate contacts for merge, detects stale leads automatically, saves filter views, and imports targeted prospects via Lead Finder. | `crm-records` (Deduplicated contact ledger) | Every lead record is scoped strictly to workspace membership via RLS. | `Explore CRM & pipelines` -> `/features#customers` |
| 06 | `calendar` | `Google & Outlook Availability Sync` | `Calendar & Bookings` | Checks working hours, buffer times, and synced Google or Outlook calendars in real time before confirming slots inside a public `/book/[orgId]` or conversational flow. | `booking-flow` (Conflict-locked calendar resolution) | Google Calendar `calendar.events` approved under Limited Use; Outlook OAuth configurable per tenant. | `View calendar sync` -> `/integrations#calendars` |
| 07 | `orders-tasks` | `Fulfillment & Follow-Through` | `Orders & Tasks` | Links customer orders, non-clinical service intake records, and staff follow-up tasks directly to conversation threads and CRM contacts. | `task-board` (Commitment fulfillment columns) | Order tracking manages fulfillment status; customer booking deposits and retail POS remain deferred. | `Inspect workspace modules` -> `/features` |
| 08 | `workflows` | `Industry Automation & Recovery` | `Workflow Automation` | Runs prebuilt industry automation templates, delayed follow-up sequences, and failure recovery retries triggered by bookings, inquiries, and CRM stage changes. | `rule-builder` (Trigger -> condition -> action flow) | Executions and outbound actions respect monthly workspace plan quotas and opt-out rules. | `Explore automations` -> `/business-workflow-automation` |
| 09 | `human-team` | `Presence & One-Click Override` | `Human Takeover` | Gives owners and receptionists instant override over any conversation: pause AI replies, write internal staff notes, or assign leads without losing conversation context. | `handoff-timeline` (Context-preserving operator takeover) | Staff manual takeover halts automated agent responses immediately across Web and Android. | `See human handoff` -> `/how-it-works` |
| 10 | `knowledge` | `Website Extraction & Gap Detection` | `Knowledge Base` | Grounds AI replies in uploaded files, FAQ entries, website-extracted pages, industry recommendations (`19 categories / 153 types`), and surfaced knowledge gaps. | `knowledge-grounding` (Document & website source boundary) | Uncovered questions trigger gap alerts for staff review instead of fabricated answers. | `Learn about knowledge sync` -> `/features#ai` |
| 11 | `analytics` | `Activity Traces & Usage Telemetry` | `Analytics & AI Activity` | Provides transparent execution logs for every AI turn, tool call, latency trace, conversation resolution signal, and monthly AI credit consumption. | `telemetry-grid` (Operational trace & visibility) | Telemetry reflects actual logged workspace events and credit ledger records without hidden overages. | `Inspect plans & quotas` -> `/pricing` |

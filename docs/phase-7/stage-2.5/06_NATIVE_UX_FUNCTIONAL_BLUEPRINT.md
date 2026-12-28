# StarX Flow Phase 7, Stage 2.5 — Native UX Functional Blueprint

Preserves **StarX Liquid V3.1** (Frosted default, Transparency 100%, Thickness 57%, Refraction 70%, Reflection 35%, Depth 75%, Liquid Morph 85%, Speed 65%, Elasticity 25%, 8 themes, 6 accents, 6 AI Core identities with `PRISM` default, 13 exact device categories). Zero Electron/WebView substitutes.

## Flagship Screen Upgrades

1. **StarX Intelligence Studio (`PLAYGROUND`):**
   - **Desktop 2-pane workspace:** Left persistent **Conversation History & Search** rail (filterable, deletable/archived via `/api/autopilot/conversations`) + Right living Studio stage (`PRISM` Core synced to real execution state vs clearly labeled `Preview:`).
   - **4 Real Execution Modes:** `Simulation` (zero mutations via `/api/ai/sandbox`) · `Assistance` (recommendations/drafts) · `Supervised` (tool proposals + bound approval gate) · `Policy-Governed Auto` (respects effective org policy L1–L5!).
   - **Live SSE Streaming Output:** Streams deltas from `POST /api/autopilot/chat` (`stream: true`) with explicit **Stop/Cancel** button (cancels coroutine + HTTP stream).
   - **Structured Evidence & Action Proposals:** Expandable **Source Citations**, **Interactive Data Preview** (compact generated table/metric summary), **Editable Action Proposal Card** (editable inputs before Execute/Queue Approval), **Scoped Memory Drawer** (`/api/workforce/memory`), copy/export transcript action.
   - **Phone Architecture:** Compact single-column stage with collapsible History sheet, sticky composer above IME (`imePadding()`), honest disabled pills for Voice TTS & File Upload (`Not enabled`).

2. **AI Workforce (`WORKFORCE`):**
   - **Views:** `Topology` · `Directory` · **`Runs & Teams`** (parent/child DAG run progress + `Pause`/`Resume`/`Cancel`/`Step` controls!).
   - **Agent Inspector Tabs (Real Persistable Contracts):** `Overview` · `Config & Model` (model preference, instructions, max steps) · `Permissions` (tools, knowledge categories, autonomy cap, approval gate) · `Schedule & Versions` (working hours, immutable version digests, rollback action) · `Memory` (scoped memory list/add/delete).

3. **Autopilot & Security (`AUTOPILOT`):**
   - **Tabs:** `Queue & Objectives` · `Security & Policy` (interactive L1–L5 org ceiling editor w/ explicit L3+ opt-in confirmation dialog, emergency pause toggle, financial/credit cap, retry limit, prohibited capabilities) · **`Tool Registry`** (searchable read-only view of all `55` registered capabilities (`31` customer, `21` command, `3` prohibited) with risk class, approval requirement, and read/write badge!).

4. **Knowledge Studio (`KNOWLEDGE`):**
   - **Tabs:** `Documents` · `FAQs & Policies` · `Conflicts` (real `Resolve` / `Dismiss` decisions bound to `/api/sxie/conflicts/[id]`) · **`Retrieval Test`** (wired to `POST /api/knowledge/retrieve` showing real chunk scores, citations, freshness, audience badge, and `hasSufficientContext` abstention banner!).

5. **Intelligence Engine (`SXIE`):**
   - **Real `Live Execution` Trace Timeline:** Bound to `GET /api/ai/activity` (`ai_intelligence_traces` + durable `receptionist_jobs`) with Execution ID, mode filter (`All|Live|Sandbox|Proposed|Failed`), agent, provider/model, latency, estimated cost, RAG chunk count, memories count, tools used, handoff badge, and expandable redacted detail — **zero hidden chain-of-thought**.

6. **Business OS Functional Polish & `M-7` Empty-Space Remediation:**
   - **Inbox:** Add **`Suggest AI Reply`** action bound to `/api/conversations/[id]/suggest` + tighten short-height dual-pane message scroll.
   - **CRM:** Balanced 2-col desktop layout adding a **Lead Detail & Activity Inspector** (tags, notes, score, quick advance, recent context).
   - **Calendar:** Add **Connected Provider Status** (`/api/integrations/calendar`) + **New Booking Request** sheet (`/api/appointments`) + selected day detail panel.
   - **Orders:** Add **Order Detail & Line-Item Inspector** on desktop beside ledger cards.
   - **Tasks:** Add **SLA Summary & Priority Breakdown** rail + delete/status actions.
   - **Automation:** Add **Create / Validate / Dry-Run Workflow** panel wired to `/api/workflows` + templates.
   - **Notifications:** Add live alert detail inspector & category count chips.
   - **Onboarding Modal:** Bind 3 steps to real `/api/onboarding/checklist` state.
   - **Dock `PRISM` Sync:** Reflect active global execution state (`Idle`, `Processing`, `Awaiting approval`, `Paused`, `Offline`) cleanly across shell and Studio.

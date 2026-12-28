# StarX Flow Phase 7 Stage 2 — Feature & API Coverage Matrix

Classifies every major product and AI-native capability strictly honestly: **Runtime verified**, **Existing backend capability (integration pending)**, **Partially implemented**, **Design / fixture preview**, or **Not enabled**.

| Capability Area | Native Screen / API | Status | Notes |
|---|---|---|---|
| 8-char alphanumeric OTP & PKCE S256 | `StarXAuthScreen`, `OtpValidator`, `/api/auth/otp/*`, `PkceAuthFlowCoordinator` | **Runtime verified** | Numeric-only bug fixed; system-browser PKCE loopback wired on desktop |
| Multi-workspace isolation & RBAC | `StarXAdaptiveShell`, `/api/team/workspaces`, `Room` purge | **Runtime verified** | In-memory snapshot & Room cleared cleanly on switch/logout |
| Home Business OS & Charts | `BusinessOsDashboardScreen`, `DashboardRepository`, `StarXNativeAreaChart` | **Runtime verified** | Showcase uses explicit `StarXVisualFixture`; live API bound on sign-in |
| Unified Inbox & 24h Meta care window | `UnifiedInboxScreen`, `InboxRepository`, `apiClient.postMessage` | **Runtime verified** | Drafts saved locally; 24h Meta rule shown; `7-day HUMAN_AGENT` = **Not enabled**; `File attach` = **Not enabled** |
| CRM Kanban/Table & Lead CRUD | `CrmScreen`, `CrmRepository`, `createLead`, `updateLeadStatus` | **Runtime verified** | Search, stage filter, sort, lead detail drawer, create flow |
| Calendar & Appointments | `CalendarScreen`, `CalendarRepository` | **Runtime verified** (read) / **Partially implemented** (create) | Month/Week/Day/Agenda; new booking requires connected Google/Outlook calendar |
| Orders & Fulfillment | `OrdersAndBillingScreen` (`Orders` tab), `OrdersRepository` | **Runtime verified** | 4-step fulfillment progress, search/filter, detail panel |
| Subscription & Billing (Creem MoR) | `OrdersAndBillingScreen` (`Billing` tab), `verticalsClient.createCreemCheckoutUrl` | **Runtime verified** | **Creem sole MoR (zero Polar)**; all 5 Single Platform channels `Available now` (Meta approved) |
| Tasks & Allowlisted Offline Outbox | `TasksScreen`, `TasksRepository`, `OfflineSyncManager` | **Runtime verified** | High-risk mutations never queued offline |
| AI Workforce Registry & Toggle | `WorkforceScreen`, `AgentRepository`, `updateAgent` | **Runtime verified** (toggle) / **Partially implemented** (config/versions) | Topology + Directory + Config Inspector; permissions matrix partial |
| Autopilot Objectives & Approvals | `AutopilotScreen`, `StarXApprovalDetailSheet`, `/api/autopilot/*` | **Runtime verified** (queue/decisions) / **Partially implemented** (policy DTO) | Complete scope shown before auth; offline blocked |
| StarX Intelligence Studio / Playground | `PlaygroundScreen`, `apiClient.previewAgentReply` | **Runtime verified** (text) / **Not enabled** (voice/attach/memory) | Responsive Studio (`PRISM` 11-state Core, 6 forms, starters, safety tests, observable output) |
| Knowledge Studio & Conflict Diff | `KnowledgeScreen`, `/api/knowledge`, `/api/sxie/overview` | **Runtime verified** (list/filter) / **Fixture preview** (chunk citations/diff) | Explicitly distinguishes Indexed Knowledge vs Dynamic Tool Data |
| SXIE Live Execution & Observability | `SxieScreen`, `/api/sxie/overview` | **Runtime verified** (overview) / **Prototype preview** (trace timeline) | Backend `src/lib/sxie/observability/tracer.ts` exists; live trace DTO pending |
| Automations Flow & List | `AutomationScreen`, `WorkflowRepository` | **Runtime verified** (list/toggle) / **Partially implemented** (graph editor) | `Flow` (`Trigger → Channel → Action`) + `List` + search filter + dry-run notice |
| StarX Connect & Meta Channels | `ConnectScreen`, `Settings → Channels & Meta`, `/api/connect/grants` | **Runtime verified** (grants/revoke) / **Not enabled** (Embedded Signup, 7-day `HUMAN_AGENT`) | Reflects `11/11` live Meta perms & `4/4` active webhooks; workspace connect required |
| Analytics & Reports | `AnalyticsScreen`, `/api/analytics/summary` | **Runtime verified** | Reconciled `€48,920` fixture sum; `Predictive ML` = **Not enabled** |
| Notifications & Alerts | `NotificationsScreen`, FCM | **Runtime verified** | Filterable `All / Escalations / Approvals / Sync` + `Mark all read` |
| Settings & Personalization Studio | `SettingsDevicesScreen`, DataStore | **Runtime verified** (local) / **Not enabled** (cloud pref sync) | 8 themes, 6 accents, 4 optical, 4 motion, 3 densities, 6 AI cores, 4 dock edges |
| Device Pairing (TV / Watch) | `Settings → Devices & Pairing`, `/api/mobile/v1/pairing` | **Runtime verified** | 8-char single-use code, consent preview, trusted list, revoke |
| Onboarding Wizard (3-Step) | `StarXOnboardingDialog` / Launcher | **Design / Guided Flow preview** | Mirrors `/api/onboarding` checklist (profile, Meta-approved channels, L2 Autopilot) |

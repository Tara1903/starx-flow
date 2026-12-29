# StarX Flow Phase 7, Stage 2.5 — Feature & API Coverage Matrix

Classifications: `1` Complete & verified · `2` Backend exists, native integration (delivered/planned in S2.5) · `3` Remediated in S2.5 · `4` New native implementation in S2.5 · `5` Externally blocked · `6` Out of scope.

| Feature / Workflow | Backend Route(s) | Native KMP Client | Native Screen | Class | Notes |
|---|---|---|---|---:|---|
| 8-char OTP & PKCE S256 | `/api/auth/otp/*`, Supabase Auth | `StarXApiClient` | `StarXAuthScreen` | 1 | Verified; zero numeric-only regression |
| Multi-workspace switching & isolation | `/api/team/workspaces`, `/api/settings/profile` | `StarXApiClient` | `StarXAdaptiveShell` | 1 | Clears Room + snapshots on switch |
| Business OS Home & KPIs | `/api/mobile/v1/dashboard/summary` | `StarXApiClient` | `BusinessOsDashboardScreen` | 1 | Reconciled `13.4%` (`19/142`), `€48,920` (7d) |
| Unified Inbox & AI Draft Suggest | `/api/conversations/**`, `/suggest` | `StarXApiClient` | `UnifiedInboxScreen` | 2/4 | Wire `Suggest AI Reply` CTA in Inbox composer |
| CRM Leads CRUD & Detail Inspector | `/api/crm/leads/**` | `StarXApiClient` | `CrmScreen` | 2/4 | Add desktop detail inspector panel (`M-7`) |
| Calendar Bookings & Provider Status | `/api/appointments/**`, `/api/integrations/calendar` | `StarXApiClient`, `StarXAgenticApiClient` | `CalendarScreen` | 2/4 | Add booking creation form + connected provider status |
| Orders & Creem Billing (5 channels) | `/api/orders`, `/api/billing/*`, `/api/entitlements` | `StarXApiClient`, `StarXVerticalsApiClient` | `OrdersAndBillingScreen` | 1/4 | Creem sole MoR (`Polar: 0`); add desktop order inspector |
| Tasks & Offline Allowlisted Sync | `/api/tasks/**`, `POST /api/mobile/v1/sync` | `StarXApiClient`, `OfflineSyncManager` | `TasksScreen` | 3 | Fix stubbed `customExecutor` in `/api/mobile/v1/sync` |
| AI Workforce CRUD, Versions, Lifecycle | `/api/workforce/agents`, `/[id]`, `/versions`, `/lifecycle` | `StarXAgenticApiClient` | `WorkforceScreen` | 2/4 | Real config/model/tools/schedule/version/rollback tabs |
| Multi-Agent Teams, DAG Runs & Stop | `/api/workforce/teams`, `/runs`, `/runs/[id]` | `StarXAgenticApiClient` | `WorkforceScreen` | 2/4 | Parent/child run timeline + `pause|resume|cancel|step` |
| Scoped Agent Memory CRUD | `/api/workforce/memory` (`GET,POST,DELETE`) | `StarXAgenticApiClient` | `PlaygroundScreen` / `WorkforceScreen` | 2/4 | Secret/injection blocked server-side |
| Autopilot Policies (L1–L5) & Caps | `/api/autopilot/policies` (`GET,POST,PATCH`) | `StarXAgenticApiClient` | `AutopilotScreen` | 2/4 | Editable policy editor + explicit L3+ opt-in |
| Tool Capabilities Registry (`55` tools: `31` customer, `21` command, `3` prohibited) | `/api/autopilot/capabilities` (`GET`) | `StarXAgenticApiClient` | `AutopilotScreen` | 2/4 | Real registry inspector (risk/read-write/approval) |
| Autopilot Approvals (Expiry + Scope) | `/api/autopilot/approvals` (`GET,POST`) | `StarXVerticalsApiClient` | `AutopilotScreen`, `ApprovalSheet` | 3 | Add server `expires_at` check (`409`) |
| Intelligence Studio (History + SSE) | `/api/autopilot/chat` (SSE), `/conversations` (`GET,DELETE`) | `StarXAgenticApiClient` | `PlaygroundScreen` | 2/4 | Persistent threads, search, streaming SSE, 4 modes, action proposals |
| Sandbox Simulation (zero mutations) | `/api/ai/sandbox` | `StarXApiClient` | `PlaygroundScreen` | 1/3 | Hardens `ModelGateway.stream()` circuit + billing |
| Knowledge Retrieval & Citations | `/api/knowledge/retrieve` (`POST`) | `StarXAgenticApiClient` | `KnowledgeScreen` | 2/4 | Real chunk scores, versions, freshness, abstention |
| Knowledge Conflict Resolution | `/api/sxie/conflicts`, `/api/sxie/conflicts/[id]` | `StarXAgenticApiClient` | `KnowledgeScreen` | 2/4 | Resolve/dismiss conflicts via real backend RPC |
| Real AI Execution Traces | `/api/ai/activity` (`GET`) | `StarXAgenticApiClient` | `SxieScreen` | 2/4 | Replaces prototype timeline w/ DB-backed traces |
| Automation CRUD, Validation & Dry-Run | `/api/workflows`, `/[id]`, `/templates` | `StarXAgenticApiClient` | `AutomationScreen` | 2/4 | Create/edit/validate/dry-run preview |
| Onboarding Checklist Integration | `/api/onboarding/checklist` (`GET,PATCH`) | `StarXAgenticApiClient` | `StarXOnboardingModal` | 2/4 | Live checklist steps synced to backend |
| StarX Connect Grants & Meta Status | `/api/connect/grants`, `/api/integrations/channels/*` | `StarXVerticalsApiClient` | `ConnectScreen` | 1 | `11/11` live perms, `4/4` active webhooks; MCP HTTP 503 gated |
| Voice STT (Gemini `inlineData`) | `/api/voice/simulate` (flag off) | Contract only | `PlaygroundScreen` | 5 | Live voice sim off; host mic permission + key required |
| Voice TTS (Speech Synthesis) | None | None | `PlaygroundScreen` | 5 | No TTS backend/provider exists (`Not enabled`) |
| File/Image Upload + Virus Scan | None (generic secure pipeline pending) | Contract only | `PlaygroundScreen` / `Inbox` | 5 | Fail-closed `Not enabled` until scanning pipeline exists |
| Meta Embedded Signup & 7d `HUMAN_AGENT` | Flag-gated | Disabled | `Connect` / `Inbox` | 5 | Pending Config ID / separate Meta approval |
| Rust SXIE Wave 1 `.node` binary | `crates/sxie-wave1/` | N/A (server) | N/A | 5 | Crate complete; `.node` artifact unbuilt in worktree |
| Apple Targets (`#4,#5,#7,#11,#13`) | Shared contracts | `mobile/apple/` | SwiftUI source | 5 | `Source-ready only — no macOS/Xcode host` |
| Stage 3 Performance Engineering | pgvector HNSW, frame tuning | Deferred | N/A | 6 | Explicitly deferred to Stage 3 |

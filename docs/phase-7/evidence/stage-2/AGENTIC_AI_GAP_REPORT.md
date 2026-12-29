# StarX Flow Phase 7 Stage 2 — Agentic AI & Backend Integration Gap Report

**Updated:** 2026-12-28 IST  
**Branch:** `feat/phase-7-native-kmp`  
**Reconciled Production Meta Release:** `17f55cf5acdcc2477223ce78257c339ef790792f` (local commit `55560aac`)

Honest classification of every AI, Meta, billing, and automation capability displayed in the native Kotlin Multiplatform Stage 2 rollout. Zero simulated backend claims.

| Capability | Native Module | Classification | Backend Anchor / Missing Dependency |
|---|---|---|---|
| Grounded text simulation (zero customer sends) | Intelligence Studio (`PLAYGROUND`) | **Runtime verified** | `/api/agent/preview` (`StarXApiClient.previewAgentReply`) |
| 11-state Sculptural Core (`PRISM` default) | Shell, Home, Studio, Wear | **Runtime verified (visual) / Local preview** | Explicit `Preview` vs `Workspace:` badge prevents conflation |
| Prompt-injection safety test presets | Intelligence Studio (`PLAYGROUND`) | **Design / fixture preview** | Server-side `egressGuard` enforced; client presets are demo strings |
| Streaming token output | Intelligence Studio (`PLAYGROUND`) | **Not enabled** | Non-streaming JSON response used in native KMP |
| Voice input / dictation | Intelligence Studio (`PLAYGROUND`) | **Not enabled** | `NEXT_PUBLIC_ENABLE_VOICE_SIMULATION` remains unset/false |
| File / image attachment | Inbox & Intelligence Studio | **Not enabled** | Disabled pending native upload & virus-scan pipeline |
| Memory editor | Intelligence Studio (`PLAYGROUND`) | **Not enabled** | Backend memory management lives in web Console |
| Agent active/pause toggle | AI Workforce (`WORKFORCE`) | **Runtime verified** | `StarXApiClient.updateAgent` |
| Agent Config / Model / Permissions / Schedule tabs | AI Workforce (`WORKFORCE`) | **Partially implemented / Fixture preview** | Native DTO expansion deferred; live edit in web Console |
| Autopilot objectives & approvals queue | Autopilot (`AUTOPILOT`) | **Runtime verified** | `/api/mobile/v1/autopilot/*` (`L2 Supervised` default) |
| Organization policy matrix | Autopilot (`Security & Policy`) | **Partially implemented** | Display matrix reflects approved rules; dynamic DTO pending |
| Knowledge document index & audience filter | Knowledge Studio (`KNOWLEDGE`) | **Runtime verified** | `StarXVerticalsApiClient.getKnowledgeDocuments` |
| Knowledge conflict diff & citations preview | Knowledge Studio (`KNOWLEDGE`) | **Partially implemented / Fixture preview** | Citation diff card explicitly labeled `Fixture preview` |
| Indexed Knowledge vs Dynamic Tool Data separation | Knowledge Studio (`KNOWLEDGE`) | **Runtime verified (copy/policy)** | Banner clearly distinguishes static docs vs live tool data |
| SXIE overview counts | Intelligence Engine (`SXIE`) | **Runtime verified** | `StarXVerticalsApiClient.getSxieOverview` |
| SXIE live execution trace timeline | Intelligence Engine (`SXIE`) | **Prototype preview** | `src/lib/sxie/observability/tracer.ts` exists; native trace DTO pending |
| Workflows list & toggle | Automation (`AUTOMATION`) | **Runtime verified** | `StarXApiClient.updateWorkflow`; graph editing in web |
| External MCP OAuth Grants & revoke | Connect (`CONNECT`) | **Runtime verified** | `StarXVerticalsApiClient.getConnectGrants` / `revokeConnectGrant` |
| Meta channels (WhatsApp, IG, Messenger, Catalog) | Connect & Settings | **Approved (`11/11` live, `4/4` active webhooks)** | Per-workspace connection required; **do not claim live messaging E2E** |
| Meta Embedded Signup popup | Connect & Onboarding | **Not enabled** | `META_EMBEDDED_SIGNUP_ENABLED` disabled (Config ID pending) |
| 7-day `HUMAN_AGENT` extended reply tag | Inbox (`INBOX`) | **Not enabled** | `NEXT_PUBLIC_META_HUMAN_AGENT_ENABLED` disabled (separate Meta approval pending) |
| Predictive ML Revenue Forecasting | Home & Analytics | **Not enabled** | Requires approved backend ML model |
| Cloud sync for personalization / bottom-row layout | Settings & Home | **Not enabled** | Local DataStore / session state only |
| 3-step Workspace Onboarding wizard | `ONBOARDING` modal | **Guided flow preview** | Backend checklist API exists; full native wizard deferred |
| Creem Checkout & Billing Portal | Orders → `Billing` tab | **Runtime verified (system browser)** | Creem sole MoR (`Polar: 0`); Single Platform 5 approved channels |
| Apple targets (iPhone, iPad, macOS, TV, Watch) | `mobile/apple/` | **Source-ready only — no macOS/Xcode host** | Zero Xcode compile, Metal shader, signing, or App Store claims |

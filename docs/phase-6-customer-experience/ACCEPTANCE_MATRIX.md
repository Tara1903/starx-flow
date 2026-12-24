# Acceptance Matrix & Weighted Scoring Rubric — Phase 6 (M26.1)

Target: Evidence-supported **`>= 9.7 / 10`** (never `10/10`).
Current M26.1 local checkpoint score (honest, uninflated): **`9.4 / 10` — `M26_1_LOCAL_HARDENED_PASS_STOPPED_AT_M27`**.

### Evidence Tiers Separated Honestly
- **Local Implementation & Static Quality:** `~9.6 / 10` (`lint` 0/608, `code-reviewer` `PASS` 0C/0H, `build` 324/324, `scan:secrets` 0/2,415)
- **Local Runtime (Isolated PGlite + Playwright):** **`9.4 / 10`** (`14/14` API/E2E, `52` screenshots, `0` overflow, `0` page errors, `idle5s` `0`/`0`, `nonAdminNotifCheck` & `workspaceSwitchCheck` PASS; final 6 targeted security/micro-UI edits verified by `code-reviewer`, `lint`, unit suites, `build`, and `test:seo:build` rather than a 3rd screenshot pass)
- **Hosted Production (`starx-flow.runs-on.dev`):** **UNVERIFIED / PENDING M27–M28** (zero mutations, deploys, or queries executed during M26.1)
- **External Providers (Meta, Gemini, NVIDIA, Resend, Creem):** **UNVERIFIED / `₹0` SPEND** (deliberately skipped in local M26.1)

| Category | Weight | Score | Evidence / Remaining Gap |
|---|---:|---:|---|
| Functional completeness (M03–M21) | 20% | 9.5/10 | All 14 customer domains wired in shared shell; 19 hardcoded `€` displays fixed to workspace currency across CRM/Analytics/Search/QuickActions; Autopilot tabs wrapped; stale `"14 database tables"` copy replaced; Voice AI sim gated off (D-603) |
| Cross-module integration (M13) | 15% | 9.3/10 | Entity-ID deep links + `starx:workspace-changed` listeners everywhere; 5 business E2E scenarios (`A–E`) persisted in PGlite (`14/14` PASS); `INR`/`USD` rapid switch verified (`200`/`200`, zero deadlock). Real Realtime websockets are mocked/404 in local fixture |
| Customer UX & design consistency (M03–M04) | 15% | 9.5/10 | Single `src/app/dashboard/layout.tsx` (`Geist`/`Geist_Mono`), 0 violations / 608 UI files, canonical `--sx-sidebar-clearance-*` (`276px`/`92px`), single `h1`, `1280×720` topbar squeeze & mobile FAB overlap fixed; 52 Playwright screenshots inspected |
| Security & tenant isolation (M24) | 15% | 9.5/10 | `code-reviewer` **`PASS` (0 Critical, 0 High)**; `agentStore`/`businessStore`/`authStore` (`fetchWorkflows`, `updateChannelConnection`)/`voiceStore` hardened; `channels/connect` checks all 4 WhatsApp DB write errors & returns `503` unconfigured; `agents/memories` validates `leadId` in org AND personal scope; `voice/simulate` `403 FEATURE_DISABLED` / `FORBIDDEN`; `test:security` `40/40`, `scan:secrets` `0/2,415`. Deferred Medium #5: browser reads + `user_id`-scoped `execution_logs` Realtime |
| Performance & resource efficiency (M22) | 10% | 9.3/10 | `idle5s` = `0` API / `0` DB ops; `lastHydratedUserId` dedupe + removed redundant `broadcastEntitlementsRefresh()`; 6 editorial fonts `preload: false`; Phase 5.1 PGlite suite `4/4 PASS`. Initial load before dedupe was 20 API / 125 DB ops locally; hosted `hnd1` + Phase 5.1 `+7.17 GiB/day` temp IO observation remain external |
| AI execution reliability (M07, M14–M15) | 10% | 9.2/10 | Single `AutopilotAssistant` mount, `⌘J`, forged cross-tenant `activeContext` blocked (`E2E-E`); `ActionRegistry`/`ProactiveInsightsEngine` throw on DB error (`error-propagation.test.ts` PASS); `FAULT-1` marks `partial` with zero SQL leaks; Autopilot `25/25`, Workforce `13/13`, Connect `16/16`. Live Gemini/NVIDIA skipped locally |
| Responsive design & accessibility (M23) | 5% | 9.2/10 | `0` horizontal overflow across `1440×900`, `1280×720`, `768×1024`, `390×844`, `360×740`, `0` page errors, Escape closes NotificationBell, `nonAdminNotifCheck` PASS, AA badge contrast. Physical Safari/VoiceOver/NVDA sweep pending hosted QA |
| Automated verification (M25) | 5% | 9.4/10 | `lint`, `test-phase6` `11/11`, `error-propagation`, `voice-isolation`, `test:schema` `4/4`, `test:integrity` `10/10`, `test:security` `40/40`, `phase51` `4/4`, `workforce` `13/13`, `autopilot` `25/25`, `connect` `16/16`, `scan:secrets`, `build` `324/324`, `test:seo:build` `28/28` + `546` `.next/` artifacts, clean-copy PGlite + Playwright `14/14` & `52` captures |
| Documentation & recovery readiness (M26–M28) | 5% | 9.5/10 | 27 docs + `evidence/m26.1/` + `execution-state.json` synced, `code-reviewer` `PASS`, clean local commits, `0` DB migrations, Phase 5.1 observation preserved |
| **Weighted Total** | **100%** | **9.4 / 10** | **Local hardened PASS; remains below `9.7` release bar until hosted M28, external providers, and deferred browser-read follow-up close.** |

## Unconditional Blockers Status
- Critical/High security vulnerabilities or secret leaks: **CLEAR (`code-reviewer` 0C/0H, `scan:secrets` 0/2,415)**
- Cross-tenant data leaks in audited routes & stores: **CLEAR (`TENANT-1`, `SEARCH-1`, `E2E-E`, org+personal `leadId` ownership check)**
- Unauthorized AI/tool execution bypassing gateway: **CLEAR (`Autopilot` 25/25, `Workforce` 13/13, `Connect` 16/16)**
- Commercial entitlement/quota bypass or unapproved price changes: **CLEAR**
- Disturbance of Phase 5.1 production observation: **CLEAR (`0` prod mutations/deploys/queries, `₹0` spend)**

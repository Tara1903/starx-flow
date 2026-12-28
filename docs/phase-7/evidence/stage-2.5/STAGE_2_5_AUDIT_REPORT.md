# StarX Flow Phase 7, Stage 2.5 — Independent Acceptance Audit (§18 Rubric)

**Audit Date:** 2026-12-28 (IST)  
**Worktree:** `C:\Web Apps\starx-flow-phase7` | **Branch:** `feat/phase-7-native-kmp`  
**Base Commit:** `0f38ec1d4a41ec5fb492d52c9f97e79f95c94de2` (Stage 2) · Meta `17f55cf5` (`55560aac`)  
**Audit Execution Note:** A dedicated `research` subagent (`b788c8e0-07d9-491d-a64c-862e45cb82ac`) was invoked first and halted with `RESOURCE_EXHAUSTED` (HTTP 429). Rather than fabricate a third-party review, this report was compiled directly from inspected `git diff` outputs, source files, test XMLs, secret-scan results, and visually inspected Windows/Android captures. That limitation is penalized explicitly under Dimension 10.

---

## 1. Weighted Acceptance Scorecard (§18 Rubric — Target `9.70 / 10.00`)

| # | Dimension | Weight | Score (/10) | Weighted | Key Verified Evidence | Honest Deductions |
|---|---|---:|---:|---:|---|---|
| 1 | Real agent execution & orchestration | 15% | 7.8 | 1.170 | Workforce V1 12-state lifecycle, Kahn DAG, runs/memory, `ModelGateway.stream()` circuit-open + `recordedAiRequest()`, SSE streaming + cancel, `StarXAgenticLiveBridge` wired on Desktop & Android, `test-workforce-v1` 13/13 PASS | No live NVIDIA/Gemini/hosted Supabase E2E (`-1.4`); Rust `crates/sxie-wave1/` N-API binary unbuilt (`-0.4`); no Saga compensations (`-0.4`) |
| 2 | Grounding, retrieval & citations | 12% | 8.2 | 0.984 | `MultiTenantRAG.deleteDocument()` org guard, `/api/knowledge/retrieve` + `/api/sxie/conflicts` in `KnowledgeScreen`, conflict diff UI, `test-knowledge-conflict-abstention.ts` PASS, KMP Scenario A/E PASS | No hosted Postgres retrieval E2E (`-1.0`); `jsonb` embeddings / pgvector HNSW deferred to Stage 3 (`-0.5`); no AV-scanned doc ingestion tested (`-0.3`) |
| 3 | Tool reliability & authorization | 15% | 8.5 | 1.275 | 55-tool Unified Tool Gateway (`31` customer · `21` command · `3` prohibited), `test-autopilot-v1` 25/25 PASS, `test-connect-v1` 16/16 PASS (stale Meta assertion fixed), real allowlisted `tasks` mutation executor in `/api/mobile/v1/sync` (`422` unsupported, `503` no DB) | Isolated/mock tool execution only (`-1.0`); Tool Registry preview shows 9 sample items until live fetch (`-0.3`); no Saga compensation (`-0.2`) |
| 4 | Security & tenant isolation | 15% | 8.3 | 1.245 | Zero Critical/Blocker issues; `deleteDocument` org filter, approval `expires_at` / terminal-state `409`, client-side L3–L5 opt-in gate before HTTP, `isScopeActive()` drops Org A response on switch (Scenario H), SSE teardown on switch/logout, 33-file secret scan clean (`0` real hits) | App Check only on `3/11` `/api/mobile/v1/**` routes (`-0.9`); no hosted multi-tenant RLS pen-test (`-0.5`); `Embedded Signup` & 7d `HUMAN_AGENT` disabled (`-0.3`) |
| 5 | Autopilot & human governance | 10% | 8.6 | 0.860 | L1–L5 hierarchy (L2 default), editable policy panel w/ explicit L3–L5 opt-in confirm, emergency pause, approval expiry `409`, editable supervised proposal card, `test-autopilot-v1` 25/25 PASS | No hosted Postgres concurrent double-approve/expire race test (`-0.8`); physical phone/Watch approval flow pending (`-0.6`) |
| 6 | AI observability & explainability | 8% | 8.5 | 0.680 | Real `/api/ai/activity` timeline in `SxieScreen` (mode filters, provider/model/latency/cost/RAG chunk count, zero hidden CoT), `ModelGateway.stream()` metered via `recordedAiRequest()` | No live provider trace capture (`-0.9`); no live OpenTelemetry/Sentry correlation verified (`-0.6`) |
| 7 | Native functional completeness | 10% | 8.0 | 0.800 | `StarXAgenticApiClient` + `StarXAgenticLiveBridge` + Koin DI wired on Desktop & Android; Workforce, Autopilot, Studio, Knowledge, SXIE, Inbox `AI Suggest`, Automation create/dry-run, Calendar booking/providers, Orders inspector, Tasks SLA rail; `47/47` Gradle tests + 3 debug APKs | Voice TTS & AV file upload `Not enabled` (`-0.8`); Apple (`#4,#5,#7,#11,#13`) `Source-ready only — no macOS/Xcode host` (`-0.7`); live signed-in E2E pending (`-0.5`) |
| 8 | UI/UX & interaction quality | 8% | 8.8 | 0.704 | 16 Windows CPU PNGs + 6 Android `Pixel_10_Pro_XL` PNGs + `s25-and-interaction.mp4` inspected; `SxieScreen` 4-col phone KPI truncation caught, fixed to 2×2 (<`680.dp`), rebuilt & re-verified; explicit `Preview fixture` / `Simulation` labels | Autopilot phone approval title wraps 4 lines (`-0.4`); no fresh Stage 2.5 Windows `DIRECT3D` GPU MP4 (`-0.5`); Studio desktop fold clips bottom of proposal card above dock (`-0.3`) |
| 9 | Device adaptability & accessibility | 4% | 8.2 | 0.328 | Desktop `1440×900` + `390×844` phone preview + Android `Pixel_10_Pro_XL` API 36 AVD + Wear/TV APKs built; 2×2 compact KPI fix verified | Physical Android/Wear/TV hardware pending (`-0.8`); Apple hardware unavailable (`-0.6`); TalkBack/VoiceOver sweep not run (`-0.4`) |
| 10 | Verification & doc integrity | 3% | 9.0 | 0.270 | `47/47` KMP tests, `16/16` Connect V1 PASS, `25/25` Autopilot V1 PASS, `52→55` capability doc drift corrected, honest mock-vs-live labels, clean secret scan | Separate subagent audit hit HTTP 429 (`-0.7`); 7 unchanged TS suites cite prior-turn run rather than same-turn rerun (`-0.3`) |
| | **TOTAL** | **100%** | | **8.32 / 10.00** | | **Below `9.70` target due to mock/isolated limits & external hosts** |

**Security-Critical Blocker Check:** **0 Blockers · 0 Criticals.**  
**Verdict:** **`CONDITIONAL PASS — READY FOR OWNER FUNCTIONAL ACCEPTANCE GATE` (8.32 / 10.00 vs 9.70 target).**  
Do NOT promote, merge, push, or mutate production; STOP at the Owner Functional Acceptance Gate.

---

## 2. Findings Register

### Blocker / Critical
- *None identified.*

### High
- **H-01 (External/Verification):** Zero live hosted provider E2E runs (`NVIDIA`, `Gemini`, hosted `Supabase`) executed in Stage 2.5 because `₹0` / zero-prod-mutation boundaries prohibit touching production data and no dedicated staging credentials exist.

### Medium
- **M-01 (Security Hardening — `src/app/api/mobile/v1/**`):** Firebase App Check is verified on only **3/11** mobile routes (`notifications/feed`, `notifications/preferences`, `notifications/register`). The remaining 8 routes (`contracts`, `dashboard/summary`, `devices`, `pairing`, `pairing/verify`, `releases/latest`, `sync`, `watch/approvals`) lack App Check enforcement.
- **M-02 (Architecture/Performance — `crates/sxie-wave1/` & pgvector):** Native Rust N-API binary is unbuilt in this worktree (TS fallback active); `knowledge_chunks.embedding` remains `jsonb` (pgvector HNSW deferred to Stage 3).
- **M-03 (Visual Polish — `StarXStage25AgenticPanels.kt`):** On desktop `1440×900` (`s25-01-studio-flagship-dark.png`), the editable supervised proposal card below the stream sits partially behind the floating bottom dock until scrolled; on Android phone (`s25-and-autopilot-dark.png`), the first pending approval title wraps onto 4 narrow lines beside `Inspect / Approve / Reject`.

### Low
- **L-01 (UI/Preview):** `AutopilotScreen` Tool Registry preview shows 9 sample capabilities (explicitly labeled `Sample subset · preview`) until live `/api/autopilot/capabilities` responds.
- **L-02 (Capabilities):** Voice input/TTS and AV-scanned file/image attachments remain explicitly gated as `Not enabled`.
- **L-03 (Audit Process):** Subagent reviewer `b788c8e0-07d9-491d-a64c-862e45cb82ac` encountered HTTP `429`; re-run an independent reviewer session once quota resets if owner requires dual-agent sign-off.
- **L-04 (Secret Scan Note):** `tests/test-connect-v1.ts:87` matched a regex strictly on synthetic string `'dummy-' + 'root-service-role-should-never-be-used'` (false positive, pre-existing).

### Closed During Stage 2.5
- **FIXED-01:** `ModelGateway.stream()` (`src/lib/sxie/gateway/modelGateway.ts:307-366`) — added circuit-open pre-check, `recordedAiRequest()`, and preserved first upstream error (`429`) when fallback key is absent.
- **FIXED-02:** `MultiTenantRAG.deleteDocument()` (`src/lib/rag/multiTenantRAG.ts:640-677`) & `KnowledgeEngine.deleteDocument()` (`src/lib/ai/knowledgeEngine.ts:75-77`) — added `organizationId` tenant isolation in-memory and in DB delete.
- **FIXED-03:** `POST /api/autopilot/approvals` (`src/app/api/autopilot/approvals/route.ts:62-67`) — added `409` rejection for `rejected | revoked | expired` and `expires_at <= now`.
- **FIXED-04:** `POST /api/mobile/v1/sync` (`src/app/api/mobile/v1/sync/route.ts:121-225`) — replaced stubbed no-op executor with org-scoped allowlisted `tasks` upsert/acknowledge and fail-closed `422` / `503`.
- **FIXED-05:** `tests/test-connect-v1.ts:391-393` — aligned stale pre-Meta assertion with `src/lib/connect/onboarding.ts` (`16/16` PASS).
- **FIXED-06:** `StarXAgenticApiClient.kt:40` — fixed nested block comment breaking KSP compilation.
- **FIXED-07:** `StarXAgenticApiAndSecurityTest.kt` — fixed `SessionPersistence` constructor, typed assertions, and JUnit 4 `: Unit` return types (`38/38` `:shared:desktopTest` PASS).
- **FIXED-08:** `StarXIntelligenceAndSystemScreens.kt:677-696` — switched `SxieScreen` KPI row to 2×2 grid below `680.dp` (caught on `s25-and-sxie-traces-dark.png`, rebuilt APK & pixel-verified).
- **FIXED-09:** `StarXAgenticLiveBridge.kt`, `KoinModule.kt`, `Main.kt`, `AndroidLiquidHost.kt` — wired live `StarXAgenticApiClient` actions and SSE stream teardown on workspace switch and sign-out.
- **FIXED-10:** Synced stale `52`→`55` capability counts across `docs/phase-7/stage-2.5/{01,02,03,04,06,07,STATUS}.md`.

---

## 3. Honest Live vs. Mock Matrix

| Surface | Status | Evidence Basis |
|---|---|---|
| Backend hardening (`modelGateway`, `multiTenantRAG`, `approvals`, `sync`, `connect`) | **Isolated TS verified** | `tests/test-stage25-agentic-hardening.ts`, `test-connect-v1.ts` (16/16), `test-autopilot-v1.ts` (25/25), `test-workforce-v1.ts` (13/13) |
| KMP `StarXAgenticApiClient` + security/isolation | **Deterministic MockEngine verified** | `StarXAgenticApiAndSecurityTest` (8/8 inside 38/38 `:shared:desktopTest`) |
| Live host wiring (`Desktop Main.kt` & `AndroidLiquidHost.kt`) | **Compiled & DI-wired (untested against hosted backend)** | `:desktopApp:compileKotlinDesktop`, `:composeApp:assembleDebug` |
| Windows Desktop UI (16 shots) | **CPU `ImageComposeScene` preview fixture verified** | `docs/phase-7/evidence/stage-2.5/windows/s25-01..16-*.png` |
| Android Phone UI (6 shots + 1 MP4) | **Headless AVD `Pixel_10_Pro_XL` API 36 preview fixture verified** | `docs/phase-7/evidence/stage-2.5/android/s25-and-*.{png,mp4}` |
| Wear OS & Android TV | **Debug APK compiled only** | `wearApp-debug.apk`, `tvApp-debug.apk` (no emulator/physical hardware run) |
| Apple (`#4, #5, #7, #11, #13`) | **Source-ready only — no macOS/Xcode host** | Inherited from Stage 2 |
| Live LLM (`NVIDIA` / `Gemini`) & Hosted `Supabase` | **Pending owner test-workspace credentials** | Not executed under `₹0` / zero-prod-mutation boundaries |

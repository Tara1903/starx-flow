# StarX Liquid V3.1 — Implementation Plan & Honest Backend Classification

**Scope Rule:** Focused **reusable foundation + flagship pilot screens ONLY**. Do NOT roll out all 21 modules or run full Stage 3 GPU/thermal optimization until `STARX LIQUID V3.1 — FINAL NATIVE DESIGN APPROVAL GATE` is signed off.

## 1. Prioritized Implementation Milestones
1. **Optical Shaders & Live-Content Glass Host (`:design-system`):**
   - Soften `DESKTOP_BACKDROP_REFRACTION_SKSL` & `ANDROID_AGSL_BACKDROP_SHADER` (eliminate metallic/plastic specular bands and heavy dark rims; neutral studio tinting).
   - Add real-content backdrop capture plumbing (`StarXLiveGlassContentHost` / `GraphicsLayer` binding so Dock, Palette, Launcher & Reveal Toolbar refract actual rendered dashboard UI, not blank gradients).
   - Add **Optical Glass Preview** showing live refraction over real UI copy inside the Optics Lab.
2. **Unified Sculptural StarX Core & Asset Polish (`:design-system`):**
   - Replace compass-gem `PRISM` with calm sculptural volumetric optical core shared identically across Auth, Home, Dock, Workforce, and AI Studio.
   - Expand `StarXIntelligenceState` cleanly to **11 distinguishable observable states** (preserving legacy aliases).
   - Polish `StarXSculptedModuleIcon` so `monochromeInDock = true` renders crisp plinth-free icons with restrained optical geometry.
   - Add programmatic WCAG AA contrast assertions to `StarXLiquidTokensTest.kt`.
3. **Immersive Desktop Shell, Split Dock & Command Intelligence (`:app-ui`):**
   - Upgrade `StarXFloatingDesktopDock` & `StarXCompactBottomDock` (soft frosted real-content glass, plinth-free monochrome glyphs, gliding active capsule, subtle shadows, scroll-edge fade).
   - Upgrade `StarXCommandPaletteOverlay` into an intelligent spatial overlay over live refracted dashboard content.
   - Add a **multi-window / detachable panel preview action** & explicit windowed/maximized/fullscreen state indicator in the revealed window controls capsule.
4. **Flagship Home Redesign & Non-Truncating Approvals (`:app-ui`):**
   - Convert rigid 3×3 Bento into an **Open-Canvas Spatial Intelligence Stage** (Hero narrative + channel strip directly on open canvas; Revenue Horizon; slim Health `88` rail; Decision Centre; open hairline AI Workforce & Pulse; bottom row fitting **completely above dock at `1280×720` AND `1440×900`**!).
   - Fix truncated mobile/desktop sensitive approval descriptions + build interactive `StarXApprovalDetailSheet` with full metadata before `Approve`/`Reject`.
5. **AI-Native Visual Pilot Screens (`:app-ui`):**
   - Elevate `WorkforceScreen`, `KnowledgeScreen`, `SxieScreen` (with Live Execution & Observability trace tab), `PlaygroundScreen` (with Prompt Injection test scenarios + all 11 core states), and `AutopilotScreen` (with Security & Policy governance tab) — strictly labeled with real backend support status below!
6. **Fresh Capture Harness (`:desktopApp` + `:composeApp`):**
   - Fix live GPU capture `(0,0)` inset/DPI clipping (`EA` avatar unclipped!).
   - Capture full §17 matrix on Windows + **smooth live interaction MP4** (real GPU/desktop scenes).
   - Capture fresh Android Pixel AVD stills (fixing stale scrolled shot & recording **15–20s real-interaction MP4**), compact/tablet/foldable `wm size` captures, `font_scale 1.3`, reduced motion, and reset emulator state cleanly.
7. **Independent Audit → Remediation → Re-Audit → Package → Local Commit → STOP.**

## 2. Exact 13 Device Categories (§15 Corrected Scope)
| # | Device Category | Form Factor Role | V3.1 Pilot Evidence Status |
|---:|---|---|---|
| 1 | **Android smartphones** *(compact phones are a subcategory, NOT a separate category)* | Hybrid navigation, action-first | **Runtime verified** (`Pixel_10_Pro_XL` AVD API 36 + compact `wm size` sim) |
| 2 | **Android tablets** | Multitasking, split-panel workspace | **Layout verified** (`840×900`/`1024×768` + Android `wm size` tablet sim; physical pending) |
| 3 | **Android foldables** | Hinge-aware adaptive dual-pane | **Layout verified** (`673×841` + Android `wm size` foldable sim; physical hinge pending) |
| 4 | **iPhone** | Mobile OS client | **Source-ready only** (no macOS/Xcode host) |
| 5 | **iPad** | Split-panel tablet client | **Source-ready only** (no macOS/Xcode host) |
| 6 | **Windows** | Immersive borderless desktop OS | **Runtime verified** (Live `DIRECT3D` GPU + Skia SkSL captures) |
| 7 | **macOS** | Immersive desktop OS | **Source-ready only** (no macOS/Xcode host) |
| 8 | **Linux** | Immersive desktop OS | **Source-shared KMP** (unverified on Linux host locally) |
| 9 | **Chromebooks** | Hybrid touch + keyboard + pointer | **Layout-shared** (`EXPANDED` desktop/Android; physical pending) |
| 10 | **Android TV** | Monitoring-only (viewing distance) | **Scoped separately** (deferred to Stage 2/3; read-only TV totals) |
| 11 | **Apple TV** | Monitoring-only (viewing distance) | **Source-ready only** (no macOS/Xcode host; separate from Apple Watch) |
| 12 | **Wear OS** | Companion (notifications, summaries, handoff) | **Scoped separately** (deferred to Stage 2/3; companion only) |
| 13 | **Apple Watch** | Companion (notifications, summaries, handoff) | **Source-ready only** (no macOS/Xcode host; separate from Apple TV) |

## 3. Honest AI-Native Backend Classification (§9 — Inspected Against Repo)
| Capability | Repo Source Inspected | Native Client (`StarXVerticalsApiClient` / `StarXApiClient`) | Classification |
|---|---|---|---|
| AI Workforce registry, pause/resume | `src/lib/workforce/{registry,runtime,templates}.ts` | `AgentRepository` + `updateAgent()` | **Existing and verified** (client wired) |
| Agent capabilities, permissions, autonomy `L1–L5` | `src/lib/workforce/{permissions,supervisor}.ts` | Partially exposed on `Agent` DTO (`requireHumanApproval`, `maxExecutionSteps`) | **Partially implemented** (richer UI badges use fixture/labeled prototype detail) |
| Knowledge documents, audience, index status | `src/lib/sxie/knowledge/{publication,versioningService}.ts` | `GET /api/knowledge` (`KnowledgeDocumentDto`) | **Existing and verified** (list/filter) |
| Knowledge citations, coverage, conflict diff UI | `src/lib/sxie/knowledge/conflictDetector.ts`, `hybridRetrievalEngine.ts` | Conflict count in `/api/sxie/overview`; per-chunk citations not in mobile DTO | **Partially implemented** (citation/coverage preview labeled honestly) |
| Live Execution traces & tool invocations | `src/lib/workforce/observability.ts`, `src/lib/sxie/observability/tracer.ts` | Backend modules exist; no live streaming trace DTO in `mobile/shared` | **Existing but unverified** / **Design prototype only** in native UI |
| Model & agent version, token/cost usage | `src/lib/sxie/gateway/modelGateway.ts` | Not yet in native DTO | **Backend unavailable** (for native client; labeled honestly) |
| Agent Playground text simulation | `apiClient.previewAgentReply()` | Wired | **Existing and verified** |
| Prompt injection test scenarios & tool-call sandbox | `src/lib/workforce/egressGuard.ts` | Preset client test prompts calling `previewAgentReply()` | **Partially implemented** (sandbox presets clearly labeled) |
| Security & Policy, restricted tools, approval queue | `src/lib/workforce/permissions.ts`, `src/lib/sxie/runtime/approvalSnapshot.ts` | `GET/POST /api/autopilot/approvals` wired; restricted-tool matrix not in native DTO | **Partially implemented** |
| Emergency shutdown (per-agent / workspace) | `updateAgent(id, false)` | Wired per-agent; global kill switch not in native DTO | **Partially implemented** |
| Predictive revenue forecasting | `src/lib/sxie/intelligence/predictiveEngine.ts` | Disabled / gated | **Backend unavailable** (honestly tagged `"Not enabled"`) |
| Voice input / file attach / memory editor | — | Not wired | **Design prototype only** / `"Not enabled"` |

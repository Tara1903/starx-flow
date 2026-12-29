# StarX Liquid V3.1 — Component Specifications

## 1. Unified Sculptural StarX Intelligence Core (`StarXIntelligenceCore`)
- **Geometry (`PRISM` default):** Frosted dark-obsidian (Dark) or studio-alabaster (Light) spherical optical aperture housing suspended multi-plane translucent crystal ribbons curving around a crisp luminous inner focal point, enclosed in a hairline rim (`<= 1dp`) with a single restrained horizon refraction arc. Zero chunky dashed brown compass ring; zero game-gem appearance.
- **Contextual Forms:** `PRISM` (flagship default across Auth/Dock/Home), `ORB`, `NEURAL`, `FIELD`, `SYMBOL`, `AGENT` (hexagonal aperture for individual workforce employees).
- **All 11 Observable States (Never Fake Chain-of-Thought):**
  1. `IDLE` — Calm emerald/teal inner refraction, resting hairline ring.
  2. `LISTENING` — Sky-blue aperture breathing ring + subtle dotted micro-arc.
  3. `PROCESSING` — Soft azure sweeping arc + elevated inner light drift.
  4. `RETRIEVING_KNOWLEDGE` — Cool teal dual concentric scan arcs + book-plane refraction cue.
  5. `EXECUTING_TOOL` — Crisp emerald segmented orbital progress ticks.
  6. `AWAITING_APPROVAL` — Warm amber hairline bezel + quiet amber micro-indicator dot (static-readable; **NOT** a heavy dashed brown ring!).
  7. `COLLABORATING` — Dual interlocking cyan/emerald horizon arcs.
  8. `COMPLETED` — Solid calm emerald confirmation halo + micro check cue.
  9. `PAUSED` (`INTERRUPTED` alias) — Muted slate core + twin subtle pause bars on outer rim.
  10. `ERROR` — Restrained crimson rim arc + crisp inner vertical alert highlight.
  11. `OFFLINE` — Desaturated slate housing + clean broken-link/diagonal hairline indicator.
- **Accessibility:** Every state has a distinct static silhouette + semantic `contentDescription` (`"StarX Intelligence — <State>"`), legible under `Reduced Motion` and `High Contrast`.

## 2. Split Crystal Horizon Dock (`StarXFloatingDesktopDock`)
- **Structure:** Two soft frosted glass capsules (`Home/Inbox/CRM/Calendar` | `Workforce/Analytics/Settings + Apps`) flanking a detached `56dp` circular glass bridge hosting the unified `PRISM` Core (`40dp`).
- **Icons:** Plinth-free monochrome sculpted glyphs (`monochromeInDock = true`, zero mini rainbow squares), active emerald tint + soft translucent capsule highlight behind active icon + `14×2.5dp` emerald bottom pip.
- **Material:** Real-content frosted glass (`StarXGlassSurface`), softened satin specular sheen, `0.5dp` edge hairline, restrained shadow (zero shadow on OLED).
- **Interaction:** Gaussian hover magnification capped at `1.12×`, floating contextual tooltip pill, keyboard focus ring, `Alt+Shift+T` / top-edge hover reveal separation, optional `LEFT`/`RIGHT`/`AUTO_HIDE` edges.
- **Clearance:** Adaptive scroll clearance (`86dp` desktop, `92dp` mobile) + subtle gradient scroll-fade beneath dock so scrollable content never slices abruptly.

## 3. Immersive Intelligence Command Palette (`StarXCommandPaletteOverlay`)
- **Backdrop:** Real-content frosted glass over dimmed scrim (actual dashboard cards soften visibly right behind the palette!).
- **Anatomy:** Unified `PRISM` Core prompt bar → `Ask StarX` live intent row → `Recents` → `Quick Actions` (Review Approvals, Open AI Workforce, Toggle Light/Dark/OLED/HC, Switch Workspace) → `Appearance Modes` (all 8 accessible) → `Navigation` → `Workspace Records` (live search hits) → crisp keyboard legend.

## 4. Non-Truncating Approval Detail Sheet (`StarXApprovalDetailSheet`)
- Triggered from Home Decision Centre (`Inspect` / `Review` / tapping card) AND Autopilot / Security & Policy views.
- **Mandatory Full Fields (Zero Ellipsis):** Complete action title & description (`maxLines = Int.MAX_VALUE`), requesting AI agent, target system, affected records count, risk classification (`Low`/`Medium`/`High`/`Critical`), policy rule triggered, rollback availability, timestamp, and explicit `Approve` / `Reject` buttons (safely disabled as `Offline — reconnect to authorize` when offline).

## 5. Pilot AI-Native Views (`StarXIntelligenceAndSystemScreens.kt`)
Every screen uses honest capability tags backed by repository inspection (see `V3_1_IMPLEMENTATION_PLAN.md` §3):
- **AI Workforce (`WorkforceScreen`):** Identity/personality, status, responsibilities, capabilities, knowledge access, tool permissions, autonomy level (`L1–L5`), human approval gate, pause/resume, emergency stop confirm dialog, `Topology` vs `Directory` toggle.
- **Knowledge Studio (`KnowledgeScreen`):** Documents, search & audience filters, ingestion status, retrieval sources, inline citation preview, knowledge coverage bar, conflict alert banner, missing-info hint.
- **Live Execution & Observability (tabbed inside `SxieScreen` + `Workforce` jump):** Execution overview, observable trace timeline (step, tool call, permission decision, latency/resource usage, model & agent version, evidence ID), conflicts & learning proposals.
- **Agent Playground (`PlaygroundScreen`):** Unified 11-state `PRISM` Core stage, agent selector, conversation starter chips, tool call preview, **Prompt Injection Test Scenario** presets (demonstrating safe refusal / policy gate), observable execution summary (zero hidden CoT).
- **Security & Policy (tabbed inside `AutopilotScreen` & `Settings`):** Org-scoped permissions, restricted tools matrix, sensitive operations, blocked actions, non-truncated approval queue, emergency shutdown confirm dialog.

## 6. Live-Content Glass Host (`StarXLiveGlassHost`)
- Wraps the **scrollable/main content stage** (Layer L0–L2) separately from the floating chrome overlay (Layer L3–L5) so there is zero feedback recursion.
- Feeds actual rendered content pixels into floating Dock, Palette, Launcher & Reveal Toolbar shaders via:
  - **Desktop JVM (Skia):** `GraphicsLayer` + `ImageFilter.makeRuntimeShader` / `ImageFilter.makeBlur` GPU filter (with clean graceful fallback if Skiko API restricts child binding).
  - **Android API 33+ (AGSL):** `GraphicsLayer` + `RenderEffect.createRuntimeShaderEffect` / `RenderEffect.createBlurEffect` (API 31–32).
  - **iOS (`Source-ready only`):** Clean `StarXFallbackGlassSurface` adapter until macOS/Xcode host is available.

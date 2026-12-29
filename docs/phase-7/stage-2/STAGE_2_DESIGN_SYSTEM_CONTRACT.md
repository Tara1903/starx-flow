# StarX Flow Phase 7 Stage 2 — Design System Contract

Inherits and refines **StarX Liquid V3.1** (`docs/phase-7/liquid-v3.1/`). Zero generic SaaS templates, zero rainbow mini-tiles, zero harsh chrome rims.

## Owner-Approved Material Defaults
- **Material:** `Frosted` · **Transparency:** `100%` · **Thickness:** `57%` · **Refraction:** `70%` · **Reflection:** `35%`
- **Curvature:** Adaptive · **Placement:** Selective (functional chrome only — dock, rail, command palette, launcher, revealed toolbar, approval/onboarding sheets, notifications, floating PiP companion) · **Lighting:** Living · **Spatial Depth:** `75%` · **Liquid Transformation:** `85%`
- **Real-content optics:** Sibling L3–L5 overlays sample `StarXLiveContentLayerState` (`GraphicsLayer`) with `drawRect(colors.canvas)` backing before `drawLayer(...)` on desktop so empty resize edges never bleed `#000` into frosted Light capsules.

## Owner-Approved Motion Defaults
- **Speed:** `65%` · **Elasticity:** `25%` · **Spatial Depth:** `75%` · **Liquid Morph:** `85%`
- **Physics:** Adaptive springs (`StarXMotion`) honoring `reducedMotion` (replaces springs with crisp crossfades and static Core states).

## Themes (8), Accents (6), Densities (3), Core Identities (6)
- **Themes:** `Light` (Porcelain `#F1F2F5`), `Dark` (Obsidian `#08090C`), `System`, `True OLED` (`#000000`), `Custom`, `Scheduled`, `Per-Workspace`, `High Contrast` (pure `#FFFFFF` Light / `#000000` Dark).
- **Accents:** `Emerald` (default `#4ADEA5` dark / `#067659` light), `Ocean`, `Sky`, `Amber`, `Titanium`, `Violet`.
- **Navigation Icons:** Bumped for crispness & discoverability (`26dp` desktop dock / rail, `24dp` compact phone dock, monochrome plinth-free).
- **Core (`PRISM` default):** 11 observable states (`Idle`, `Listening`, `Processing`, `Retrieving knowledge`, `Executing a tool`, `Waiting for approval`, `Collaborating`, `Completed`, `Paused`, `Error`, `Offline`) with explicit `Preview` vs global workspace state labeling.
- **Typography:** Static OFL `Space Grotesk` (display/KPIs, `tnum`), `Geist Sans` (UI/body), `Geist Mono` (timestamps/IDs/traces).

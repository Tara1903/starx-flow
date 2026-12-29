# StarX Liquid V5 — Creative Direction & Architectural Thesis

**Updated:** 2026-12-27 | **Selected Concept:** **Concept C (`Layered Translucent Studio`) + Concept A (`Editorial Living OS`)** typographic & brief-first discipline.
**Rejected Global Shell:** Concept B (`Spatial Command Canvas`) — rejected as full-app shell due to GPU frame-rate collapse (V4 hit 44 FPS / 49% jank), mobile/foldable clutter, and a11y risk; spatial node graphs are reserved strictly for `Automation` (flow view) and `AI Workforce` (`Topology` view).

## Independent V4 Baseline Critique (`3.90 / 10` Weighted)
The independent `gsd-ui-auditor` (`5bc8fa77`) audited all 44 V4 screenshots plus the V3/V4 Direct3D profiles and graded V4 **`3.90 / 10`** (Visual Originality `3.5`, Material `4.0`, Motion `1.5` unverified, Usability `5.5`, Responsive `5.5`, Device-Specific `2.5`, Performance `3.0`, A11y `5.0`, Consistency `4.5`, Personalization `4.5`).
Every single V4 defect is targeted directly across V5.1–V5.8.

## Three-Plane Optical Hierarchy (Strict Discipline)
1. **Plane 0 — Living Atmospheric Canvas:**
   - **Dark:** Obsidian-graphite (`#0A0D12`) with subtle architectural horizon depth (slate-blue zenith, whispered nocturnal emerald bottom-right) so floating glass actually refracts light and tone.
   - **Light (Fixed!):** Cool **Glacial Porcelain (`#E4ECF4`)** with soft cerulean-mist and pale glacial-sage atmospheric planes — never flat hospital white.
   - **True OLED:** Pure `#000000` canvas, zero background glow, crisp `0.5dp` hairline glass edges.
2. **Plane 1 — Editorial & Precision Content Stage:**
   - Mixes **borderless open typography** directly on the canvas (hero briefing, massive `tnum` revenue figure, open hairline metric strip, vertical timeline) with calm matte tonal panels (`SOFT` / `SOLID`) for dense data, threads, tables, and ledgers. Zero card-soup uniformity!
3. **Plane 2 — Selective Optical Liquid Glass V5 (`<= 2` focal regions/frame!):**
   - Exact analytical `sdRoundBox` SDF normal, proportional Snell lens lip (`6–14px`), single-pass 3-tap dispersion, `1.22x` vibrancy lift, razor-thin `0.5dp` directional specular rim, high transmission (`CLEAR` 91%, `SCULPTED` 84%, `FROSTED` 54–64%).
   - Reserved exclusively for: **Floating Dock / Rail**, **Active Overlay (App Launcher / Command Palette / Reveal Chrome)**, and **`StarXIntelligenceCore` hero lens**.

## Unified Brand & Module Glossary (Zero Naming Drift)
| Destination | Page Title | Launcher / Dock Label | Icon Palette |
|---|---|---|---|
| `DASHBOARD` | Workspace name (e.g. *Apex Dental Studio*) | `Home` | Emerald prism |
| `INBOX` | `Inbox` | `Inbox` | Ocean glass envelope |
| `CRM` | `CRM` | `CRM` | Teal orbital nodes |
| `CALENDAR` | `Calendar` | `Calendar` | Cobalt stacked sheet |
| `ORDERS` | `Orders & Billing` | `Orders` | Graphite sealed parcel |
| `TASKS` | `Tasks` | `Tasks` | Titanium check plane |
| `WORKFORCE` | `AI Workforce` | `Workforce` | Titanium dual agent nodes |
| `AUTOPILOT` | `Autopilot` | `Autopilot` | Emerald orbital compass *(NOT StarX logo!)* |
| `SXIE` | `Intelligence Engine` | `SXIE` | Ocean faceted crystal |
| `KNOWLEDGE` | `Knowledge` | `Knowledge` | Teal stacked folios |
| `PLAYGROUND` | `StarX Intelligence` | `Ask StarX` | Sculpted Intelligence Core |
| `AUTOMATION` | `Automation` | `Automation` | Amber signal pathway |
| `CONNECT` | `Connect` | `Connect` | Cobalt bridge rings |
| `ANALYTICS` | `Analytics` | `Analytics` | Ocean stepped bars |
| `NOTIFICATIONS` | `Notifications` | `Alerts` | Amber bell dome |
| `SETTINGS` | `Settings` | `Settings` | Graphite precision aperture |
| `DESIGN_LAB` *(dev-only)* | `Design Lab (Dev)` | `Design Lab` | Titanium prism *(hidden when `!allowDesignLab`)* |

## Typography & Glyph Integrity
- **Real static OFL TTF weights** (fixes CMP 1.7.3 variable-font `wght=400` collapse!): `Space Grotesk` (400/500/600/700 display/headings), `Geist Sans` (400/500/600/700 UI/body), `Geist Mono` (400/500 codes/shortcuts/telemetry).
- **Missing glyph fix:** Fontsource Latin subsets omit `→` (`U+2192`). Replace inline arrow literals with native Compose vector icons (`Icons.AutoMirrored.Rounded.ArrowForward` / `ChevronRight`) so ZERO fallback glyphs render.

## Honest Capability Gating (Tier C)
Voice input, image/file multimodal upload, AI-generated UI layouts, ML long-horizon forecasting, memory editing, cloud layout sync, and drag-and-drop workflow mutation remain honestly marked **Not enabled** — zero fabricated live data or simulated hidden CoT.

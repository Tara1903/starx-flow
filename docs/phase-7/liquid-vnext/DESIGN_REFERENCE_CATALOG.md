# StarX Liquid — Verified Design Reference & Dependency Catalog

**Verified Date:** 2026-12-26 | **Zero dependencies added during Stages A–D.** All additions require Stage E approval, pinned version, license notice, and benchmark proof.

## 1. Upstream Rendering, Charting, Font & Icon Evaluation

| Candidate | Upstream / Docs | License | KMP Compatibility | Stage F Decision |
|---|---|---|---|---|
| **Existing `StarXGlassEngine` (Desktop SkSL + Android AGSL)** | In-repo `mobile/design-system/` | Internal | Android API 29–36, Desktop JVM (Win/Linux/macOS), iOS stub | **Keep as primary foundation.** Already achieves `DIRECT3D` `16.64 ms` avg / `60 fps` / `277 ms` build + real API 36 AGSL `GraphicsLayer` refraction. Upgrade shader math to 100/57/70/35 params + living lighting + merge/separate. |
| **`chrisbanes/haze` (Haze 2.x)** | https://github.com/chrisbanes/haze | Apache 2.0 | Advertises Android, Desktop, iOS, macOS (`hazeGlass` refraction/blur/tint) | **Benchmark-only before adoption.** Compare against upgraded `StarXGlassEngine` on identical 1/5/stress scenes (GPU frame time, memory, visual optics). Never blindly replace working engine. |
| **`Kyant0/AndroidLiquidGlass` (`io.github.kyant0:backdrop`, `kmp` branch)** | https://github.com/Kyant0/AndroidLiquidGlass | Apache 2.0 | Newer Kotlin/CMP toolchain on `kmp` branch | **Reference-only first.** Study SDF lens/dispersion/vibrancy math without upgrading the whole project's pinned Kotlin `2.1.20` / CMP `1.7.3` toolchain. |
| **`patrykandpatrick/vico` `3.4.0`** | https://github.com/patrykandpatrick/vico | Apache 2.0 | Compose Multiplatform (Android, Desktop, iOS, Web) | **Recommended candidate for Stage F interactive charts** (line/area/comparison w/ crosshair & accessible table fallback). Do NOT add to `wearApp` or `tvApp` unless needed. Verify exact Kotlin `2.1.20` / CMP `1.7.3` compatibility before pinning. |
| **Geist Sans & Geist Mono (`vercel/geist-font`)** | https://github.com/vercel/geist-font | SIL OFL 1.1 | Bundle `.ttf`/variable font resources in `composeResources` + license | **Adopt in Stage F.** Verify variable weight vs static weights on Skia & Android `Typeface` + `tnum` alignment + Indic/Arabic/CJK system fallback. |
| **Space Grotesk (`floriankarsten/space-grotesk`)** | https://github.com/floriankarsten/space-grotesk | SIL OFL 1.1 | Bundle `.ttf` in `composeResources` + license | **Adopt in Stage F** strictly for restrained display headings & focal KPI (`500–600`). |
| **Lucide Icons (`lucide-icons/lucide`)** | https://github.com/lucide-icons/lucide | ISC (+ Feather notice) | Convert selected 18–20dp strokes to `ImageVector` (zero bloat!) | **Adopt selectively in Stage F** for crisp `1.75–2dp` outline utility icons; author original layered module icons separately (do NOT pull `materialIconsExtended` into Wear/TV!). |

## 2. Official Platform & Design References (Read-Only)
- Apple Liquid Glass overview, HIG Design Principles & Materials (`developer.apple.com/documentation/TechnologyOverviews/liquid-glass`, `.../human-interface-guidelines/`) — optical layering & hierarchy principles only; zero asset copying.
- Android AGSL & Compose Graphics Modifiers (`developer.android.com/develop/ui/views/graphics/agsl`), Adaptive Canonical Layouts, Compose Focus.
- Skia SkSL Runtime Effects (`skia.org/docs/user/sksl/`).
- Compose Desktop Top-Level Windows Management (`kotlinlang.org/docs/multiplatform/compose-desktop-top-level-windows-management.html`).
- Microsoft WinUI Title Bar & Snap Guidance (`learn.microsoft.com/en-us/windows/apps/design/controls/title-bar`) — design & Win32 UX reference (native Snap requires Win32 interop checks; Compose undecorated alone is insufficient).

## 3. Product Reference Mapping (Principles Only — Zero Cloning)
- **Operating shell:** Apple optical separation + Windows native Snap/caption controls.
- **Launcher / Command Palette:** Raycast speed/clarity + OS app launcher icon grid.
- **Dashboard:** Mercury / Ramp editorial Bento typography & quiet neutral surfaces.
- **Inbox:** Linear / Intercom 3-pane focused messaging + sticky composer.
- **CRM:** Attio clean relationship tables/Kanban & activity chronology.
- **Calendar:** Fantastical-style agenda/week clarity.
- **AI Workforce / Intelligence:** Original StarX hybrid orb/network/timeline (actual verified backend status only).

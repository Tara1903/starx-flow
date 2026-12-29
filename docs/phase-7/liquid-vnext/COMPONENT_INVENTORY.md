# StarX Liquid vNext — Component Inventory

**Date:** 2026-12-26 | **Location Target (Stage F):** `mobile/design-system/` (primitives) & `mobile/app-ui/` (shell/module composites). **Zero hardcoded hex in feature screens.**

## 1. Existing Primitives (`mobile/design-system/`) — Upgrade vs. Replace
| Existing Component | Stage F Action | vNext Replacement / Upgrade |
|---|---|---|
| `StarXGlassEngine` / `StarXLiquidShader` | **Upgrade** | Cool neutral quartz/graphite tint, `100/57/70/35` params, soft rim dispersion, caustics, `smin` morph, 6 materials, 5 quality tiers |
| `StarXBackdropContainer` | **Upgrade** | Layer-1 bounded backdrop cache + 4×4 adaptive luminance sampling + wallpaper scrim |
| `StarXTheme` / `StarXColors` | **Replace tokens** | All 8 appearance modes, 5 concrete palettes, Geist Sans/Mono + Space Grotesk, 3 density scales |
| `StarXLiquidComponents` (cards/buttons/pills) | **Refactor** | Separate `Solid` / `Soft` / `Frosted` / `Clear` / `Sculpted` / `Accessible` variants; fix dark CTA energy (D-L05) |

## 2. New Design-System Primitives (Stage F)
1. **`StarXEnvironmentBackdrop`:** Neutral gradient / curated / custom / animated (opt-in) Layer-1 canvas + mandatory contrast scrim + optional `<=6dp` parallax.
2. **`StarXLiquidSurface`:** Unified container enforcing the 3-layer rule, 2-focal-layer counter (debug warning if exceeded!), `opticalIntensity`, sharp post-refraction foreground slot.
3. **`StarXModuleIcon`:** Original layered rounded-square module icon family (**15+ modules**, cool neutral/teal/ocean/emerald gradients, subtle inner specular rim, light/dark/mono/tinted/HC variants — zero Material flat icons or unmotivated violet).
4. **`StarXUtilityIcon`:** Bundled **Lucide (ISC)** 18–20dp outline icons (`1.75–2dp` stroke), mirrored for RTL directional glyphs.
5. **`StarXCircularAvatar`:** Clean circular avatar + fallback monogram + presence dot (**fixes concept's square `.iconbox` clipping bug**).
6. **`StarXStatusChip` & `StarXSyncChip`:** Quiet inline pill replacing `v7-final`'s giant full-width blue sync banner (`2 pending · Sync`).
7. **`StarXEditorialMetric`:** Open hairline-divided inline KPI strip + focal `Space Grotesk` `tnum` headline metric (`-0.02em` tracking).
8. **`StarXNativeChart`:** True Compose `Canvas` spline/area + comparison baseline chart (never stretched SVG!), unscaled Compose axis/legend text, `0`-anchored currency ticks, `>=16dp` right pad, crosshair scrub tooltip, toggleable **accessible data table**. *(Evaluate `Vico 3.4.0` vs custom Compose `Canvas` in Stage F — exclude from Wear/TV.)*
9. **`StarXOrb`:** Adaptive StarX Intelligence identity supporting 4 visual styles (`Orb`, `Neural Network`, `Energy Field`, `Symbol`) driven by live idle/thinking/streaming/paused state.
10. **`StarXButton` / `StarXIconButton` / `StarXTextField` / `StarXSelect` / `StarXSegmentedControl` / `StarXToast` / `StarXEmptyState` / `StarXHonestUnavailableCard`:** All enforcing `>=48dp` Android touch target, keyboard focus rings (`focus` token), and WCAG AA/AAA states.

## 3. Shell & Navigation Composites (`mobile/app-ui/`)
1. **`StarXDesktopWindowHost` (`desktopApp`):** Undecorated immersive frame, native Win32 caption/Snap/resize/drag/tray/monitor-memory interop.
2. **`StarXAutoRevealTopBar`:** `10dp` edge dwell trigger (`100ms`/`350ms`), `48dp` frosted bar, `Alt+Shift+T`, dedicated safe transition (zero overlap over workspace header!), subtle dismissible first-launch hint.
3. **`StarXFloatingDock`:** Bottom-center (configurable left/right/auto-hide) `60dp` frosted optical dock, 7–9 pinned items desktop (including folded **`Ask StarX` orb** seat!) / 5 compact, `1.0→1.12` spring magnification, `smin` active dot/pill (`8dp` bottom pad!), badges, drag reorder, folder popovers, live peek preview.
4. **`StarXCompactRail`:** Calm 6–7 icon floating rail + Apps button for tablet/foldable (replaces `v7-final`'s cramped 18-icon rail).
5. **`StarXAppLauncher`:** Centered **5×3 balanced grid (`15` tiles, zero orphans)** + search bar + category grouping (`Core`, `Intelligence`, `Business`, `System`) + pin-to-dock drag.
6. **`StarXCommandPalette`:** Centered max `640dp` desktop / safe sheet mobile (`Ctrl/Cmd+K`), separated **`Search`**, **`Actions`**, **`Recents`**, **`Navigation`** sections, highlighted active row, keyboard shortcut badges, natural-language routing fallback.
7. **`StarXBentoGrid`:** 12-column desktop / adaptive reflow Bento layout engine (`7/5` + `5/4/3`), drag/drop reorder, snap resize, Undo/Reset, role presets.
8. **`StarXPiPCompanion`:** Detachable floating `Ask StarX` orb/mini-window activated ONLY during active voice/agent execution (respects 2-focal-layer cap!).

## 4. TV & Watch Specific Components
- **`StarXTVMissionControl` (`tvApp`):** Read-only 10-foot hero, 4 KPIs, unstretched `Canvas` chart, Workforce summary, D-pad focus (`<=1.03x`), burn-in shift, pairing/freshness footer — **zero `...` menus or editing actions**.
- **`StarXWatchCompanion` (`wearApp`):** Circular safe-area `ScalingLazyColumn`, 1 primary count/metric + **max 2** compact centered stacked action pills (icon+label grouped), rotary scroll, phone handoff.

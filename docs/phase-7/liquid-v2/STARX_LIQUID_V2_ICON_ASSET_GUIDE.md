# StarX Liquid V2 — Icon & Visual Asset Guide

**Status:** Design Approval Gate (`awaiting-owner-approval`) | **Updated:** 2026-12-27 | **Baseline Code Checkpoint:** `f99e8568ecdf91be623ae3fcf911ef44626d0721`

## 1. Original Four-Point Brand Mark
The four-point curved StarX diamond (`M12 1.8C13.1 7.6 16.4 10.9 22.2 12…`) is **reserved strictly for the StarX Flow brand mark** (`topbar`, auth header, TV header, OS app icon). It must **never** be reused as the `Autopilot` module icon or generic sparkle bullet.

## 2. 17 Sculpted Freeform Optical Module Icons
V5 placed icons inside nearly identical rounded gradient squircles. V2 gives every module a **unique freeform geometric silhouette** designed on a `29×29` viewBox with balanced optical weight, translucent layered planes, and crisp `1.1–2.0px` strokes — **zero uniform background boxes**.

| # | Module ID | Distinct Silhouette Metaphor | Dark Primary | Light Primary |
|---|---|---|---|---|
| 1 | `home` | Asymmetric Bento horizon frames | `#4ADEA5` | `#067659` |
| 2 | `inbox` | Layered chat message bubble stack | `#56CCF2` | `#0284C7` |
| 3 | `crm` | Connected triangular node constellation | `#2DD4BF` | `#0F766E` |
| 4 | `calendar` | Rounded date tile with header lugs & highlighted slot | `#60A5FA` | `#1D4ED8` |
| 5 | `orders` | Isometric faceted parcel cube | `#94A3B8` | `#334155` |
| 6 | `tasks` | Tilted rounded check plate + accent dot | `#A3B8CC` | `#334155` |
| 7 | `workforce` | Twin interlocking hexagonal AI agent badges | `#7DD3FC` | `#0369A1` |
| 8 | `autopilot` | Dashed orbital compass aperture + angled needle *(zero collision w/ brand star)* | `#4ADEA5` | `#067659` |
| 9 | `sxie` | Nested concentric hexagon neural engine | `#38BDF8` | `#0284C7` |
| 10 | `knowledge` | Offset stacked document folios | `#2DD4BF` | `#0F766E` |
| 11 | `intelligence` | Diamond prism nested inside elliptical lens | `#6EE7B7` | `#067659` |
| 12 | `automation` | S-curve Bezier flow wire bridging 3 nodes | `#F2C067` | `#B45309` |
| 13 | `connect` | Interlocking twin MCP portal rings | `#818CF8` | `#4338CA` |
| 14 | `analytics` | Rising 3-column bar array + dashed trajectory | `#38BDF8` | `#0369A1` |
| 15 | `alerts` | Sculpted acoustic bell + status beacon | `#F2C067` | `#B45309` |
| 16 | `settings` | Precision 4-axis aperture dial | `#CBD5E1` | `#334155` |
| 17 | `design_lab` | Optical triangular prism refracting split rays | `#C4B5FD` | `#6D28D9` |

## 3. All 7 Icon Variants (Master Sheet: `renders/system-icons-17x7-master.png`)
1. **Color Dark:** Translucent luminous fills on `#0E1015` Obsidian.
2. **Color Light:** Deepened mineral pigments (`>= 4.5:1` where stroked) on `#FFFFFF` Porcelain.
3. **Monochrome:** Single `currentColor` stroke/fill for compact menus, toolbars, notifications, and TV headers.
4. **Tinted Sky:** Unified `#7CC4FA` workspace tint mode.
5. **Tinted Violet:** Unified `#C4B5FD` workspace tint mode.
6. **High Contrast:** Pure `#FFFFFF` on `#000000` (and `#000000` on `#FFFFFF` in HC Light).
7. **Active / Selected:** Subtle drop halo (`8px`, `33%` alpha) + paired dock pip beneath active module.

## 4. StarX Intelligence Core V2 — 5 Forms × 10 Observable States
Replaces V5's golden Saturn planet orb with co-planar architectural optical geometry (`renders/intelligence-5-forms-10-states.png`):
- **Forms:** `Crystal Prism` *(flagship default)*, `Harmonic Lattice`, `Harmonic Field` *(co-planar, zero tilted ring)*, `Aperture Mark`, `Agent Polyhedron`.
- **10 Strictly Observable States (zero hidden chain-of-thought!):**
  `idle`, `listening`, `processing`, `executing`, `collaborating`, `awaiting_approval` *(amber dashed rim)*, `completed` *(solid emerald ring)*, `interrupted` *(cool muted slate)*, `error` *(red ring)*, `speaking` *(ice-violet shift)*.

## 5. System State Illustrations & Concept Artwork Plates
- **5 Sculpted Optical Vector Illustrations:** `empty`, `error`, `offline`, `gated`, `maintenance` (`renders/module-states-all.png`).
- **2 Concept Artwork Macro Material Plates** *(labeled strictly `Concept artwork` — never claimed as real-time native shader output!)*:
  - `concept-artwork/starx-crystal-dark-study.jpg` (`487,805 B`)
  - `concept-artwork/starx-porcelain-light-study.jpg` (`388,885 B`)

## 6. Asset Rules for Native Handoff
- Author icons as pure Compose Multiplatform `ImageVector` / Android VectorDrawable / SwiftUI `Shape` paths — zero bitmap PNGs for icons at UI scale.
- Never place unicode arrow glyphs (`→`, `↗`, `□`) inside text strings; use vector icons.
- Zero copied Apple SF Symbols on non-Apple platforms; use SF Symbols exclusively inside native iOS/macOS/tvOS/watchOS source when appropriate.

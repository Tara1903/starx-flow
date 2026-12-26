# StarX Liquid vNext — Design Tokens Specification

**Date:** 2026-12-26 | **Seed Source:** `docs/phase-7/design-handoff-reference/STARX_LIQUID_DESIGN_TOKENS.json` (`SHA-256: C945F787…C906`) | **Units:** `dp` layout, `sp` text, `ms` motion.
**Rule:** Zero hardcoded hex literals inside feature screens (`app-ui`, `wearApp`, `tvApp`); all colors, radii, spacing, typography, optics, and motion reference `StarXLiquidTheme.*`.

## 1. Brand Seeds & Default Accent Policy
- **Seeds:** Emerald `#10B981` (default brand accent), Frost `#F7F8FA`, Obsidian `#09090B`.
- **Optional Personalization Seeds:** Sky `#38BDF8`, Violet `#A78BFA` (never default chrome tint!).
- **Critic Correction (from `5727fc2f`):** Default module icons & agent emblems (`CRM`, `Knowledge`, `Operations agent`) MUST avoid unmotivated lavender/violet; use cool slate-teal, deep ocean, and titanium neutral palettes unless the user selects Sky/Violet personalization.

## 2. Five Concrete Color Palettes (8 Appearance Modes)
Modes: `Light`, `Dark`, `System`, `True OLED`, `Custom`, `Scheduled`, `Per-workspace`, `High Contrast`.
*(Solid contrast baselines from `VALIDATION_REPORT.md` + local spot-checks by `5727fc2f` — **all live-glass and custom-accent combinations require runtime composited verification in Stage F.**)*

| Role | Dark | Light | True OLED | HC Dark | HC Light |
|---|---|---|---|---|---|
| `canvas` | `#0D1016` | `#EEF3F8` | `#000000` | `#000000` | `#FFFFFF` |
| `surface` | `#171C24` | `#F8FAFC` | `#0D1016` | `#090909` | `#FFFFFF` |
| `surfaceRaised` | `#202630` | `#FFFFFF` | `#141922` | `#171717` | `#F4F4F4` |
| `surfaceHover` | `#282F3A` | `#E4EBF2` | `#202630` | `#262626` | `#E9E9E9` |
| `textPrimary` | `#F4F7FA` | `#14212D` | `#F7F9FA` | `#FFFFFF` | `#000000` |
| `textSecondary` | `#B4BECC` | `#3A4B5A` | `#B4BECC` | `#E7E7E7` | `#111111` |
| `textMuted` | `#95A1B2` (`6.53:1`) | `#516474` (`5.86:1`) | `#95A1B2` | `#CACACA` | `#333333` |
| `separator` | `#353E4B` | `#CAD4DF` | `#353E4B` | `#B0B0B0` | `#585858` |
| `accent` | `#4ADEA5` (`10.0:1`) | `#067659` | `#4ADEA5` | `#72FFD3` | `#00553A` |
| `actionFill` | `#0E8F69`* | `#067659` | `#0E8F69`* | `#72FFD3` | `#00553A` |
| `onAction` | `#040C08`* (`4.85:1`) | `#FFFFFF` (`5.61:1`) | `#040C08`* | `#000000` | `#FFFFFF` |
| `focus` | `#75F1CB` | `#056646` | `#75F1CB` | `#FFFFFF` | `#000000` |
| `success` | `#4ADEA5` | `#096B4E` | `#4ADEA5` | `#72FFD3` | `#00553A` |
| `warning` | `#F4C064` | `#92400E` | `#F4C064` | `#FFE28B` | `#713600` |
| `error` | `#FF8792` | `#AB273D` | `#FF8792` | `#FF9DA8` | `#8B0027` |
| `info` | `#8BC9F7` | `#155B91` | `#8BC9F7` | `#A4D8FF` | `#003B7C` |

> **\*Owner Decision D-L05 (CTA Energy):** Dark `#040C08` on `#0E8F69` passes AA (`4.85:1`) but looks muted; `#FFFFFF` on `#0E8F69` fails AA (`4.08:1`). Proposed Stage F improvement: either `#067659` + `#FFFFFF` (`5.61:1`) OR `#4ADEA5` + `#04110B` (`>9:1`).

**Solid-pair minimums (upstream verified):** Dark `>=4.85:1`, Light `>=5.10:1`, OLED `>=4.85:1`, HC Dark `>=7.67:1`, HC Light `>=7.33:1` (145 pairs tested).

## 3. Typography Tokens (SIL OFL 1.1 Bundled + System Fallback)
- **Families:** `Geist Sans` (UI, body, labels, proportional metrics w/ `fontFeatureSettings = "tnum"` when aligned), `Space Grotesk` (display/hero/focal KPI only), `Geist Mono` (trace IDs, code, technical logs only), native Noto/system fallback for Indic/Arabic/CJK.
- **Tracking correction (critic fix):** Relax HTML concept's `-0.065em`/`-0.061em` down to:
  - Display / Hero: **`-0.025em` to `-0.032em`** (clean, airy, zero glyph collision)
  - Focal KPI (`tnum`): **`-0.02em`**
  - Body / Labels: `0.0em` (tabular where columns align)

| Role | Family | Compact (`sp`) | Large (`sp`) | Weight | Line Height |
|---|---|---:|---:|---:|---:|
| `display` | Space Grotesk | `30` | `42` | `500` | `1.10` |
| `page` | Space Grotesk | `28` | `36` | `550` | `1.15` |
| `section` | Geist Sans | `19` | `22` | `600` | `1.25` |
| `metric` | Space Grotesk (`tnum`) | `34` | `42` | `500` | `1.06` |
| `body` | Geist Sans | `15` | `14` | `400` | `1.45` |
| `action` | Geist Sans | `14` | `14` | `550` | `1.25` |
| `label` | Geist Sans | `13` | `12` | `500` | `1.35` |
| `caption` | Geist Sans | `12` | `12` | `400` | `1.35` |
| `tvHeading` / `tvBody` | Space Grotesk / Geist | — | `42–56` / `24–32` | `550` / `450` | `1.12` / `1.35` |

- **Density Modes:** `Compact` (`×0.88` padding), `Comfortable` (`×1.0` default), `Spacious` (`×1.14`), `Adaptive/Custom`. Dynamic OS font scaling honored (`1.0x`–`2.0x`).

## 4. Spacing, Geometry & Shell Dimensions
- **4dp scale:** `0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80`.
- **Gutters:** Compact `16dp`, Large `32dp`, TV safe margin `56dp` (`48–64dp`), Watch `8dp` (+ circular inscribed safe inset).
- **Clearance (critic fix):** Desktop bottom scroll/Bento clearance **`96dp`**; Compact bottom clearance **`88dp` + IME/nav inset**.
- **Touch targets:** Android minimum **`48dp × 48dp`**; Desktop icons `20dp` (hit box `36–40dp`), Dock icons `40dp`.
- **Radii (continuous rounded-rect / squircle where supported):** `panelRadius = 14dp`, `dialogRadius = 24dp`, `glassRadius = 26dp`, `dockRadius = 30dp`, `pill = height / 2`.
- **Borders:** `1dp` subtle outline (hairline neutralized opacity — never neon cyan/mint glow).
- **Dock & Chrome:** `dockHeight = 60dp` (52–64 range), `desktopDockMargin = 16dp`, `desktopDockItems = 7–9` (8 default incl. folded `Ask StarX` orb), `compactDockItems = 5`, `windowRevealArea = 10dp`, `desktopToolbarHeight = 48dp`, `commandMaxWidth = 640dp`, `authMaxWidth = 460dp`.
- **Micro-geometry caps:** `hoverScale = 1.025`, `dockMagnificationCap = 1.12`, `parallaxMaxDp = 6`, `tiltMaxDeg = 2`.

## 5. Optical, Motion & Acceptance Seed Constants
- **Owner Optical Params (normalized visual prefs):** `transmission = 1.00`, `thickness = 0.57`, `refraction = 0.70`, `reflection = 0.35`, `curvature = adaptive`, `placement = selective`, `lighting = living`, `maxDefaultConcurrentFocalOpticalLayers = 2`.
- **Owner Motion Params:** `speed = 0.65`, `elasticity = 0.25`, `spatialDepth = 0.75`, `liquidMorph = 0.85`, `massSeed = 1.0`, `dampingRatio = 0.80..1.00`.
- **Performance Targets:** Cold useful frame `<=2000ms`, warm `<=1000ms`, `60 fps` (`16.67ms`) standard / native `120 Hz` (`8.33ms`) when sustainable, jank `<=1%`.
- **Acceptance Weights:** Originality `15%`, Optics `12%`, Usability `12%`, Motion `10%`, Responsiveness `10%`, Device-specific `10%`, Performance `10%`, Accessibility `8%`, Consistency `8%`, Personalization `5%` — Target `>=9.7/10` (never `10/10`).

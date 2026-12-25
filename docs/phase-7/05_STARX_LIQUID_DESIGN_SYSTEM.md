# 05 — StarX Liquid Design System Plan

## 1. Identity & Design Direction
Original **StarX Liquid** optical system preserving StarX Flow's brand logo (`public/logo.svg`, `starx_sign_in_emblem.png`), Chromatic Spatial emerald accents (`#10B981`, `#06634A` light contrast-verified, `#34D399` dark), and independently authored **Light**, **Dark**, and **System** themes. Zero cloning of proprietary Apple UI, SF Pro, or SF Symbols on non-Apple platforms.

## 2. Skills & Reference Methodology
- **Available locally & to read before M03:** `frontend-design`, `design-system-starter`, `design-taste-frontend`, `accessibility`, `apple-design` (reference only), `gsd-ui-phase`, `gsd-ui-review`.
- **Not installed:** `ui-ux-pro-max` (compensated via installed design/a11y skills + Compose M3 Adaptive & HIG reference analysis).

## 3. StarX Glass Engine & Quality Tiers
- **Reserved for interactive layers:** floating navigation bar/rail, segmented controls, command palette, toolbars, context menus, focus indicators. Dense tables, inbox transcripts, CRM forms, invoices, and analytics use **stable readable content surfaces**.
- **Material variants:** `Clear`, `Tinted`, `Frosted`, `Solid`, `Spatial`.
- **Quality tiers (adaptive with thermal/battery/jank hysteresis):** `Ultra` (full AGSL/SKSL refraction + Fresnel + dispersion + specular), `High`, `Balanced`, `Efficiency` (lightweight translucent/solid for Wear/TV/low-end). Reduced transparency forces solid legible material; reduced motion disables decorative springs.
- **Billing MoR Alignment (`D-705`):** All subscription/upgrade surfaces use **Creem** checkout (system browser only); Polar is permanently retired (`HTTP 410`).
- **Hard M03 Gate (Before Broad UI Rollout):** Build bounded optical prototype on **Android (`Pixel_10_Pro_XL` AVD / S22 if available)** and **Windows Compose Desktop** proving live refraction/displacement, moving specular highlights, optical thickness, clipping, and readable contrast vs blur-only baseline — with captured screenshots/video and frame timings. Apple Metal/SKSL source plan only.

## 4. Typography, Iconography, Layout & Motion
- **Font:** Licensed open font (`Inter` / `Geist` + tabular numerals for metrics/currencies); zero proprietary SF fonts on non-Apple targets.
- **Icons:** Lucide-style consistent stroke vector set (original/open-licensed).
- **Adaptive Width Classes (to validate in M04):** `<600 dp` compact · `600–839` medium · `840–1199` dual pane · `1200–1599` expanded multipane · `>=1600` desktop pro workspace.
- **Motion Start Points (interruptible, velocity-aware springs):** press `80–160ms`, tab morph `250–400ms`, shared-element `250–400ms`, sheets `300–450ms`, menu `180–280ms`, theme `350–500ms`, new message `150–250ms`, search morph `250–350ms`. Idle offscreen animation suspended.
- **Design Lab (`design-lab/`):** Internal non-production showcase of all materials, tiers, themes, busy-backdrop contrast, refraction scenes, states, motion, adaptive layouts, and benchmark harness (zero customer data).

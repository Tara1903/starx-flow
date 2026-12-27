# StarX Liquid V2 — Six Signature Materials Library

**Updated:** 2026-12-27 | **Owner Preferences Preserved:** Frosted · Transparency `100%` · Apparent thickness `57%` · Refraction `70%` · Reflection `35%` · Adaptive curvature · Selective placement · Living lighting.

| # | Material | Role / Placement | Dark Spec | Light Spec | Optical Characteristics | Never Use For |
|---|---|---|---|---|---|---|
| **1** | **StarX Crystal** | Floating dock, bridge, window controls, contextual floating pills | `linear(white 7.8% -> #101319 42% -> white 3.2%)`, `blur(22px) sat(1.38)`, `0.75px` `white 16%`, dual shadow + inset specular top/bounce | `linear(white 72% -> #F7F8FA 48% -> #EBEFF5 56%)`, `0.75px` `ink 10%`, crisp `white 96%` top rim, soft diffused shadow | High central transmission, native SDF refraction planned post-gate (**prototype uses CSS `backdrop-filter` approximation**), thin Fresnel catch-light | Dense tables, message threads, long forms |
| **2** | **StarX Frost** | Menus, Command Palette, App Launcher, dialogs, inspectors, bottom sheets | `rgba(16,19,26,0.72)`, `blur(28px) sat(1.22)`, `0.75px` `white 12%` | `rgba(255,255,255,0.78)`, `blur(28px) sat(1.22)`, `0.75px` `ink 9%` | Soft volumetric milkiness, strong foreground contrast (`>= 7:1` primary text), clean edge bevel | App canvas background |
| **3** | **StarX Obsidian** | Dark business content, records, CRM, Inbox, Calendar, Analytics, Docs | `#101217` base / `#151820` raised / `#1C202A` hover, `0.75px` `white 7.8%` | N/A (pairs with Porcelain) | Matte carbon precision, zero emerald tint, quiet luminance hierarchy | Floating dock chrome |
| **4** | **StarX Porcelain** | Light business content, records, CRM, Inbox, Calendar, Analytics, Docs | N/A (pairs with Obsidian) | `#FFFFFF` surface / `#F8F9FB` raised over `#F2F3F6` canvas, `0.75px` `ink 8.5%` | Cool neutral mineral paper, **zero saturated blue-green wash**, daylight contrast | Dark mode surfaces |
| **5** | **StarX Intelligence** | AI companion core, agent Polyhedron identities, observable status halos | Co-planar translucent crystal prism + emerald/ice core (`#4ADEA5` / `#7CC4FA`), state-shifted strictly by observable status | Deep mineral ink core with `#067659` / `#0369A1` refracted filaments | State-driven geometry, motion & rim arc (`10` observable states) — **zero golden Saturn planet!** | Decorative chrome / static badges |
| **6** | **StarX Void** | True OLED mode, focused distraction-free views, 10-ft TV mission control | Pure `#000000` canvas, `#090A0D` surface, zero ambient glow, `white 11%` rules | N/A (High Contrast Light uses `#FFFFFF` + `#000000` ink) | True pixel-off black savings, crisp high-legibility borders, burn-in drift on TV | Bright daylight laptop rooms |

## Optical Test Matrix
Every material is visually verified in `prototypes/index.html` (`Flagship G — Material & Component Showcase`) over:
- Plain canvas
- High-contrast text lines
- Smooth color gradients
- Vertical optical test bars (paired **Solid / Frost / Crystal / Intelligence** comparison!)
- Dark, Light, OLED, and High-Contrast modes.

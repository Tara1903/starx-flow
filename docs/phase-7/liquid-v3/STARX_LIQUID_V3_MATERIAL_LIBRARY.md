# StarX Liquid V3 — Material Library

## 1. Material Hierarchy & Placement Rules
Glass is earned through hierarchy. StarX Liquid V3 defines **six canonical surfaces** mapped across two layers:

| Layer | Material Token | Prototype Implementation | Native KMP Target | Permitted Usage |
|---|---|---|---|---|
| **Content** | `Mat.Canvas` | Solid `#08090C` / `#F1F2F5` + restrained ambient radial light | Solid Compose brush + subtle gradient | Fullscreen viewport backdrop |
| **Content** | `Mat.Content` | Opaque `#0F1116` / `#FFFFFF` + `0.75px` hairline | Opaque tonal surface (zero blur cost) | Bento cards, tables, inbox threads, forms, charts |
| **Content** | `Mat.Raised` | Opaque `#151820` / `#F7F8FA` + `0.75px` hairline | Elevated opaque tonal surface | Nested controls, KPI strips, agenda chips, inspector panels |
| **Optical** | `Mat.Crystal` | WebGL Mode 3 (`IOR 1.50` + RGB disp + Fresnel) / CSS blur fallback | AGSL/SkSL/Metal cached SDF capsule | Split Dock capsules, Intelligence bridge, `win-reveal`, PiP companion, toasts |
| **Optical** | `Mat.Frost` | WebGL Mode 4 (Snell + Gaussian buffer) / CSS heavy blur fallback | AGSL/SkSL/Metal frosted sheet | Command Palette (`Ctrl+K`), onboarding modal, auth cards, ambient AI overlay |
| **Fallback** | `Mat.SolidFallback` | Opaque `#151820` / `#FFFFFF` + crisp `1px` border | Solid surface + elevation shadow | Reduced-Transparency, HC modes, Android API <33, low-power / thermal fallback |

## 2. Five-Way Optical Comparison Benchmark
`prototypes/optics-lab.html` renders all five material states inside **one WebGL context** using 5 synchronized scissor viewports against identical un-squished backdrop pixels (`Composite`, `Checkerboard`, `Fine Text`, `Business Data`, `Moving Grad`, `Photo`):
1. **Solid:** Opaque matte reference card (baseline legibility, zero depth cues).
2. **Blur-Only:** Smooth Gaussian pre-blur + tint + `1px` border (fair baseline, zero ray bend).
3. **V2 Approx:** Smooth Gaussian blur + saturation boost + top specular rim (CSS approximation ceiling).
4. **V3 Volumetric Crystal:** Analytical `sdRoundBox` + `smin` + dome normal + Snell `IOR 1.50` + 3-tap dispersion + Schlick Fresnel + pointer specular.
5. **V3 Volumetric Frost *(Owner Default)*:** Same analytical refraction kernel sampling smooth Gaussian buffer for velvety diffused scatter — zero sparse-tap ghost letters.

## 3. Legibility & Contrast Rules
- **Never distort foreground text:** Refraction runs exclusively on the backdrop layer underneath text/icons.
- **No stacked glass-on-glass:** Maximum 1 floating optical layer over opaque content (or scrim-backed backdrop preview in Personalization Studio).
- **Zero green canvas wash:** Both Dark Obsidian and Light Porcelain keep optical tints strictly neutral (`rgb(17,19,24)` / `rgb(251,253,255)`).

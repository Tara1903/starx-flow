# StarX Liquid V5 — Optical Material Specification

**Updated:** 2026-12-27 | **Engine:** Retained `StarXGlassEngine` (Desktop Skia SKSL / Android AGSL + GraphicsLayer / Accessible Canvas Fallback)

## Owner-Approved Normalized Preferences
- Material: **Frosted**
- Transparency preference: **100%** (high optical clarity without sacrificing foreground legibility)
- Apparent thickness: **57%**
- Refraction: **70%**
- Reflections: **35%**
- Curvature: **Adaptive**
- Placement: **Selective** (`<= 2` concurrent focal optical surfaces per view — Dock + active Overlay/Orb)
- Lighting: **Living** (pointer-reactive draw-phase `lightPos` — zero recompositions!)

## V4 Material Failures Diagnosed in `StarXLiquidShader.kt`
1. `normalize(p)` radial vector bent pixels horizontally along the long edges of wide pills/docks instead of perpendicularly across the rounded bevel.
2. Oversized `bezelWidth = 11–22px` + opaque `specWeight (0.12/0.18)` + `rimWeight (0.16/0.22)` stacked under a `1dp` bright Compose `border()` produced a thick, cloudy, metallic soap-dish edge.
3. `coreMix = 0.74` for `FROSTED` killed backdrop transmission (`74%` opaque flat wash).
4. Zero saturation lift behind glass left Light mode looking flat and Dark mode looking grey/muddy.
5. `StarXBackdropContainer.android.kt` still rendered pre-V4 cyan/teal/amber washed orbs.

## V5 Shader Math Corrections (Applied in `StarXLiquidShader.kt` + Desktop/Android Engines)
- **Exact Analytical `sdRoundBox` Normal:**
  ```glsl
  float2 q = abs(p) - b + float2(r);
  float2 outerGrad = max(q, float2(0.0));
  float2 innerGrad = (q.x > q.y) ? float2(1.0, 0.0) : float2(0.0, 1.0);
  float2 n = sign(p) * normalize(length(outerGrad) > 0.001 ? outerGrad : innerGrad);
  ```
- **Proportional Snell Lens Profile:** `bezelWidth = clamp(min(halfSize.x, halfSize.y) * 0.24, 6.0, 14.0)`. Lens slope `slope = sqrt(max(0.0, 1.0 - (1.0 - bezel)^2))` bends light smoothly along the rounded lip and flattens cleanly across the glass face.
- **3-Tap Clean Chromatic Dispersion (no rainbow, 50% fewer GPU fetches!):**
  - Core interior samples `backdropSoft` with `1.22x` vibrancy saturation boost.
  - Bevel samples `backdrop` shifted along analytical `-n` with subtle clamped dispersion (`R=1.08, G=1.00, B=0.92`, zero neon fringe).
- **Razor-Thin Directional Specular & Bounce Rim:**
  - `borderWidth` reduced from `1.dp` → **`0.5.dp`** (ultra-crisp hairline), with grazing directional Fresnel catch-light along key `lightPos` (`alpha 0.20–0.28`) + subtle opposite bounce (`alpha 0.07`). Zero thick white perimeter!
- **Transmission Balance (readable foreground text GUARANTEED):**
  - `CLEAR`: `coreMix = 0.09` (dark) / `0.14` (light)
  - `SCULPTED`: `coreMix = 0.16` (dark) / `0.22` (light) + restrained caustic arc
  - `FROSTED`: `coreMix = 0.36` (dark) / `0.46` (light) + inner contrast protection
  - `SPATIAL`: `coreMix = 0.28` (dark) / `0.34` (light)
  - `SOFT` / `SOLID` / `ACCESSIBLE`: Calm opaque/matte fallback (zero unnecessary shader cost!)
- **Cool Frosted Light Mode Environment:** Glacial Porcelain (`#E4ECF4 → #EDF2F8`) with visible yet calm atmospheric depth pools (cerulean mist zenith, pale slate-sage horizon) so refractive glass visibly reads as **spatial depth** rather than flat white boxes.
- **OLED Mode:** Pure `#000000` canvas, zero ambient glow pools, razor-crisp hairline glass.

## Paired 4-Way Verification Matrix (`StarXDesignLabScreen`)
1. `SOLID` — Opaque precision reference surface
2. `BLUR-ONLY` — `BALANCED` quality tier (frosted blur, zero refraction)
3. `LIVE REFRACTIVE` — `HIGH` quality tier (analytical SDF bend + saturation boost)
4. `FULL VOLUMETRIC` — `SCULPTED` card + `ULTRA` (caustic arc + Fresnel rim + live pointer specular)

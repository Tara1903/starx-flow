# StarX Liquid vNext — Optical Rendering Architecture

**Date:** 2026-12-26 | **Existing Foundation Preserved:** `mobile/design-system/src/commonMain/kotlin/com/starxflow/designsystem/glass/StarXLiquidShader.kt`, `StarXGlassEngine.{android,desktop}.kt`, `StarXBackdropContainer.{android,desktop}.kt` (`DIRECT3D` `16.64ms/60fps` proven in `v7-final`, `Skia (OpenGL)` verified on Android API 36 emulator).

## 1. Strict Three-Layer Separation & Optical Budget
1. **Layer 1 — Environment:** Neutral obsidian/frost/OLED canvas (plus optional curated/custom wallpaper with mandatory contrast scrim). Rendered **once** to an offscreen backdrop cache (`SkImage`/`SkShader` on Desktop; `GraphicsLayer` / `RenderNode` on Android API 31+/33+).
2. **Layer 2 — Content:** `Solid` (Inbox threads, CRM cards, forms, data tables) and `Soft` (subtle translucent matte Bento cards over calm backdrop — zero nested glass refraction).
3. **Layer 3 — Interaction:** **Selective optical glass ONLY** — capped at **`maxDefaultConcurrentFocalOpticalLayers = 2`**!
   - Example default pair: **`Dock` (layer 1)** + **`Command Palette / App Launcher / Reveal Toolbar` (layer 2)**.
   - **Critic Fix (`5727fc2f`):** Because the HTML concept had **Dock + `Ask StarX` pill + Reveal Toolbar = 3 layers**, Stage F **folds the `Ask StarX` orb into the Dock** as a focal module seat (only detaching as a floating PiP orb when active & dock auto-recedes, or in Focus mode).
   - **Sharp Foreground Rule:** All icons, text, and focus rings composite **after** optical displacement in a separate un-refracted pass.

## 2. Six Material Types & Five Quality Tiers
| Material | Use | Shader Path |
|---|---|---|
| `Solid` | Threads, forms, tables, dense data | Flat surface token + 1dp hairline |
| `Soft` | Bento containers, secondary cards | Low-alpha neutral fill over Layer 1 + hairline |
| `Frosted Optical` (default) | Floating dock, revealed topbar, menus | Bounded blur + SDF refraction + Fresnel + subtle noise grain + adaptive neutral tint |
| `Clear Optical` | Media/wallpaper badges, minimal controls | Low blur, higher transmission & Fresnel rim |
| `Sculpted Optical` | `Ask StarX` orb, active pill morph | High-curvature thickness map, directional specular, stylized caustics, SDF smooth-union |
| `Accessible` | High Contrast / Reduced Transparency | Solid high-contrast surface + crisp 1.5dp border (zero blur/refraction) |

**Quality Tiers:** `Economy` (solid/soft + light tint, battery/old GPU), `Balanced` (quarter-res blur + edge refraction on dock/palette), `High` (default desktop/modern flagship — full 13 effects within 2-layer cap), `Ultra` (native refresh + full-precision specular/caustics on plugged-in GPUs), `Custom` (explicit user sliders `0..100` for Intensity, Motion, Blur, Tint).

## 3. Mapping Owner Optical Parameters (`100 / 57 / 70 / 35`)
> *Note: Owner percentages are normalized perceptual targets, NOT literal Snell's-law IOR values.*
- **Transparency `100%`:** Maximum clear transmission baseline modulated by frosting radius (`blurSigma = mix(18dp, 4dp, clarity)` for `Frosted` vs `Clear`). Neutral quartz/graphite tint (remove `v7-final`'s mint/cyan wash!).
- **Thickness `57%`:** Controls rounded-rect SDF bevel ramp width (`bevelDp = lerp(6dp, 18dp, 0.57) ≈ 12.8dp`) and inner optical depth shadow attenuation.
- **Refraction `70%`:** Edge-normal displacement amplitude clamped conservatively (`maxShiftPx ≈ 10–14dp * 0.70 * qualityScale`) so edges visibly bend background stripes without warping foreground labels.
- **Reflection `35%`:** Soft Fresnel grazing specular rim (`alpha ≈ 0.22–0.32` dark, `0.38–0.52` white quartz edge light; **no thick neon cyan bevels**).

## 4. All 13 Required Optical Effects (SKSL Desktop + AGSL Android 33+)
1. **Backdrop refraction:** `sdRoundedBox` gradient normal offset into bounded backdrop sampler.
2. **Shape morphing:** Smooth SDF union (`smin`) between dock active pill / expanding sheets / launcher transitions.
3. **Fresnel rim:** `(1.0 - saturate(dot(N, V)))^3` modulated by `reflection = 0.35`.
4. **Subtle dispersion:** Micro RGB UV offset strictly on the outer 20% bevel band (clamped `<= 1.5px` — never rainbow fringe!).
5. **Surface tension:** Concave meniscus / soft spring wobble on pointer press or pill slide.
6. **Spatial depth:** Multi-pass elevation tint + ambient ground separation (tightened light-mode shadow alpha so porcelain stays weightless).
7. **Touch/pointer reaction:** `StarXPointerLightState` shifts specular highlight origin & micro tilt (`<=2°`) in draw phase (`0` recompositions!).
8. **Optical shadows:** Soft tinted translucent shadow (light-colored transmission bounce inside outer shadow on Bright themes).
9. **Stylized caustics:** Subtle directional luminance arc along opposite rim of `Sculpted Optical` orb & dock.
10. **Opt-in parallax:** Clamped `<= 6dp` Layer-1 depth offset (disabled under reduced motion / battery saver / TV).
11. **Merge/separate:** `smin` liquid bridge when compact pill splits into quick actions or dock expands.
12. **Adaptive tint:** Sample coarse backdrop luminance (1×1 / 4×4 downsampled region, zero CPU readback stalls!) to flip scrim + ink contrast automatically.
13. **Adjustable intensity:** Single `opticalIntensity: 0f..1f` uniform wired live to Settings + Design Lab.

## 5. Platform Fallbacks (Honest Labeling — Never Call Blur "Full Optics")
- **Desktop (Skiko / Direct3D / OpenGL / Metal):** Full **SKSL** `RuntimeEffect` shader (`starx_liquid_vnext.sksl`).
- **Android API 33+:** Full **AGSL** `RuntimeShader` + `RenderEffect.createRuntimeShaderEffect`.
- **Android API 31–32:** `RenderEffect.createBlurEffect` + geometric highlight rim — labeled **`Fallback: Blur+Rim`**.
- **Android API 26–30 / Reduced Transparency / Low Memory:** `Soft` / `Accessible` solid scrim — labeled **`Accessible/Solid Fallback`**.
- **Wear OS & TV:** Minimal frosted pill / solid high-contrast surfaces only (zero expensive continuous refraction; TV burn-in safe).
- **Apple (iOS/iPadOS/macOS/watchOS/tvOS):** Source-ready SwiftUI `material`/`.ultraThinMaterial` + Metal `.layerEffect` hook (Xcode compile/runtime deferred).

## 6. Dependency Evaluation: `StarXGlassEngine` vs. `Haze 2.x` vs. `Kyant0/AndroidLiquidGlass`
- **Decision (D-L02 — Benchmark First, Zero Premature Lock-in):** Do **NOT** delete `StarXGlassEngine` or pull `Kyant0` directly into prod yet.
  - `chrisbanes/haze` (Haze 2.x, Apache 2.0): Excellent cross-platform blur/backdrop capture plumbing (`hazeGlass`) — evaluate **in an isolated Stage F spike** strictly for backdrop capture convenience if Compose Multiplatform `1.7.3` compatibility is verified (`libs.versions.toml` pins CMP `1.7.3`!).
  - `Kyant0/AndroidLiquidGlass` (`io.github.kyant0:backdrop`, Apache 2.0): Study KMP lens-refraction math for shader tuning; adopt code only if license-attributed and benchmarked faster than existing `StarXGlassEngine`.
  - **Baseline Winner Today:** Existing `StarXGlassEngine` already achieves `16.64ms / 60fps` `DIRECT3D` and `0` recompositions during pointer sweeps (`v7-final`), and requires **0 new runtime dependencies**.

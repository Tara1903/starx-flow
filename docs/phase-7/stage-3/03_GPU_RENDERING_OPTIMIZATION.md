# StarX Flow Phase 7, Stage 3 — GPU & Optical Rendering Optimization

## 1. Verified Code Hotspots Found in `f2f48b95`
1. **Desktop `StarXGlassSurface` (`StarXGlassEngine.desktop.kt` lines 513–542):**
   - Calls `ImageFilter.makeRuntimeShader(...)` on every `.graphicsLayer` invocation without caching or `.close()` on replacement — leaking/churning native Skia `ImageFilter` objects during animations, pointer sweeps, or window resizes.
   - **Fix:** Introduce `DesktopLiveGlassFilterCache` storing quantized uniform key (`size`, quantized `lightPos`, `cornerRadius`, `thickness`, `refraction`, `reflection`, `transparency`, `isDark`, `variantMode`, `blurSigma`) + owned `ImageFilter` + `ComposeRenderEffect`, closing old `ImageFilter` strictly on rebuild or `onDispose`.
   - Preserve exact SKSL `DESKTOP_LIVE_CONTENT_GLASS_SKSL` shader math (`IOR 1.50`, Snell RGB dispersion, satin Fresnel) — ZERO visual change.
2. **Android `StarXGlassSurface` (`StarXGlassEngine.android.kt` lines 155–176):**
   - Recreates `RenderEffect.createBlurEffect(...)` and `RenderEffect.createChainEffect(agsl, blur).asComposeRenderEffect()` on every `graphicsLayer` pass with no dirty key.
   - **Fix:** Cache `blurEffect` by radius and cache the chained `ComposeRenderEffect` by quantized uniform key (`boxSize`, quantized `activeLight`, `thickness`, `refraction`, `reflection`, `transparency`, `cornerRadius`, `isDark`, `blurRadiusPx`).
3. **Android `StarXBackdropContainer` (`StarXBackdropContainer.android.kt` lines 65–130):**
   - Re-records `backdropLayer.record { ... }` and allocates gradient `Brush` lists on every `drawBehind`.
   - **Fix:** Cache `Brush` objects via `remember(...)` keyed on `(sizePx, colors.isDark, colors.isOled, colors.isHighContrast, env.wallpaperStyle, env.wallpaperScrim, busyPattern)` and re-record `backdropLayer` ONLY when the key changes!
4. **`StarXAdaptiveQualityController` (`StarXLiquidShader.kt` lines 560–615):**
   - `samples.copyOf(sampleCount); active.sort()` allocates a new `FloatArray` and sorts every frame.
   - **Fix:** Preallocated `scratch = FloatArray(30)`, `System.arraycopy`, evaluate only once `sampleCount >= 18`, plus configurable step-up hysteresis cooldown (avoiding flicker while preserving `StarXLiquidTokensTest` unit expectations).

## 2. Preserved V3.1 Optical Profiles
| Profile | Behavior |
|---|---|
| `ULTRA` | Full Snell RGB dispersion, live `GraphicsLayer` refraction, caustics, smooth parallax |
| `HIGH` (default) | Live volumetric refraction & satin Fresnel, bounded `<= 2` active focal layers |
| `BALANCED` | Live backdrop blur + Fresnel, reduced shader taps |
| `EFFICIENCY` / `Economy` | Solid/layered accessible fallback (`StarXFallbackGlassSurface`), zero shader churn |
| `Reduced Motion` | `snap()` / `<= 110ms` crossfades, zero parallax/spring oscillation |

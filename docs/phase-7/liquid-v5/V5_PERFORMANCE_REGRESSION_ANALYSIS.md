# StarX Liquid V5 — Performance Regression Analysis

**Updated:** 2026-12-27 | **Host:** Intel Core i7-1355U (13th Gen), Intel Iris Xe Graphics (`1920x1200 @ 60Hz`), Windows 11, JDK 17.0.20, Skiko `DIRECT3D`
**Power State During Controlled V4 Runs:** `BatteryStatus = 1` (discharging, ~63% charge) | Free disk: `46.28 GB`

## Historical vs Controlled 3x V4 Benchmark

| Run | Power / Context | Render API | Cold (ms) | Backdrop Build (ms) | Dash avg / p95 / FPS | Stress avg / p95 / FPS | Sweep Recomps | Heap / RSS (MB) |
|---|---|---|---:|---:|---|---|---:|---|
| `liquid-v3` (prior) | Prior session | `DIRECT3D` | `1115` | `280.3` | `16.66 / 18.42 / 60` | `16.68 / 18.31 / 59` | `0` | `42.6 / 284.2` |
| `liquid-v4` (prior) | Prior session | `DIRECT3D` | `2453` | `327.6` | `20.55 / 37.04 / 48` | `22.57 / 33.15 / 44` | `0` | `21.6 / 295.8` |
| `liquid-v4-clean` (prior) | Prior session | `DIRECT3D` | `3051` | `238.3` | `18.37 / 32.64 / 54` | `22.65 / 39.08 / 44` | `0` | `22.6 / 284.7` |
| **`v4-ctrl-run1`** | **Battery 63% (cold disk/JIT)** | `DIRECT3D` | `9168` | **`3708.7`** | `24.71 / 32.96 / 40` | `81.72 / 189.69 / 12` | `0` | `42.0 / 264.6` |
| **`v4-ctrl-run2`** | **Battery 63%** | `DIRECT3D` | `4556` | **`1039.5`** | `26.50 / 44.50 / 37` | `21.94 / 32.27 / 45` | `0` | `41.1 / 262.9` |
| **`v4-ctrl-run3`** | **Battery 63% (warm)** | `DIRECT3D` | `4080` | **`661.3`** | `22.82 / 40.27 / 43` | **`16.81 / 18.96 / 59`** | `0` | `41.1 / 263.9` |

## Root-Cause Diagnosis (Code + Host Combined)

Host battery throttling clearly amplifies variance (`v4-ctrl-run1` → `run3` dropped cold startup 9.1s → 4.1s, backdrop build 3.7s → 0.66s, and stress recovered to **59 FPS** on `run3`!). However, host throttling is **NOT** the sole cause — four real code inefficiencies remain:

1. **Expensive CPU backdrop generation on UI thread (`238–3709ms`):** `buildDesktopSpatialBackdrop()` runs `Surface.makeRasterN32Premul` + `ImageFilter.makeBlur(4.5f, 4.5f)` + full 0.5x–1x raster copy inside `remember(...)` on the main composition thread even for calm radial-gradient backdrops (which don't need Gaussian blur!).
2. **Per-frame `SkShader` reallocation on pointer sweep:** `DesktopGlassShaderCache.computeKey()` quantizes `light.x * 200f`, so moving the mouse smoothly in the benchmark allocates and closes a brand-new native `SkShader` via `RuntimeShaderBuilder.makeShader()` on every glass surface every frame.
3. **6 texture fetches per bezel pixel:** `DESKTOP_BACKDROP_REFRACTION_SKSL` executes both `backdropSoft.eval` (3× RGB) AND `backdrop.eval` (3× RGB) in every rim pixel, plus an incorrect radial `normalize(p)` displacement.
4. **Heavy Dashboard frame cost (`22.82ms` slower than `16.81ms` Stress on `run3`!):** `StarXFloatingDesktopDock` combines `Modifier.shadow(20.dp)` + `StarXGlassSurface` over the whole Home Bento layout (`StarXNativeAreaChart` + `RadialGradient` + 4 inline panels). Also Compose loads three full variable TTFs (~477 KB combined) synchronously on first frame instead of compact static weight TTFs (~21–34 KB per weight).

## V5 Optimization Targets (Measured After V5.1–V5.7)
- Calm radial backdrop build: **eliminate Gaussian blur pass** (direct dual radial shader/bitmap) → target **`< 15ms`** even on throttled CPU; keep 1/4-res blur only for `busyPattern`.
- Shader cache: quantize light key conservatively (`1/48`) and reduce bezel texture fetches to **3 crisp analytical-SDF taps** with single-pass chromatic dispersion.
- Replace variable TTFs with compact static OFL weight TTFs (also fixes flat `wght=400` typography!).
- Remove redundant shadow overdraw behind full-frame dock on battery/balanced tier; keep subtle crisp optical contact shadow.
- Re-benchmark 3× on identical conditions after V5.1 and again at V5.7. Report battery vs AC conditions honestly.

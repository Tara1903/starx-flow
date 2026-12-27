# StarX Liquid V3 — Native Optical Architecture

## 1. Single-Source Math Parity
Reference GLSL: `docs/phase-7/liquid-v3/shaders/starx-liquid-v3.frag.glsl`  
Native Shader Source: `mobile/design-system/src/commonMain/kotlin/com/starxflow/designsystem/glass/StarXLiquidShader.kt`

Two complementary shaders share identical V3 analytical math:
1. **`DESKTOP_BACKDROP_REFRACTION_SKSL` / `ANDROID_AGSL_BACKDROP_SHADER`** (Production chrome surfaces — Split Crystal Dock, Intelligence Core Bridge, `win-reveal`, Command Palette, App Launcher):
   - Exact analytical `sdRoundBox(p, b, r)` SDF + smooth meniscus curve (`glassHeight(d, bev) = sqrt(1 - (1 - t)^2)`).
   - Finite-difference normal over `bevelWidth` scaled by `thickness` (`0.57` default).
   - Snell-inspired `IOR 1.50` 3-tap RGB spectral dispersion (`R: 1.50 - disp`, `G: 1.50`, `B: 1.50 + disp`) scaled by `refraction` (`0.70`) & `transparency` (`1.00`).
   - Schlick grazing Fresnel (`pow(1 - dot(N,V), 3.0)`) + pointer-driven Blinn-Phong specular (`reflection = 0.35`).
   - Dual-texture sampling: sharp `backdrop` at curved Crystal bevels; smooth Gaussian `backdropSoft` inside `FROSTED` / `SPATIAL` interiors (zero sparse-tap ghosting).
   - Bounded stylized caustic bounce underneath lower meniscus (`NOT` photon tracing).
   - Strict foreground layer separation: text/icons render **above** the shader layer at `100%` crisp opacity.
2. **`DESKTOP_OPTICAL_LAB_SKSL`** (Design Lab 5-Way Interactive Compare):
   - Direct faithful port of `starx-liquid-v3.frag.glsl` with `uMode 0..4` (`Solid`, `Blur-Only`, `V2 Approx`, `V3 Crystal`, `V3 Frost`), clamped `smin` satellite droplet (`uMerge`), pointer-reactive liquid pull (`uDeform`), and live dual-texture (`sharp` + smooth Gaussian `soft`) sampling over an animated high-contrast scene (stripes, checkerboard, fine text, KPI data card, diagonal gradient).

## 2. Owner-Approved Default Parameters
| Parameter | Default | Role |
|---|---|---|
| Material | `FROSTED` (`uMode = 4`) | Dock, overlays, palette |
| Transparency | `1.00` (`100%`) | Optical effect strength |
| Thickness | `0.57` (`57%`) | Dome bevel width & ray displacement |
| Refraction | `0.70` (`70%`) | Snell bend & RGB dispersion |
| Reflection | `0.35` (`35%`) | Fresnel rim & pointer specular |
| Motion | `65 / 25 / 75 / 85` | Speed / elasticity / depth / morph |
| `uMerge` | `0.22` | Resting satellite droplet meniscus |
| `uDeform` | `0.75` | Pointer-reactive elastic pull |

## 3. Platform Rendering & Fallback Tiers
| Platform / Condition | Active Tier | Optical Behavior |
|---|---|---|
| **Windows / Linux Desktop (Skiko)** | `Skia SKSL RuntimeEffect` | Dual-texture live backdrop refraction + smooth Gaussian pre-blur |
| **Android API 33+ (High/Ultra)** | `AGSL RuntimeShader + GraphicsLayer` | Live backdrop slice capture + V3 bevel Snell refraction + Fresnel |
| **Android API 31–32 / Balanced** | `RenderEffect` Blur | Live Gaussian backdrop blur + neutral tint + Fresnel border |
| **Android API 29–30 / Economy / RT / HC** | `Layered Canvas Fallback` | Opaque tonal surfaces + crisp `1dp` border, zero blur/refraction cost |
| **iOS / macOS** | `Source-ready only` | Clean Canvas fallback adapter; Metal/Skia build deferred (no macOS host) |

## 4. Backdrop Aesthetics (Dark Obsidian & Cool Studio Porcelain)
- **Dark Obsidian:** `#08090C` canvas with restrained neutral slate-blue depth glow (`zero` emerald neon wash).
- **True OLED:** Pure `#000000`, zero ambient pools.
- **Porcelain Light:** `#F1F2F5` neutral studio backdrop with ultra-subtle cool alabaster/silver ambient falloff (`zero` cyan-green wash).

# StarX Flow — Performance & Rendering Budget

## 1. Reference Hardware & Rendering Tiers
- **Target Hardware:** Intel Iris Xe integrated GPU, Intel Core i7-1355U, 16 GB RAM, plus modern mobile Safari / Chromium.
- **Adaptive Tiers:** Reuse `src/lib/redesign/qualityTier.ts` (`high`, `balanced`, `low`), capped DPR (`<= 1.75` or `1.0` on raymarched/post shader stages), and `IntersectionObserver` offscreen suspension so **at most one heavyweight WebGL scene renders per visible viewport**.

## 2. Scene Budgets & FPS Priorities
| Scene | Renderer Type | Optimization Constraints |
|---|---|---|
| `HeroParticleBrain` | Single `Points` geometry + custom shader | Keep 19,000 desktop / 9,500 mobile vertices; unify scroll smoothing (`32/s`) + discrete React gate commits (zero per-frame React reconciles). |
| `EnergyFibresBlueprint` | Single instanced ribbon + post blur | Suspend cleanly outside `[0.555, 1.0]` continuum window; DPR capped, offscreen paused. |
| `CapabilitiesLiquidGlass` | Pure SVG displacement + CSS gradients | Zero extra WebGL context; GPU-friendly `radial-gradient` caustics (`blur < 100px` per design audit). |
| `MobileShowcase3D` | Lightweight 1-mesh Three.js rounded phone chassis | Suspend strictly via `IntersectionObserver`; low-poly rounded box + texture swap (zero multi-pass bloom), `<= 8°` damped tilt. |
| `LiquidGlassCTA` (Part 26.4) | WebGL2 raymarched twisted ribbons | Reduce DPR slightly (`0.85`–`1.0`), optimize raymarch iteration budget (`12–13` steps with relaxed step multiplier & tight bounding skip) to raise FPS well above prior `39.2 FPS` baseline without visual regression. |
| `NimbusSpectrumFooter` (Part 26.4) | 2D Canvas Curtain + LED matrix + Pixel Wordmark | Cache curtain gradients / batch LED matrix fill style per column instead of rebuilding per-column LinearGradients every frame (~10x fewer canvas allocations -> boost FPS well above `41.3 FPS` baseline!) + add subtle pointer chromatic highlight! |

## 3. Measurement Discipline
- Measure average FPS & frame times cleanly in headless Chromium using clean `requestAnimationFrame` windows (`>= 2.0s` settle, never during `page.screenshot()` disk captures).

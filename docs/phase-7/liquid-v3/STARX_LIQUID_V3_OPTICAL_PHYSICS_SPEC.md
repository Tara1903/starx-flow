# StarX Liquid V3 — Optical Physics Specification

**Shaders (Byte-Matched Single Source):** `shaders/starx-liquid-v3.vert.glsl` & `shaders/starx-liquid-v3.frag.glsl` (verified by automated parity check in `prototypes/capture-v3.mjs` against `prototypes/optics-lab.html`).

## 1. Honest Capability Boundary
What runs live in the WebGL Material Laboratory:
- Exact analytical rounded-box signed distance field (`sdRoundBox`).
- Polynomial smooth-minimum meniscus merging (`smin`) between the primary lens capsule and **one** clamped satellite droplet.
- Finite-difference surface normal derived from a smooth convex dome bevel profile `h(d) = sqrt(1 - (1 - t)^2)`.
- Snell's Law refraction ray offset (`n1 = 1.00`, `n2 = 1.50` borosilicate glass) across 3 spectral channels (`R: 1.50 - disp`, `G: 1.50`, `B: 1.50 + disp`).
- Schlick-style Fresnel grazing rim (`pow(1 - max(0, dot(N, V)), 3.0)`) + pointer-driven Blinn-Phong specular highlight.
- **Dual-texture blur pipeline:** sharp backdrop (`uBackdrop`) powers crisp crystal refraction, while a genuine smooth Gaussian pre-blurred canvas (`uBackdropBlur`) powers `Blur-Only`, `V2 Approx`, and `V3 Frost` — eliminating sparse-tap ghosting completely.

What is **explicitly approximated** (NOT physical ray/photon tracing):
- Internal caustic bounce ribbon underneath the lower meniscus edge is a **bounded stylized Gaussian glow**, scaled by `uRefraction * uTransparency`.
- DOM shells (`a1-spatial-bento`, modules) use CSS `backdrop-filter: blur(...)` as a lightweight prototype stand-in; true app-wide SDF refraction belongs to native KMP AGSL (`API 33+`), Skia `RuntimeEffect`, and Metal/SwiftUI post-approval.

## 2. Shader Uniform Contract
| Uniform | Default (Owner Pref) | Purpose |
|---|---|---|
| `uBackdrop` | sharp RGBA texture | Sharp backdrop sampled by `V3 Crystal` Snell rays & unmasked background |
| `uBackdropBlur` | Gaussian blur buffer | Smooth pre-blurred backdrop sampled by `Blur-Only`, `V2 Approx`, `V3 Frost` |
| `uRes` | viewport px | Active scissor viewport size (drives adaptive radius & droplet clamping) |
| `uPointer` | `[0.42, 0.62]` | Normalized light direction & elastic surface pull origin |
| `uMode` | `0..4` | `0` Solid, `1` Blur-Only, `2` V2 Approx, `3` V3 Crystal, `4` V3 Frost |
| `uThickness` | `0.57` | Bevel dome width (`mix(19, 50, uThickness)`) & refraction strength |
| `uRefraction` | `0.70` | Snell ray displacement & chromatic dispersion amplitude |
| `uReflection` | `0.35` | Fresnel rim & pointer specular strength |
| `uTransparency` | `1.00` | Optical effect intensity (foreground text stays 100% crisp & opaque) |
| `uMerge` | `0.22` | `smin` satellite droplet separation (`0` merged capsule ↔ `1` pinched off) |
| `uDeform` | `0.75` | Pointer-reactive elastic translation pull |
| `uIsDark` | `1.0` / `0.0` | Neutral Obsidian Dark vs Porcelain Light tint & shadow weights |

## 3. Viewport Clamping Rule (Prevents Compare Clipping)
In narrow columns (`uRes.x < 600px`), `maxW = uRes.x * 0.29`, `dropR = min(halfSize.y * 0.62, min(uRes.x * 0.11, 42.0))`, and `sep = min(rawSep, max(halfSize.x * 0.35, uRes.x * 0.5 - dropR - 14.0))`. Even at `uMerge = 1.0`, the entire meniscus and droplet remain inside the scissor bounds.

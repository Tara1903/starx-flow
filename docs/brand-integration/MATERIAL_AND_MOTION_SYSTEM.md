# StarX Flow — Optical Material & Motion System (`Chromatic Spatial Intelligence`)

## 1. Unified Liquid-Glass Material Architecture

### Material A — Authentic Optical Navigation Glass (`Navbar.tsx`, `materials.ts`)
- **Genuine Color Transmission (Correction):** Removes heavy green absorption overlay from `darkNavGlass`, `lightSurfaceNavGlass`, and `dropdownGlass`. Uses neutral clear crystal glass (`Crystal Clear Dark` / `Crystal Clear Light`, high `transmission: 0.80–0.84`, low `density: 0.16–0.22`, crisp `ior: 1.48`, subtle `dispersion: 0.008`) so cyan, violet, champagne, burgundy, light editorial paper, and Spectrum footer pixels refract authentically behind the navbar without muddy green filtering.
- **Emerald Signature Preservation:** The StarX 4-point brand mark (`StarXBrandMark`) and `Get started` pill button keep clear emerald branding (`#A5E8CF` / `#34D399` on dark surfaces; `#176B50` on light surfaces).
- **Dynamic Surface Detection:** `evaluateSurface()` checks `[data-surface="dark"]`, `[data-surface="light"]`, `.bp-sec-drata`, `.bp-footer`, `.bp-lgc-section`, `.bp-int-raycast`, and `hasLightCanvas` (including `/about`, `/industries*`, `/integrations`, `/security`).

### Material B — Spatial Product & Panel Glass
- Neutral dark translucent glass (`rgba(11, 14, 24, 0.78)` with paired `backdrop-filter` + `-webkit-backdrop-filter`, `rgba(248, 250, 252, 0.14)` border hairline, subtle regional spectral edge highlight) on `NeuralDetailPanel`, `IntegrationDrawer`, `DemoProductPreview`, and `FeatureTabs` chrome.
- Never filters or tints authentic `.webp` product screenshots.

### Material C — Sculptural & Iridescent Signature Scenes
- **Capabilities Liquid Glass (`CapabilitiesLiquidGlass.tsx`):**
  - Row 1 (`Growth` / `Workspaces`): Sapphire `#2563EB` -> Sky Blue `#38BDF8` -> Electric Cyan `#67E8F9` -> Mint/Emerald `#34D399` cylindrical optical lenses with `<feTurbulence>` + `<feDisplacementMap>` SVG refraction.
  - Row 2 (`Precision` / `Your Vision / Our Digital Reality`): Optical Violet `#C084FC` -> Lavender `#A8B5F5` -> Magenta `#E879F9` -> Optical White `#F8FAFC` with subtle `#34D399` emerald Fresnel rim highlights.
- **Feature Tabs Dynamic Atmospheric Stage (`GlassmorphicFeatureTabs.tsx`):**
  - Shifts background stage radial glow & accent smoothly by selected tab:
    - `Unified Inbox` -> Electric Cyan + Emerald (`#67E8F9` / `#34D399`)
    - `AI Orchestration` -> Optical Violet + Lavender (`#C084FC` / `#A8B5F5`)
    - `Calendar Sync` -> Champagne Gold + Liquid Mint (`#F2D6A0` / `#A5E8CF`)
    - `Workflow Automation` -> Royal Blue + Magenta (`#6366F1` / `#E879F9`)
- **Liquid Glass CTA (`LiquidGlassCTA.tsx`):**
  - WebGL2 GLSL3 SDF sculpture combining Emerald core transmission (`#00F5A0` / `#176B50`), Cyan refraction (`#67E8F9`), Violet reflections (`#C084FC`), Magenta spectral rims (`#E879F9`), and Champagne highlights (`#F2D6A0`) over deep neutral `#06070B`.

---

## 2. Chromatic Motion & Shader Calibration

- **Particle Brain (`HeroParticleBrain.tsx`):**
  - Crisper outlined triangles (`wireWidth`), calibrated brightness so frontal cortex, temporal, cerebellum, and brainstem folds show volumetric depth without blinding white clusters.
  - Preserves multispectral particle colors through spatial zoom -> Neural Explorer reveal -> Periphery-first orbital scatter -> Energy Fibres convergence.
- **Energy Fibres (`EnergyFibresBlueprint.tsx`):**
  - 460 strands grouped in adjacent coherent chromatic ribbons (`Emerald/Mint 40%`, `Cyan/Blue 20%`, `Violet/Indigo 15%`, `Pink/Magenta 10%`, `Champagne/Amber 10%`, `Optical White 5%`).
  - Formation-aware smooth shader illumination across `Fan`, `Wall`, `Convergence`, `Brush`, `Beam`, `Hourglass`, `Braided tube`, `Radial iris`, and `Workspace reveal` (`0.0..1.0` seamless lighting balance, calibrated linear-space additive blending to eliminate white burnout).
- **Spectrum Grid Footer (`NimbusSpectrumFooter.tsx`):**
  - Vivid 10-band animated canvas LED & pleated curtain (led unmistakably by ~30% Emerald alongside Cyan, Sky Blue, Royal Blue, Indigo, Violet, Magenta, Pink, Amber, Champagne), transitioning through rich midnight navy/indigo `.bp-nimbus-zone` (`#070B2A` -> `#050B44`) into crisp ivory-silver `.bp-nimbus-card` topped by a continuous multispectral hairline.

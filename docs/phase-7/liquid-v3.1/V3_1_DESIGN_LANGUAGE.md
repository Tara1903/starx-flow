# StarX Liquid V3.1 — Design Language Specification

## 1. Visual Layer Architecture (6 Distinct Surface Classes)
| Layer | Role | Material Class | Allowed Effects | Examples |
|---|---|---|---|---|
| **L0 — Environment** | Ambient spatial studio | Neutral canvas + subtle low-chroma light pools | Static gradient (`#08090C` / `#F1F2F5` / `#000000` OLED) | Window backdrop |
| **L1 — Open Canvas** | Narrative breathing space | Transparent directly on L0 | Zero card border, zero fill | Greeting zone, channel strip, pulse timeline, inline KPIs |
| **L2 — Stable Data** | High-density legibility | Matte `#0F1116` / `#FFFFFF` (`contentSurface`) | `0.5dp` hairline border only; **zero blur/refraction** | Revenue chart surface, Decision Centre, Workforce table, Knowledge rows |
| **L3 — Interactive Glass Controls** | Contextual floating UI | Real-content frosted liquid (`StarXGlassSurface`) | Live backdrop blur + gentle Snell `IOR 1.50` edge bend + subtle Fresnel rim (`0.5dp`) | Reveal toolbar pill, quick context pill, active dock selection |
| **L4 — Floating Navigation** | Persistent OS anchor | Soft translucent frosted capsules (`FROSTED`) | Real-content refraction + soft ambient shadow + monochrome glyphs + single emerald active state | Split Crystal Horizon Dock, Mobile Bottom Dock, Tablet Rail |
| **L5 — Temporary Overlays** | Focused intelligence/action | Real-content deep frost (`SPATIAL`/`FROSTED`) | Stronger Gaussian pre-blur + scrim dimming behind + crisp elevated content | Command Palette, App Launcher, Approval Detail Sheet |

*Strict Rule:* **Never** apply glass to dense data tables, transcripts, forms, or every Bento card.

## 2. Owner-Approved Optical & Motion Parameters (Preserved)
| Optical Parameter | Value | Motion Parameter | Value |
|---|---:|---|---:|
| Material | Frosted | Speed | 65% |
| Transparency intensity | 100% | Elasticity | 25% |
| Apparent thickness | 57% | Spatial depth | 75% |
| Refraction | 70% | Liquid transformation | 85% |
| Reflections | 35% | Curvature | Adaptive |
| Placement | Selective | Lighting | Living (pointer-driven) |

### V3.1 Shader Softening Calibration (Eliminating Plastic/Metal Glare)
- Specular peak reduced from `1.35` → **`0.32`** (Crystal) / **`0.22`** (Frost), exponent widened for soft satin glass sheen rather than hard white mirror bands.
- Broad sheen reduced from `0.24` → **`0.08`**.
- Fresnel rim intensity reduced from `1.05` → **`0.34`** (Dark) / **`0.46`** (Light) with soft edge attenuation.
- Outer border hairline softened to `0.5dp` (`alpha 0.14` Dark / `0.24` Light) — zero harsh black outlines.
- **Real-content dual-texture pass:** Desktop `ImageFilter.makeRuntimeShader` + Android API 33+ `RenderEffect.createRuntimeShaderEffect` sample the actual Compose content layer recorded beneath floating navigation/overlays (never blank gradients alone!).

## 3. Complete 8-Mode Theme System
1. **Light** — Porcelain neutral (`#F1F2F5` canvas, `#FFFFFF` surface, `#11151C` primary ink, `#067659` emerald accent).
2. **Dark** — Obsidian neutral (`#08090C` canvas, `#0F1116` surface, `#F2F4F8` primary ink, `#4ADEA5` emerald accent).
3. **System** — Tracks OS dark/light polarity dynamically including Android system bar icon polarity.
4. **True OLED** — Pure `#000000` canvas, `#090A0D` surface, zero ambient glow bleed, zero dock drop shadows.
5. **High Contrast** — Pure black/white anchors, crisp `1dp` borders, opaque glass fallback, WCAG AAA focus rings.
6. **Custom** — Owner personal accent preset (`Emerald`, `Ocean`, `Sky`, `Amber`, `Titanium`, `Violet`) + wallpaper style + scrim.
7. **Scheduled** — Deterministic day/night switch (honestly documented as local schedule preference).
8. **Per-Workspace** — Scoped override per active workspace org (`Apex Dental Studio` vs `Personal Workspace`).

Accessibility overrides (`High Contrast`, `Reduced Transparency`, `Reduced Motion`) always take precedence over theme preferences.

## 4. Typography & Visual Assets
- **Bundled Static SIL OFL 1.1 Fonts (10 TTFs):** `Geist Sans` (`400/500/600/700` UI), `Space Grotesk` (`400/500/600/700` Display), `Geist Mono` (`400/500` numeric/status/code).
- **Tabular Numerals (`tnum`):** Enforced across all currency, KPIs, timestamps, metrics, chart ticks, and OTP inputs.
- **Original Sculpted StarX Vector Asset System:**
  - Consistent stroke weight (`1.5–1.75dp`), optical center alignment, restrained translucent geometry.
  - **Dock variant (`monochromeInDock = true`):** Plinth-free crisp silver/charcoal glyphs at rest, single Emerald active glyph + soft sliding capsule pill.
  - **Launcher / Module variant (`monochromeInDock = false`):** Subtle tinted optical plinths for fast visual scanning inside the spacious App Launcher.
  - **Unified Brand Mark:** 4-point geometric StarX star reserved **strictly** for the StarX Flow brand mark (`Autopilot` uses an orbital compass aperture).
  - **Unified Sculptural Core:** `StarXIntelligenceCore` (`PRISM` default) shared identically across Auth, Dock, Home, Workforce, Playground, and AI Studio.

# M03 — StarX Liquid Optical Prototype Review (Desktop SKSL)

- **Rendered Artifact:** `desktop-m03-refraction-comparison.png` (`1280x720`, 20 frames)
- **Raw Timings:** `desktop-m03-timings.json`
- **Backend:** Skia `RuntimeEffect` (`SKSL`) on CPU raster surface (`Surface.makeRasterN32Premul`)
- **Result:** **PASS (Desktop SKSL visual proof)** — **GPU frame timing & Android AVD AGSL runtime pending**

## Visual Verification (Pass 2 after critique)
1. **Panel 1 — StarX Liquid (SKSL Refraction):** Uses true rounded-rect SDF bezel (`sdRoundBox`), radial displacement, gentle RGB chromatic dispersion localized strictly to the thick curved edge, Fresnel rim glow, directional specular sheen, and frosted emerald-obsidian inner core scrim (`mix 0.62 -> 0.24`) preserving WCAG AA text legibility.
2. **Panel 2 — Blur-Only Baseline:** Gaussian blur (`sigma = 11..16`) only — visibly flat with zero optical lens warping or rim dispersion.
3. **Panel 3 — Efficiency / Reduced Transparency:** Opaque high-contrast surface (`#171E1B`) for accessibility and low-end targets.

## Measured Timings (Honest CPU Raster Caveat)
- SKSL refraction pass: **`265.478 ms` avg / `326.409 ms` p95** (CPU software rasterization; **NOT** GPU Iris Xe frame time)
- Blur-only baseline: **`52.214 ms` avg / `59.557 ms` p95**
- Because CPU raster is ~5× heavier than blur alone, `StarXGlassSurface` strictly restricts optical refraction to the **functional layer** (floating nav, rails, toolbars, command palette) and enforces `Balanced`/`Efficiency` fallback tiers.

## Remaining M03 Gate Items
- Live GPU-accelerated Iris Xe window frame timing (`desktopApp` interactive run).
- Live Android `Pixel_10_Pro_XL` AVD (`API 36`) AGSL `RuntimeShader` capture (blocked temporarily by host RAM: `2.23 GB` free / `15.69 GB` total).

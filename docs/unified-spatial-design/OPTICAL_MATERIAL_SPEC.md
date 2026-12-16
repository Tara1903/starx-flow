# Optical Material Specification

## 1. Public Liquid Glass Material (Navbar + Public Enclosures)
- Uses the repository WebGL2 `OpticalScene` / `OpticalSurface` pipeline (`renderer.ts`, `domBackdrop.ts`, `opticalVertex` / `opticalFragment` shaders):
  - **Refraction & Magnification:** Snell-law dual interface refraction (`ior: 1.48–1.52`, `dispersion: 0.006–0.009`, curved capsule edge bevels, specular rim highlight) applied exclusively to the background refraction pass (`absorption: "polar-white"` / neutral neutral tint rather than murky opaque green).
  - **Adaptive Legibility Scrim:** Context-aware translucency (`data-nav-surface="light" | "dark"`) guarantees crisp `>= 4.5:1` text/icon contrast over dark WebGL scenes, bright Energy Fibres, spectral highlights, and light ivory editorial sections (`/about`, `/industries`, `/integrations`, `/security`, `/company`).
  - **Fallback Mode:** Clean translucent CSS glass (`backdrop-filter: blur(18px) saturate(1.5)` + `-webkit-backdrop-filter`) when WebGL2 is unavailable or `forced-colors` / reduced transparency applies.

## 2. Authenticated Workspace Glass Policy
- Restrained depth reserved for overlays, drawers, modals, dialogs, workspace switcher, Command Center (`⌘K`), and top bar (`backdrop-blur-md` paired with `-webkit-backdrop-filter`).
- Ordinary cards, tables, rows, forms, and charts use crisp solid neutral graphite/white surfaces (`#11151C`/`#151A22` dark, `#FFFFFF`/`#F0F2F5` light) with `1px` structural hairline borders for speed, legibility, and zero visual fatigue.

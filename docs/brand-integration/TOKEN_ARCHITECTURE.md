# StarX Flow — Token Architecture & Scoping Boundaries

## 1. Non-Destructive Public Scoping Strategy

Protected internal routes (`/dashboard`, `/setup`, `/admin`, `/login`, `/signup`, `/book/*`, `/intake/*`, `/pay/*`, `/chat`, `/optical-studio`, `/motion-prototype`) continue reading `src/styles/liquid-emerald.css` and `src/app/globals.css` untouched.

All Chromatic Spatial Intelligence tokens are scoped cleanly across:
1. **`src/styles/public-brand.css`:** Scoped strictly to `.sx-public-shell, .sx-nav-scene, .bp-page, .bp-home, .bp-footer, #consent-banner`, with `[data-surface="light"]` and `[data-surface="dark"]` context overrides so light editorial sections (`/about`, `/industries*`, `/integrations` top hero, `/security` top plane) and dark spatial bands (`/`, `/pricing`, `/integrations` Raycast bottom, `/contact`, `/demo`) switch seamlessly.
2. **`src/lib/brand/tokens.ts`:** Exports `STARX_BRAND_TOKENS`, `PARTICLE_BRAIN_DISTRIBUTION`, `ENERGY_FIBRES_SPECTRAL_BANDS`, `STARX_SPECTRUM_STOPS`, and `NEURAL_REGION_TOKENS` (hex + linear RGB values) shared deterministically across WebGL shaders (`HeroParticleBrain.tsx`, `neuralNetworkTopology.ts`, `EnergyFibresBlueprint.tsx`, `LiquidGlassCTA.tsx`, `NimbusSpectrumFooter.tsx`) and React SVG scenes.

---

## 2. Canonical CSS Custom Properties (`--sf-*`)

### Dark Spatial Neutral Default
- `--sf-bg-primary: #06070B` (deep neutral obsidian void — lets multispectral light breathe without muddy green wash)
- `--sf-bg-secondary: #0A0C12`
- `--sf-surface: #11141E`
- `--sf-surface-elevated: #171B28`
- `--sf-text-primary: #F8FAFC`
- `--sf-text-secondary: #CBD5E1`
- `--sf-text-muted: #94A3B8`
- `--sf-border-subtle: rgba(248, 250, 252, 0.12)`
- `--sf-border-strong: rgba(248, 250, 252, 0.20)`

### Emerald Signature Accents
- `--sf-electric-emerald: #00F5A0`
- `--sf-accent: #34D399`
- `--sf-accent-deep: #176B50`
- `--sf-accent-hover: #6EE7B7`
- `--sf-accent-ink: #050908`
- `--sf-focus-ring: #A5E8CF`

### Supporting Spectral Palette (`--sf-*`)
- `--sf-cyan: #67E8F9`
- `--sf-sky: #38BDF8`
- `--sf-royal: #6366F1`
- `--sf-indigo: #818CF8`
- `--sf-lavender: #A8B5F5`
- `--sf-violet: #C084FC`
- `--sf-magenta: #E879F9`
- `--sf-pink: #F472B6`
- `--sf-coral: #FB7185`
- `--sf-amber: #FBBF24`
- `--sf-champagne: #F2D6A0`
- `--sf-optical-white: #F8FAFC`

### Light Editorial Override (`[data-surface="light"]`)
- `--sf-bg-primary: #FAFAFA` / `#FAF9F6`
- `--sf-bg-secondary: #F0EEE6`
- `--sf-surface: #FFFFFF`
- `--sf-surface-elevated: #F1F4F8`
- `--sf-text-primary: #14231E`
- `--sf-text-secondary: #2D3B36`
- `--sf-text-muted: #4E5E57`
- `--sf-border-subtle: rgba(20, 35, 30, 0.10)`
- `--sf-border-strong: #D2DCE0`
- `--sf-accent: #176B50`
- `--sf-accent-hover: #11533E`
- `--sf-accent-ink: #F8FAFC`
- `--sf-focus-ring: #176B50`

### Interactive Neural Region Tokens (`--sf-region-accent`)
Set dynamically on `.bp-detail-inline` from `NEURAL_REGION_TOKENS[junctionId]` so every selected capability region illuminates `NeuralDetailPanel.tsx` in its authentic spectral hue (`#00F5A0` Core, `#67E8F9` Channels, `#38BDF8` Conversations, `#C084FC` AI Workforce, `#FB7185` Human Team, `#FBBF24` CRM, `#F2D6A0` Calendar, `#34D399` Orders, `#818CF8` Workflows, `#A8B5F5` Knowledge, `#6366F1` Analytics).

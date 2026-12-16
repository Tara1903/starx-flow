# StarX Flow — Blueprint Architecture

## 1. Visual Design System (`src/styles/final-blueprint.css`)

- **Core Ground & Section Sequence:**
  1. `HeroParticleBrain` (`#000000` obsidian void, anatomical triangular particles -> camera dive -> left Neural Explorer + right editorial + 11 interactive junctions -> periphery-first scatter handoff)
  2. `EnergyFibresBlueprint` (`#120e0a` / `#000000` obsidian-gold optical chamber, 3D perspective camera, multi-layer WebGL2 golden fibres + glowing particle wall beads + bokeh + Catmull-Rom satin tube + 720-strand iris + scramble copy + rising `#151210` operational workspace card)
  3. `CapabilitiesLiquidGlass` (`#0c0d0f` dark slate obsidian, italic serif + UI sans pairing, alternating 660x470 spatial frames with optical wave visuals & telemetry cards)
  4. `GlassmorphicFeatureTabs` (`#000000` -> deep forest `#0a2414` translucent backdrop with 6% SVG turbulence grain, 4 interactive capability tabs, active window sidebar + real synthetic product stage)
  5. `SupportingCommercialBand` (`#000000` -> obsidian hairline structured commercial discovery preview linking Industry Solutions, Connected Ecosystem, Security & Company, Pricing & Demo)
  6. `LiquidGlassCTA` (`#000000` ground with live WebGL2 purple FBM silk ribbon flow, double-glass bezel surface, twin action CTAs)
  7. `NimbusSpectrumFooter` (`#000000` Spectrum Grid sine-pleated spectral rainbow canvas + circular LED rain -> `#070b2b` / `#0f1554` NimbusOS sky blue -> `#fefefe` inset 5-column link sheet)

- **Typography Stack (`src/app/layout.tsx`):**
  - Display / UI Sans: `--font-sx-sans` (`Inter Tight`), `--font-inter`, `--font-jakarta`
  - Editorial Italic Serif: `--font-sx-serif` (`Instrument Serif`), `--font-serif` (`Playfair Display`), `--font-cormorant`
  - Monospace Telemetry: `--font-sx-mono` (`Geist Mono`), `--font-mono`
  - Architectural Condensed Accent: `--font-barlow`

- **Navigation (`src/components/Navbar.tsx` + `ClientShell.tsx`):**
  - Public routes mount `<OpticalGlassFilter />`, floating refractive `<Navbar enhanced />` (hidden on `/studio`, `/dashboard/*`, `/setup`, `/admin`, `/login`, `/signup`, `/book/*`, `/intake/*`, `/pay/*`, `/chat`), `<main>`, `<NimbusSpectrumFooter />`, and `<ConsentBanner />` (`pathname !== '/'`).
  - Mobile devices render bottom floating pill dock (`MobileFloatingNavigation` / navbar mobile slot) with ≥ 112px (`pb-28`) safe bottom clearance on public forms and short pages.

## 2. Secondary Page Architecture (`src/app/`)

| Route | Reference Identity | Palette Mode | Key Interactive Component |
|---|---|---|---|
| `/about` | Anthropic + Mercury | Light warm stone (`#f0eee6` / `#faf9f5`) -> pearl-indigo (`#ededf3`) | Hero intelligence/human coordination SVG + 4-stage pipeline + 3 distinct principle blocks |
| `/pricing` | Linear + Supabase | Obsidian (`#08090a`) -> deep indigo (`#010022`) | Equal-height tiers, touch-safe Single-Platform picker, grouped quotas, collapsible 92-addon catalog + sticky simulator |
| `/integrations` | Glean + Raycast | Light white (`#ffffff`) -> dark Raycast (`#07080a`) | Synchronized Glean SVG ecosystem hub + live/pending signal traces, Raycast search + keyboard/mobile inspector drawer |
| `/industries` | Intercom + ElevenLabs | Warm stone (`#faf9f6`) -> crisp light (`#fdfcfc`) | 38–44%/50–58% hero scenario workbench, 4 bespoke vertical previews, category-filtered 13-route directory |
| `/industries/[industryId]` | Intercom + ElevenLabs | Warm stone (`#faf9f6`) -> category-tailored hero preview | Tailored family hero preview card + interactive step inspector + scope disclosures + FAQ accordion |
| `/security` | Vercel + Drata | Structural light (`#fafafa`) -> governance dark (`#09090a`) | Structural grid hero SVG + non-linear nested boundary containment explorer + qualified Drata matrix |
| `/contact` | Linear | Pure dark obsidian (`#08090a`) | Hairline-divided left rail + elevated form with accessible loading/validation/success states |
| `/demo` | Ramp + Linear | Deep burgundy-obsidian (`#090100 -> #2a0404`) | Ramp left walkthrough preview + grouped Linear form (explicit unchecked consent, live default goal, conditional phone requirement) |

## 3. Replaceable Content Boundaries

All reference showcase visuals use deterministic synthetic workspace objects or curated assets under `/public/motion-v3/*`, `/public/prototype-v2/*`, `/public/android-*.webp`, and `/public/logo.svg`, separated cleanly from backend APIs so final brand palettes, copy, and product screenshots can swap in cleanly during the subsequent commercialization phase.

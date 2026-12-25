# Design System Specification — Phase 6

## 1. Brand & Visual Direction
- **Palette Identity:** Neutral Graphite + Emerald action accent (preserving StarX Flow brand DNA; public marketing site keeps its separate chromatic obsidian palette untouched).
- **Glass Restraint:** Operational dashboards use crisp solid/raised surfaces (`--sx-surface`, `--sx-raised`) with **selective** low-blur liquid-glass strictly on floating chrome (topbar, popovers, command palette, assistant drawer, modals). Zero decorative WebGL, heavy gradients, or blur > 8px inside dashboards.

## 2. Canonical Theme Tokens (`src/styles/liquid-emerald.css`)
| Token | Dark (`:root`, default) | Light (`html:not(.dark)`) | Usage |
|---|---|---|---|
| `--sx-canvas` | `#090B0F` | `#F7F8FA` | App shell backdrop |
| `--sx-surface` | `#11151C` | `#FFFFFF` | Cards, panels, tables |
| `--sx-raised` | `#191F28` | `#F0F2F5` | Inputs, secondary pills, hover rows |
| `--sx-border` | `#252D37` | `#E7EBEF` | Structural dividers |
| `--sx-text` | `#F1F5F9` | `#111827` | Primary text |
| `--sx-action` | `#10B981` | `#087F5B` | Primary CTA & active indicators |
| `--sx-hover` | `#34D399` | `#099268` | Hover & focus accents |
| `--sx-on-action` | `#05130D` | `#FFFFFF` | Text on primary button |

Support `dark | light | system` via `useUIStore` (`starx_theme` in `localStorage`) + existing pre-hydration script in `src/app/layout.tsx:136`.

## 3. Typography Strategy (Decision D-601)
Currently `src/app/layout.tsx` loads **9 fonts globally**, while `src/app/command/layout.tsx` loads `Geist`.
- **Proposal (M03):** Scope marketing-only editorial fonts (`Cormorant_Garamond`, `Playfair Display`, `Instrument_Serif`, `Barlow`, `Inter_Tight`) to public marketing layout/route group if safe, and standardize operational dashboards on **`Geist` + `Geist_Mono`** (or keep `Plus_Jakarta_Sans`/`Inter` + `Geist_Mono` if owner prefers — see `DECISION_LOG.md` D-601!). Enforce `tabular-nums` on every KPI, currency, date, and counter.

## 4. Required CSS & Token Remediation (M03)
1. **Deduplicate CSS Cascade:** Resolve triple `.glass-panel` definition (`globals.css:261`, `globals.css:1868`, `spatial-glass.css:158`) and duplicate `.glass-card` / `.glass-hero` (remove `!important` overrides where unrequired).
2. **Eliminate Hardcoded Dark Classes in UI Primitives:** Replace `text-white`, `text-zinc-400`, `bg-[#060f0c]/94`, `bg-[#09120f]/95`, `bg-white/[0.04]`, `border-white/10`, and `focus-visible:ring-offset-black` (`GlassButton.tsx:67`) with semantic `--sx-*` / Tailwind alias tokens across `GlassChip`, `GlassToggle`, `GlassSwitch`, `GlassSegmentedControl`, `GlassSlider`, `GlassTooltip`, `AnimatedTabs`, `OTPInput`, `ToastViewport`, and `MobileFloatingNavigation`.
3. **Expand `scripts/audit-design-consistency.ts`:** Scan `src/styles/**` and ban `#060f0c`, `#09120f`, `#0c2419`, `#0a1c15` in operational UI components.
4. **Replace Wrong-Region Literals:** `MobileFloatingNavigation.tsx:667` (`EU-Central`) and `SettingsSection.tsx:2169` (`eu-central-1`) must display real server-reported region (`ap-northeast-1` / `hnd1`) or omit raw infrastructure labels from ordinary customer UI.
5. **Global Blur Clamp Preservation:** Document `globals.css:1931-1938` (`3px–8px` clamp) as intentional GPU budget guard for mobile/Safari; remove redundant utility classes rather than fighting the clamp.

## 5. Motion, Density & States
- Honor `<MotionConfig reducedMotion="user">` and `prefers-reduced-motion` everywhere; transitions `120–180ms` (`ease-snappy` / `[0.22, 1, 0.36, 1]`).
- Standard density: `44px` minimum touch targets on mobile, compact `32–36px` toolbar controls on desktop.
- Every data view MUST implement all 4 states explicitly: **Loading** (`GlassSkeleton`), **Empty** (`EmptyState` with primary CTA), **Error** (`ErrorState` with retry), **Degraded/Unavailable** (honest badge — never fabricated `0`).

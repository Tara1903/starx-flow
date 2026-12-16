# Unified Spatial Design System Tokens

## 1. Dark Appearance (Authenticated Workspace & Mobile Dark)
- Canvas: `#090B0F` (`--sx-canvas`)
- Application background / Sidebar rail: `#0D1117` (`--sx-canvas-alt`)
- Primary surface: `#11151C` (`--sx-surface`)
- Secondary surface: `#151A22` (`--sx-glass`)
- Elevated surface: `#191F28` (`--sx-raised`)
- Overlay surface: `#202732` (`--sx-overlay`)
- Subtle boundary: `#252D37` (`--sx-border`)
- Standard boundary: `#28313D` (`--sx-border-strong`)
- Strong boundary: `#394554` (`--sx-control-border`)
- Primary text: `#F1F5F9` (`--sx-text`)
- Secondary text: `#9CA9B8` (`--sx-text-secondary`)
- Muted text: `#778494` (`--sx-text-muted`)
- Disabled text: `#4B5665` (`--sx-text-disabled`)

## 2. Light Appearance (Authenticated Workspace & Mobile Light)
- Canvas: `#F7F8FA` (`--sx-canvas`)
- Application background / Secondary surface: `#F0F2F5` (`--sx-canvas-alt`)
- Primary & Elevated surface: `#FFFFFF` (`--sx-surface`, `--sx-raised`, `--sx-glass`)
- Subtle boundary: `#E7EBEF` (`--sx-border`)
- Standard boundary: `#DDE3E9` (`--sx-border-strong`)
- Strong boundary: `#CBD3DC` (`--sx-control-border`)
- Primary text: `#111827` (`--sx-text`)
- Secondary text: `#64748B` (`--sx-text-secondary`)
- Muted text: `#8491A0` (`--sx-text-muted`)
- Selected surface: `#DDF4EA` (`--sx-selected-surface`)
- Action accent: `#087F5B` (`--sx-action`, hover `#099268`, on-action `#FFFFFF`)

## 3. Brand & Semantic Roles
- Brand Emerald: `#34D399` (primary dark action `#10B981`/`#34D399`, bright `#00F5A0`, mint `#A5E8CF`, deep `#176B50`, light action `#087F5B`)
- Semantics: Success (`Emerald`), Communication/Channels (`Cyan`), Automation (`Indigo`), AI Workforce (`Violet`), Warning (`Amber`), Error/Destructive (`Red`), Neutral (`Slate/Grey`). All paired with text + icons.

## 4. Typography, Spacing & Radius
- Public fonts preserved (`--font-sx-sans` Inter Tight, `--font-sx-serif` Instrument Serif, `--font-sx-mono` Geist Mono).
- Workspace typography: Clean Inter / Plus Jakarta Sans + `Geist Mono` (`--font-sx-mono`) for IDs/codes/tabular metrics (`tabular-nums`), sentence case headings (`28-32px` page, `18-20px` section, `13-15px` body, `12-13px` labels).
- 4px spacing grid (`4..64px`), restrained radii (`6-8px` small, `8-10px` controls, `12-16px` cards, `16-20px` panels, `18-24px` dialogs).

## 5. Theme Persistence & Isolation
- `uiStore` supports `'dark' | 'light' | 'system'` persisted via `localStorage('starx_theme')` + inline pre-hydration script in `layout.tsx` avoiding FOUC.
- Public marketing pages enforce `.dark` / `data-surface` explicitly via `ClientShell` so public editorial scenes never accidentally inherit workspace light canvas.

# StarX Flow — Responsive Design Specification

## 1. Verified Target Viewports (Part 25.1)
- **Desktop:** `1920×1080`, `1600×900`, `1440×900`, `1280×720`
- **Tablet:** `768×1024` (portrait) + landscape check
- **Mobile:** `412×915`, `390×844`, `360×800`

## 2. Breakpoint Rules
- **Hero (`Scene 01`):**
  - Desktop (`>= 768px`): Left hero copy constrained strictly `<= 42%` viewport width (`padding-left: clamp(24px, 5vw, 88px)`), right Particle Brain framed across `46–98%` X and `~75–82%` H via aspect-aware camera (`HeroParticleBrain.tsx`), plus compact horizontal **Product Identity Strip** above bottom edge (`flex-wrap` at tablet `768–1024px`). Zero overlap between headline (`Your business. Powered by AI.`), navbar, and brain lobes on all desktop widths `1280–1920px`.
  - Mobile (`< 768px`): Upper centered brain (`42%` upper canvas), lower compact copy + 2-row identity strip with `>= 88px` bottom safe clearance above floating Liquid Glass dock.
- **Continuum & Panels (`Scenes 02–05`):**
  - Desktop Explorer (`52–56%` left 3D sculpture / `38–42%` right interactive editorial panel).
  - Mobile Continuum shortened to **`820svh`**; neural panel docks as compact lower card; Workspace Command Centre module strip wraps or scrolls horizontally with visible active indicators.
- **Scenes 06–15 & Secondary Pages:**
  - Single-column vertical flow below `960px` (`mobile >= 20px` side padding, `>= 44×44px` buttons, zero horizontal document overflow `scrollWidth <= innerWidth`), `ExperienceNavigator` hidden cleanly below `1160px` and replaced by accessible compact jump links inside Mobile Menu / top chapter bar if needed.
- **Reduced Motion & No-WebGL:** Complete responsive fallback cards and static visual equivalents with zero blocked interactions.

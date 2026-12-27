# StarX Liquid V3.1 — Motion Choreography Specification

**Approved Owner Motion Baseline:** Speed `65%` · Elasticity `25%` · Spatial Depth `75%` · Liquid Transform `85%`  
**Reduced-Motion Contract:** All springs degrade cleanly to `snap()` or `<= 110ms` opacity crossfades; zero infinite decorative loops when idle or `reducedMotion = true`.

## 1. Real Product Choreography Chapters (Recorded in V3.1 Evidence)
| # | Chapter | Mechanism | Duration / Physics | State Communicated |
|---:|---|---|---|---|
| 1 | **App Startup** | Neutral canvas fade + Hero brief gentle settle (`translationY 12dp → 0`) | `360ms` damped spring (`ζ=0.90`) | Ready workspace, calm arrival |
| 2 | **Desktop Chrome Reveal** | Top-edge hover (`100ms` delay) or `Alt+Shift+T` slides frosted window pill down | `220ms` slide + fade | Discoverable controls without chrome clutter |
| 3 | **Dock Navigation & Magnification** | Gaussian pointer magnification (`1.0 → 1.12×`) + gliding active capsule highlight + tooltip | `StarXMotion.hover()` (`ζ=0.92`) | Spatial selection continuity |
| 4 | **Dashboard Interactions** | `7d ↔ 30d` Revenue transition, `Chart ↔ Table` toggle, `Customize` layout reorder, Approval Detail Sheet open | `StarXMotion.selection()` / `sheet()` | Direct manipulation & safe decision review |
| 5 | **Real-Content Glass Refraction** | Command Palette & Dock smoothly frost + gently bend actual live cards/charts underneath | Live GPU frame-coupled | Functional depth above content |
| 6 | **Liquid Merging & Separation** | 5-Way Optics Lab `smin` satellite droplet smoothly pulls free & merges (`0% ↔ 100%`) | `60 FPS` target when animating | Surface tension & optical physics |
| 7 | **AI Core State Transitions** | Live cycle across `Idle → Listening → Processing → Retrieving → Executing → Awaiting → Collaborating → Completed → Paused → Error → Offline` | Crisp state-color & ring morph | Observable agent activity |
| 8 | **Command Palette Interactions** | Overlay zoom-settle (`0.97 → 1.0`) + scrim fade + live filter highlight | `StarXMotion.menu()` | Fast intelligent OS command entry |
| 9 | **Theme Switching** | Seamless Dark ↔ Light ↔ OLED ↔ High Contrast token transition + Android status-bar icon polarity swap | `180ms` smooth transition | Environmental adaptation |
| 10 | **Mobile Navigation & Scrolling** | Android Pixel AVD scroll edge softening beneath dock, Approval Sheet slide-up, tab switch, Apps sheet | Native spring fling + gesture | Action-first thumb ergonomics |
| 11 | **Responsive Layout Transitions** | Desktop `1920 → 1440 → 1280 → 1024 → Compact` adaptive column & dock reflow | Breakpoint-aware layout | Continuous cross-device identity |
| 12 | **Reduced-Motion Alternative** | Instant crossfades (`<= 110ms`), static-readable AI Core rings, zero dock magnification | `StarXMotion.REDUCED_MOTION_FADE_MS` | Vestibular safety (WCAG 2.3.3) |

## 2. Resource Discipline
- Zero idle frame loops in normal resting state.
- Shader animation runs **only** while user actively moves pointer, opens Optics Lab `Animate Merge`, or toggles a live preview transition.
- Motion evidence distinguishes **real live GPU window recording** vs **Android `screenrecord`** vs **CPU-raster verification** honestly.

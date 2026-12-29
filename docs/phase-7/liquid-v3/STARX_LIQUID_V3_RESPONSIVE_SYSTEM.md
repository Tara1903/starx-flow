# StarX Liquid V3 — Responsive & Adaptive System

## 1. Breakpoint & Grid Adaptation (`prototypes/starx-v3-core.css`)
| Viewport Range | Bento Columns | Navigation Shell | Topbar / Reveal Clearance | Primary Target Devices |
|---|---|---|---|---|
| `≤ 640px` | `1 col` stacked | Compact pill dock (`46px` capsule, `48px` bridge) | Hide `search-pill`, compact padding `12px` | Android Phone, iPhone |
| `641–1024px` | `6 col` stacked pairs | Bottom dock / Navigation Rail (landscape) | Hide `sync-chip`, `win-reveal` at `top: 52px` | Tablet portrait, Foldable |
| `1025–1260px` | `12 col` responsive | Split Crystal Dock | `win-reveal` at `top: 52px` (`search-pill` narrowed) | Compact laptops, `1280×720` (`a1-spatial-bento-1280x720.png`) |
| `1261–1599px` | `12 col` (`max-width: 1440px`) | Full Split Crystal Dock (`52px` / `58px` bridge) | Centered `win-reveal` at `top: 9px` | Desktop standard (`1440×900`) |
| `≥ 1600px` | `12 col` centered + wide canvas | Configurable Bottom / Left / Right Dock | Borderless max + detached inspector | Multi-monitor, 4K TV (`1920×1080` Void OLED) |

## 2. Height-Aware & Safe-Area Principles
- Use dynamic viewport sizing (`min-height: 100vh`) and flexible CSS Grid rows — never hardcode vertical heights that stretch phones/tablets into narrow strips (`f-devices-phones-tablets-foldables.png` enforces authentic aspect ratios).
- Respect OS cutouts (Dynamic Island, punch-hole camera, foldable hinge keep-out band, Home Indicator bar, TV `5%` overscan margin, circular Watch bezel inset).

## 3. Native Dynamic Type / Text Scaling Strategy
- Prototype verifies `100%` baseline with `10px` floor across every badge/axis label and documents `Font Scale` (`90%–125%`).
- Post-approval native KMP must test OS `200%` Font Scale reflow across every row/card (avoid fixed heights around text; allow chips and KPI headers to wrap gracefully without clipping).

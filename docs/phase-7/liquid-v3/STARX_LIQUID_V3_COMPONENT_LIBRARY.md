# StarX Liquid V3 — Component Library

## 1. Shared Shell Primitives (`prototypes/starx-v3-shell.js`)
Single source of truth consumed by every module view (`views-a.js` and `views-b.js`):
- **Topbar (`topbar`):** StarX brand mark + workspace breadcrumb + live `sync-chip` (`2 pending sync`) + `Ctrl+K` Search/Ask trigger + Notifications bell (amber count dot `2`) + avatar with online presence dot.
- **Reveal Window Capsule (`win-reveal`):** Borderless floating Crystal pill with workspace name, `Alt+Shift+T` shortcut hint, and semantic Minimize / Maximize / Close buttons (`top: 52px` below `1260px` so zero collision with `sync-chip` or `search-pill`).
- **Split Crystal Horizon Dock (`crystalDock`):** Two physically separated glass capsules flanking the circular StarX Intelligence Core bridge, with `dock-divider`, **All Modules** 4-square launcher (`aria-current="page"`), hover magnification tooltip (`dock-tooltip`), and active underline pip (`dock-pip`).

## 2. Core Controls & Data Components
| Component | Anatomy | Variants / States | Accessibility |
|---|---|---|---|
| **Buttons** | `999px` pill, `12px` Geist 500/600 | `primary`, `quiet`, `warn`, `err` (`#DC2626`/`#B91C1C` AA!), `ghost`, `sm` | `<button type="button">`, `:focus-visible` 2px ring |
| **Badges** | `999px` pill, dot + text label | `ok`, `warn`, `err`, `info`, `neutral` | Never color-only; `10px` floor |
| **Segmented Control** | Inset rounded track + raised active pill | 2–3 options (`7d / 30d`, `Ledger / Pipeline`, `Day / 5-Day / Agenda`) | Keyboard tabbable buttons |
| **Toggle Switch** | `38×22px` pill thumb spring | `aria-checked="true|false"` | `<button role="switch">` + `<label for>` |
| **Range Slider** | Native accent track | Transparency, Thickness, Refraction, Reflection, Motion 4-pack, Font Scale | `<input type="range">` + `<label for>` |
| **Health Gauge** | Radial `SVG` progress arc (`stroke-linecap="round"`) | `0–100` (`88` strong) | Numeric readout + label `"HEALTH"` |
| **Reconciled Area Chart** | Smooth cubic Bezier + prior-period dashed baseline + Y-axis | Daily points `4.8+6.1+5.4+7.9+8.6+7.4+8.72 = €48,920` exact! `axisFontSize` param (`10px` desktop, `20px` TV) | Accompanied by `"Table"` view toggle |
| **Recovery Bar Chart** | Horizontal stacked lift bars (`+€1.8k`, `+€2.4k`, `+€2.2k` = `+€6,400`) | Used on `ai-canvas` (zero chart-metric mismatch) | Explicit currency & confidence range |
| **Dynamic Wire Router** | `svg[data-wire-canvas]` JS anchor solver | Horizontal `L→R`, **reversed `R→L`**, and **vertical `T→B`** auto-routing | Decorative `pointer-events: none` |

## 3. Complete 14-State Interaction Matrix (`renders/h-mod-states-14.png`)
Every interactive surface obeys all 14 states: `Loading` (skeleton), `Empty` (illustrated), `Active` (live Core), `Hover` (`+1px` elevation), `Focus` (`2px` accent ring), `Selected` (tinted hairline + check), `Disabled` (`opacity: 0.42` + reason copy), `Gated` (`Not enabled` lock), `Offline` (local drafts safe), `Syncing` (cursor chip), `Error` (crimson + `Retry sync`), `Success` (check + confirmation), `Confirm` (`Pause / Keep` pair), and `Destructive` (crimson AA `Revoke device`).

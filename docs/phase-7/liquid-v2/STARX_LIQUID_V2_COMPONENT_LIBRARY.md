# StarX Liquid V2 — Component Library Specification

**Status:** Design Approval Gate (`awaiting-owner-approval`) | **Updated:** 2026-12-27 | **Baseline Code Checkpoint:** `f99e8568ecdf91be623ae3fcf911ef44626d0721`
**Visual Reference:** `renders/flagship-g-components-dark.png`, `renders/flagship-g-components-light.png` (`Interactive design prototype — NOT native app`).

## 1. Material Mapping Discipline
- **StarX Obsidian / Porcelain:** Buttons, inputs, data rows, decision cards, tables, charts, inline settings.
- **StarX Crystal:** Floating Split Horizon Dock, Intelligence bridge, revealed window-control capsule, notification toast pill.
- **StarX Frost:** Command Palette (`Ctrl+K`), Categorized App Launcher (`Shift+A`), confirmation dialogs, side inspectors, bottom sheets, tooltips.

## 2. Core Component Contracts
| Component | Variants & States | Geometry / Min Size | Accessibility / Keyboard |
|---|---|---|---|
| **Button** | `Primary` (accent fill), `Quiet` (subtle border), `Warn` (amber review), `Ghost`, `Disabled`, `Sm` | Pill `999px`; `34–44px` height desktop, **`48dp` min touch** | Visible 2px accent focus ring, Enter/Space, `aria-disabled` |
| **Icon Button** | Default, Hover, Active, Notification badge count | `30–36px` pointer / **`48dp` touch wrapper** | Mandatory `contentDescription` / `aria-label` |
| **Segmented Control** | `2–4` short options (e.g. `7d / 30d / 90d`, `Map / Directory / Timeline`) | Pill track + raised active pill | Arrow-key roving tabindex, `role="tablist"` |
| **Toggle Switch** | Off, On, Disabled, Focus | `36×20px` track, `14px` thumb (`48dp` row target) | `role="switch"`, `aria-checked`, Space toggles |
| **Input / Search Pill** | Empty, Focused, Filled, Error, Read-only preview | `38–44px` height, `12–13px` radius (`pill` for global search) | Persistent label (never placeholder-only), Esc clears |
| **Status Badge** | `ok`, `warn`, `err`, `info`, `neutral` (`Not enabled`) | Pill, `10.5px` medium, dot + text label | **Never color alone** — always text label |
| **Decision Card** | Medium risk (`accent` rail), High risk (`warn` rail), Approved | `14–16px` radius, **zero truncation** (wraps cleanly on 700px & 390px!) | Keyboard focusable, grouped actions (`Approve` / `Inspect`) |
| **Optical Slider** | Apparent thickness (`57%`), Refraction (`70%`), Reflection (`35%`), Motion (`65%`) | `6px` track, `16px` knob (`48dp` drag band), `tnum` readout | Left/Right ±1%, PgUp/PgDn ±10% |
| **Frost Dialog / Sheet** | Modal confirm, bottom sheet (mobile), side inspector (desktop) | `18–26px` radius, Frost `28px` blur, Scrim dimmed | Focus trap, `Esc` dismiss, restores trigger focus |
| **Tooltip Pill** | Dock hover / keyboard focus label | `999px` pill, Frost surface, `11px` medium | Shows on hover AND focus-visible; never traps pointer |
| **Ledger Data Table** | Header row, sticky sort, hover, selected, compact density | `0.75px` hairlines only (**zero boxed grid cells**), `tnum` money | `role="table"`, arrow navigation, screen-reader column headers |
| **Split Crystal Dock** | Desktop horizontal (`F1`), Vertical edge (`F2`), Mobile 5-slot (`C1`) | `58px` desktop (`62px` mobile), elevated `50px` center bridge | `Ctrl+1..7`, `Shift+A` Launcher, Left/Right roving focus |
| **Window Reveal Capsule** | Hidden resting, Revealed top-edge (`Alt+Shift+T`), Hover edge strip | `34px` pill, Crystal glass, `0px` layout reflow | `Alt+Shift+T` keyboard toggle; Windows Snap/Maximize intact |
| **Toast / Notification** | Synced offline, Action queued, Approval confirmed, Error retry | `14px` pill, Crystal glass, max 1 visible stack | `aria-live="polite"` (`assertive` for errors), pause on hover |
| **Skeleton Loader** | Text line, KPI block, chart area | Pill bars in `--surface-hover`, subtle shimmer (off in reduced motion) | `aria-busy="true"` on container |

## 3. Chart Palette & Grammar
- Primary series: Brand accent (`#4ADEA5` dark / `#067659` light) smooth Bezier curve (`2.1px`) + soft vertical fade (`16–22% -> 0%`).
- Comparison baseline: Dashed neutral hairline (`28%` ink opacity, `5 5` dash).
- Channel mix / Funnel bars: Rounded pill tracks (`#4ADEA5`, `#7CC4FA`, `#B8A5FA`), zero 3D pie charts.
- Always pair every chart with an accessible `Table` toggle (`role="button"`) so values are readable without vision.

# StarX Liquid V2 — 13-Device Adaptive Design Matrix

**Status:** Design Approval Gate (`awaiting-owner-approval`) | **Updated:** 2026-12-27
**Visual Evidence:** `renders/devices-1-to-10-foldable.png`, `renders/devices-11-12-tv-10ft-void.png` (`1920×1080`), `renders/devices-13-wear-os-apple-watch.png`, `renders/flagship-c1-mobile-dark-winner.png`, `renders/flagship-c-medium-700x900-dark.png`.

| # | Device Category | Target Size / Breakpoint | Shell & Chrome | Key Layout & Interaction Adaptation | Special Constraints |
|---|---|---|---|---|---|
| **1** | **Windows 11 Desktop** | `1280×720` – `3840×2160` | Split Crystal Horizon Dock (`F1`) + floating auto-reveal Win32 capsule (`Alt+Shift+T`) | Full Command Stream + Open Horizon (`A1`/`B1`); snap layouts & multi-monitor safe | Native Win32 DWM resize/snap preserved; never trap in fullscreen |
| **2** | **macOS Desktop** | `1280×800` – Retina 5K | Native traffic lights respected + macOS Tahoe-inspired glass dock option | Native menu bar commands (`⌘K`, `⌘1..7`); pointer hover magnification | Apple source-readiness stays separated from verified Windows runtime |
| **3** | **Linux Desktop** | `1280×720` – `2560×1440` | CSD fallback window capsule w/ solid safe drop border | Matches `F1` Horizon or `F2` Vertical Edge Dock on wide screens | Safe Wayland/X11 solid fallback if blur unavailable |
| **4** | **Chromebook** | `1366×768` (pointer + touch) | Compact height-aware dock (`F2` optional) | Collapses extra vertical padding; `48dp` touch targets kept active | Supports hybrid keyboard + stylus/finger |
| **5** | **Android Phone** | `320×640` – `430×932` (`<600px`) | 5-slot floating Crystal bottom bar w/ elevated AI bridge | **Priority-First Stack (`C1`)**: Urgent decisions FIRST, brief second, 3-up metrics, spark peek | `320px` sync chip condenses to numeric badge (`2`) so zero horizontal crush! |
| **6** | **iPhone** | `375×812` – `430×932` | Native SwiftUI bottom pill respecting Dynamic Island & Home Indicator | Same `C1` priority stack; native sheet detents (`medium` / `large`) | Keyboard-aware composer lift; haptic confirmation on approvals |
| **7** | **Android Tablet** | `600×900` – `1280×800` | Left slim Crystal rail (`64px`) + adaptive 2-pane content | `medium-700`: **2-column wrapped approval cards — zero truncation!** | Orientation change preserves scroll & active thread |
| **8** | **iPad** | `768×1024` – `1366×1024` | Split View + Stage Manager responsive rail | Supports trackpad hover magnification, keyboard shortcuts, Apple Pencil note annotation (future) | Graceful resize down to narrow Split View (`320px`) |
| **9** | **Foldable (Book Mode)** | `673×841` – `1100×900` | Slim rail + dual-pane list/detail **respecting physical hinge seam** | Zero text or interactive buttons cross the center hinge keep-out band | Verified against `WindowLayoutInfo` folding feature bounds |
| **10** | **Foldable (Tabletop / Flex)** | Half-opened horizontal hinge | Upper half: Horizon chart / brief / active thread; Lower half: Quick approve deck | Controls rest comfortably below fold for desk-top hands-free triage | Zero clipped headers near crease |
| **11** | **Android TV** | `1920×1080` (`10-ft`) | **Void `#000000` OLED**, 5% safe overscan margin, no bottom dock | **Monitoring-only!** Revenue KPI (`84px`), pending approvals count, AI fleet status | Zero sensitive actions/edits on TV; strong D-Pad focus ring; `2px/5m` burn-in drift |
| **12** | **Apple TV** | `1920×1080` (`10-ft`) | Same Void OLED monitoring grammar w/ tvOS parallax focus | Monitoring-only executive wallboard; Siri Remote swipe focus | Approve on Phone/Desktop prompt only |
| **13** | **Wear OS & Apple Watch** | Circular `320px` / Rect `280×336` | Zero chrome; pure `#000000` OLED safe-area inset | **Companion-only:** 1 primary metric (`€48.9k`) OR 1 approval prompt + **max 2 actions** (`Approve` / `Skip`) | Rotary bezel / Digital Crown scroll; high-contrast glance readability |

## Breakpoint Boundary Matrix
- `0–359px` (**Ultra-Compact**): Condensed sync chip (`2`), stacked single-column CTAs, zero overflow.
- `360–599px` (**Compact Phone**): `C1` priority stack, floating 5-slot Crystal bottom bar.
- `600–839px` (**Medium / Foldable**): `64px` left Crystal rail, 2-column **wrapped** approval cards (zero truncation!).
- `840–1199px` (**Expanded Tablet / Split**): Rail + list/detail panes, optional right inspector toggle.
- `1200–1599px` (**Large Desktop**): `A1`/`B1` asymmetric Command Stream + Open Horizon + `F1` Split Crystal Horizon Dock.
- `1600px+` (**Immersive / Ultrawide**): Centered `1440px` optical stage or optional `F2` Vertical Edge Dock + persistent inspector.

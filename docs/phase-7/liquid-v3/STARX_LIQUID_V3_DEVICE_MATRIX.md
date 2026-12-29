# StarX Liquid V3 — 13 Device Categories Matrix

All 13 categories are rendered in high fidelity with realistic device aspect ratios (zero stretched wireframes). **Apple platforms remain explicitly `Source-ready only — no macOS host validation`.**

| # | Device Category | Render Board | Aspect / Layout Grammar | Interaction / Safety Guard | Validation Status |
|---|---|---|---|---|---|
| 1 | **Android Phone** | `f-devices-phones-tablets-foldables.png` | `9:18` portrait, single-col decision-first, compact pill dock | Touch `48dp` targets, safe insets | Prototype ready |
| 2 | **Android Tablet** | `f-devices-phones-tablets-foldables.png` | `16:10` landscape, left Navigation Rail + split brief/chart | Multi-pane drag & keyboard | Prototype ready |
| 3a | **Foldable Book** | `f-devices-phones-tablets-foldables.png` | Unfolded dual-pane + amber hinge keep-out band | Zero text/control on hinge seam | Prototype ready |
| 3b | **Foldable Tabletop** | `f-devices-phones-tablets-foldables.png` | 90° flex: top telemetry, bottom quick-approve deck | Bottom half thumb ergonomics | Prototype ready |
| 4 | **iPhone** | `f-devices-phones-tablets-foldables.png` | `9:18` Porcelain Light, Dynamic Island & Home Indicator safe area | SwiftUI/Metal glass parity | **`Source-ready only`** |
| 5 | **iPad** | `f-devices-phones-tablets-foldables.png` | `4:3` Split View multitasking (Inbox + AI Draft Preview) | Pointer + Pencil + Split drag | **`Source-ready only`** |
| 6 | **Windows 11 Desktop** | `f-devices-desktops.png` | DWM borderless frame, Snap Zones, bottom Split Crystal Dock | `Alt+Shift+T` reveal, `Esc` exits | Prototype ready |
| 7 | **macOS Desktop** | `f-devices-desktops.png` | Traffic lights, Tahoe glass light canvas, `Cmd+K`, bottom dock | Native menu bar integration | **`Source-ready only`** |
| 8 | **Linux Desktop** | `f-devices-desktops.png` | Wayland/X11 CSD safe border, left Navigation Rail | Solid fallback when blur absent | Prototype ready |
| 9 | **Chromebook** | `f-devices-desktops.png` | `1366×768` hybrid keyboard + `48dp` touch decision buttons | Compact bottom dock | Prototype ready |
| 10 | **Android TV** | `f-devices-tv-10ft-oled.png` | `1920×1080` Void OLED, Leanback D-Pad focus, `20px` Y-axis ticks | **Monitoring-only**, `2px/5m` drift, `5%` overscan | Prototype ready |
| 11 | **Apple TV (tvOS)** | `f-devices-tv-10ft-oled.png` | Distinct tvOS parallax Focus Engine card, Siri Remote prompt | **Monitoring-only** · approve on iPhone | **`Source-ready only`** |
| 12 | **Wear OS Watch** | `f-devices-watches-wear-apple.png` | Circular OLED inset, `Medium risk · 1 of 2` pill | **`Hold to review`** · open Phone | Prototype ready |
| 13 | **Apple Watch** | `f-devices-watches-wear-apple.png` | Rectangular OLED inset, KPI + risk readout | **`Hold to review`** · open iPhone | **`Source-ready only`** |

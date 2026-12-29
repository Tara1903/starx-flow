# StarX Liquid vNext — Responsive & 13-Device Matrix

**Date:** 2026-12-26 | **Breakpoints (`dp`):** `0 | 360 | 600 | 840 | 1200 | 1600`.
**Test Width Matrix (`dp`):** `320, 360, 390, 600, 700, 839, 840, 841, 900, 1024, 1199, 1200, 1440, 1600, 1920`.
**Rule:** Adapt by *width, height, orientation, hinge posture, input modality, DPI, and GPU capability* — never by device-name strings alone.

## 1. Adaptive Layout Profiles (6 Breakpoint Tiers)
| Width Tier | Class | Navigation Shell | Content Grid | Dock / Bottom Clearance |
|---|---|---|---|---|
| `< 360dp` (Watch / Ultra-compact) | Wear / Narrow Phone | Circular/square safe-area `ScalingLazyColumn` (Watch) or 4-item compact dock | 1 focal metric + max 2 centered stacked actions (Watch); single column | `safeDrawingPadding()` + rotary |
| `360–599dp` | Phone (Android / iPhone) | **Pinned 5-item floating bottom dock** + Apps sheet (`More`) | Single column; **2×2 open metric strip** so Revenue chart stays *above* fold | `88dp + IME + nav inset` (zero `Mon–Sun` clipping!) |
| `600–839dp` | Foldable / Small Tablet | **6-item calm floating rail or bottom dock** + Apps | **Hinge-aware split** when posture = half-open/flat-book (zero card across hinge!) | `safeDrawingPadding()` + hinge exclusion rect |
| `840–1199dp` | Tablet / iPad / Small Laptop | **Calm 6–7 icon floating rail** + Apps button (kills `v7-final` 18-icon wall!) | 2-pane Inbox/CRM/Calendar; 8-col Bento | `88dp` clearance, unclipped composer |
| `1200–1599dp` | Desktop / Laptop / Chromebook | **Floating bottom-center dock** (7–9 items incl. folded `Ask StarX` orb) + Auto-reveal topbar | **12-col asymmetric Bento** (`7/5` + `5/4/3`); **3-pane Inbox** | `96dp` clearance — fits clean at `1440×900` |
| `>= 1600dp` | Ultrawide / Large Monitor | Centered dock (`maxWidth` bounded) + Auto-reveal topbar | Centered max-width (`1520–1680dp`) or user-expanded split workspace | `96dp` clearance + multi-monitor DPI clamping |

## 2. All 13 Device Categories & Verification Scope
| # | Device Category | Class | Runtime Scope | Current Verification Reality |
|---|---|---|---|---|
| 1 | **Windows Desktop** | Full OS | Immersive undecorated Win32, Snap/resize/drag/tray/multi-window/monitor memory, `DIRECT3D` SKSL | **Verified locally on host** (`desktopApp` live!) |
| 2 | **Android Phone** | Full OS | Edge-to-edge, IME-safe composer, predictive back, haptics, AGSL (API 33+) / fallback | **Android API 36 emulator (`Pixel_10_Pro_XL`)** available |
| 3 | **Android Tablet** | Full OS | Calm floating rail, 2-pane Inbox/CRM, stylus/keyboard shortcuts | **Emulator AVD / Desktop resized test** |
| 4 | **Android Foldable** | Full OS | `WindowInfoTracker` hinge posture, tabletop/book split, continuity on fold/unfold | **Emulator hinge posture / Desktop `673×841` test** |
| 5 | **macOS Desktop** | Full OS | Left traffic-light window controls, native menu bar, Metal | **Source-ready only** (no macOS/Xcode host) |
| 6 | **iPhone** | Full OS | SwiftUI tokens, Dynamic Island safe area, Face ID, APNs | **Source-ready only** (compile/runtime deferred) |
| 7 | **iPad** | Full OS | Split View / Stage Manager, pointer hover, Pencil-safe targets | **Source-ready only** (compile/runtime deferred) |
| 8 | **Linux Desktop** | Full OS | DE-adaptive undecorated frame, OpenGL/Vulkan SKSL, tray | **Source-ready** (buildable via JVM; Linux runtime deferred) |
| 9 | **Chromebook** | Full OS | Android/adaptive resize across `600–1920dp`, keyboard + trackpad hover | **Layout covered via Android resize**; ChromeOS hw deferred |
| 10 | **Android TV** | **Monitoring only** | 10-ft `48–64dp` margins, `42–56sp` heading / `24–32sp` body, D-pad focus `<=1.03`, burn-in shift, QR pairing; **no edit/finance/approve** | **Build verified (`3.63 MB`); emulator capture pending Stage F** |
| 11 | **Apple TV** | **Monitoring only** | tvOS focus engine, read-only mirror of Android TV | **Source-ready only** (deferred) |
| 12 | **Wear OS** | **Companion** | Circular safe-area `ScalingLazyColumn`, 1 metric + max 2 compact centered actions, rotary, haptics, handoff | **Build verified (`3.62 MB`); Wear emulator pending Stage F** |
| 13 | **Apple Watch** | **Companion** | SwiftUI watchOS circular/rectangular safe area, Crown scroll, handoff | **Source-ready only** (deferred) |

## 3. Window Height & Edge-Case Guards
- **Short laptop height (`1280×720`, `1366×768`):** Automatically tighten hero top padding (`20dp→12dp`) & stat strip rhythm (`Compact` vertical adaptive step) so `Revenue Pulse` + `Needs Your Attention` remain readable above the dock without cutting off chart axes!
- **Tall portrait (`390×844`, `1080×2400`):** Vertical scroll with sticky bottom dock & IME `imePadding()`.
- **RTL & Font Scale (`2.0x`):** Directional Lucide icons mirror; metric strips reflow to 2-col or vertical stack cleanly without truncation or overlap.
- **TV/Watch Guardrail:** Zero `...` overflow menus, zero stretched text, zero clipped corners, zero unauthorized editing/financial actions.

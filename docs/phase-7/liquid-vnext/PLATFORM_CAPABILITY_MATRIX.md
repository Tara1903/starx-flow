# StarX Liquid vNext — Platform Capability & Tiering Matrix

**Date:** 2026-12-26 | Distinguishes **Tier A** (pure visual/UX over existing backend), **Tier B** (native OS interop), and **Tier C** (backend-dependent — honest unavailable state until approved).

## 1. Tier Summary Matrix
| Capability Area | Tier | Windows Desktop | Android (Phone/Tab/Fold) | Android TV | Wear OS | Apple (iOS/iPad/macOS/tv/watch) |
|---|---|---|---|---|---|---|
| 8 Appearance Modes & Neutral Palette | **A** | Full | Full | Dark/OLED/HC | Dark/OLED/HC | Source-ready |
| Geist Sans / Space Grotesk / Geist Mono | **A** | Bundled | Bundled | Bundled | Bundled | Source-ready |
| Original Layered Icons + Lucide Outline | **A** | Full | Full | Monitoring subset | Glance subset | Source-ready |
| Volumetric Liquid Glass (13 effects, `<=2` focal) | **A/B** | Full **SKSL** (`DIRECT3D`/GL) | **AGSL** API 33+; Blur+Rim 31–32; Solid <=30 | Minimal frosted / solid | Minimal frosted / solid | Source-ready SwiftUI/Metal hook |
| Immersive Borderless Window + Auto-Reveal Topbar | **B** | **Win32 JNA/native interop** (no classic titlebar, Snap, resize, tray, monitor clamp) | Edge-to-edge + `safeDrawingPadding()` | Fullscreen 10-ft | Circular safe area | Source-ready (`NSWindow` / safe area) |
| Multi-window / Detachable Panels / PiP Orb | **B** | Native Compose secondary windows | Split/multi-window + fold continuity | N/A | N/A | Source-ready |
| System Tray / Global Shortcuts (opt-in) | **B** | JVM `SystemTray` / Win32 hook (opt-in) | App shortcuts / tile | N/A | Complications / Tile | Source-ready |
| Floating Dock (`1.0→1.12`) + App Launcher (`5×3`) | **A** | Full (pointer mag, drag reorder) | 5-item bottom / 6–7 rail (no hover mag) | D-pad strip / focus | N/A (1 metric + 2 pills) | Source-ready |
| `Ctrl/Cmd+K` Command Palette (`Search`/`Actions`/`Recents`) | **A** | Full keyboard + NL route | Sheet via Search tap | N/A (read-only) | N/A | Source-ready |
| Asymmetric Bento Home + Local Customize/Presets | **A** | Drag/resize/undo/reset (DataStore) | Responsive stack / toggle | Read-only fixed | N/A | Source-ready |
| Native Canvas Charts (`0`-baseline, crosshair, table) | **A** | Full | Full | Read-only unstretched | N/A | Source-ready |
| Hinge-Aware Foldable Split | **B** | N/A | `WindowInfoTracker` posture | N/A | N/A | N/A (iPad Stage Mgr) |
| Predictive Back / Haptics / Rotary Input | **B** | N/A (Esc/Enter/Tab) | Predictive back + `HapticFeedback` | D-pad + Back | Rotary + haptics | Source-ready |
| **8-Char OTP + PKCE S256 (No WebView)** | **A** | System browser + `127.0.0.1:0` loopback | Custom Tabs / system browser | QR/OTP pairing | Phone handoff/OTP | Source-ready |
| **Creem Billing** (Zero Polar) | **A** | System browser checkout | System browser checkout | Hidden (policy) | Hidden | Source-ready |
| AI-Generated UI / Forms / Wallpapers | **C** | **Flagged (`false`)** — Honest unavailable card | Flagged | N/A | N/A | Flagged |
| Predictive ML Forecasts / Extended Replay | **C** | **Flagged (`false`)** — No fabricated lines! | Flagged | Flagged | N/A | Flagged |
| Realtime Voice Streaming | **C** | **Flagged (`false`)** (`NEXT_PUBLIC_ENABLE_VOICE_SIMULATION` stays unset/false) | Flagged | N/A | Flagged | Flagged |
| Governed Agent Memory Editor | **C** | **Flagged (`false`)** — Honest unavailable card | Flagged | N/A | N/A | Flagged |
| Cross-Device Layout / Theme Sync API | **C** | **Local DataStore only**; sync flagged until API | Local DataStore only | Local prefs | Local prefs | Local prefs |
| Custom Schema Widget Query Builder | **C** | **Flagged (`false`)** | Flagged | N/A | N/A | Flagged |

## 2. Win32 Native Interop Plan (Stage F — `desktopApp` Only)
- Use JNA (or verified JDK/LWJGL/Skiko window handle access — inspect exact license & size before adding!) **only** inside `desktopApp` so `shared`/`composeApp`/`wearApp`/`tvApp` stay pure.
- Required capabilities: `undecorated = true` Compose `Window`, `WS_THICKFRAME | WS_MAXIMIZEBOX | WS_MINIMIZEBOX` + `WM_NCHITTEST` (`HTCAPTION`, `HTMAXBUTTON` for **Windows 11 Snap Layouts**!), `HTLEFT/RIGHT/TOP/BOTTOM/CORNERS` resize zones, `WM_GETMINMAXINFO` taskbar-safe maximize, DPI-aware monitor bounds clamping on restore, clean system tray minimize/restore.
- **Safety:** Always keep `Alt+Shift+T`, `Alt+F4`, `Esc` fullscreen exit, and right-aligned window controls reachable; never trap the user without exit/minimize/close.

## 3. Honest Platform Limitations
- **Apple hardware unavailable:** `macOS`/`iOS`/`iPadOS`/`tvOS`/`watchOS` SwiftUI files will be updated cleanly to vNext tokens/layouts, labeled **`Source-ready (Xcode compile & runtime deferred)`**.
- **Wear OS & Android TV emulators:** Currently Android phone AVD (`Pixel_10_Pro_XL`) is verified locally; Wear/TV emulators require installing system images (`sdkmanager`) or real hardware — keep status explicit (`Build verified; emulator capture pending`).
- **Zero-spend (`₹0`):** Zero new paid fonts, APIs, icon packs, cloud services, or Apple developer hardware purchases.

# StarX Liquid V3 — Native Platform Matrix (13 Device Categories)

**Honesty Rule:** Every status distinguishes **Runtime-verified**, **Build-verified**, **Planned (Stage 2)**, and **Source-ready only (no hardware/host)**.

| # | Device Category | KMP Module / Target | Optical Renderer | Pilot Status | Full Rollout / Hardware Status |
|---|---|---|---|---|---|
| 1 | **Windows Desktop (1440×900 / 1280×720 / 1920×1080)** | `:desktopApp` (JVM 17 + Skiko + JNA 5.6) | Skia SKSL V3 Dual-Texture | **Runtime-verified in Pilot** (CPU raster + live AWT/Skiko GPU window) | Win11 Snap / multi-monitor hardware check in Stage 3 |
| 2 | **Linux Desktop (Wayland / X11)** | `:desktopApp` (shared JVM) | Skia SKSL / CSD fallback | Source-shared (not run on Linux host) | Planned Stage 2/3 |
| 3 | **macOS Desktop** | `mobile/apple/macos` + `:desktopApp` | Metal / Skia (`source-ready`) | **`Source-ready only — no macOS host`** | Blocked locally (requires macOS/Xcode) |
| 4 | **Chromebook (1366×768 hybrid)** | `:composeApp` / `:desktopApp` | AGSL / RenderEffect / SKSL | Breakpoint-covered in adaptive sweep | Hardware validation pending |
| 5 | **Android Smartphone (`Pixel_10_Pro_XL`, 390–448dp)** | `:composeApp` (API 29–36) | AGSL V3 (`API 33+`) / `RenderEffect` (`31–32`) / Canvas (`29–30`) | **Runtime-verified in Pilot** (AVD emulator + MP4 motion) | Physical device + 120Hz thermal check in Stage 3 |
| 6 | **Android Compact Phone (320–360dp)** | `:composeApp` | AGSL / Fallback | Adaptive width sweep on desktop host | AVD resize check in Stage 2/3 |
| 7 | **Android Tablet (840–1199dp)** | `:composeApp` | AGSL / `RenderEffect` | Calm floating rail shared in `:app-ui` | Tablet AVD verification Stage 2 |
| 8 | **Android Foldable (Unfolded / Hinge `673–841dp`)** | `:composeApp` | AGSL / Dual-pane | Dual-pane layout shared in `:app-ui` | FoldingFeature hinge test Stage 2/3 |
| 9 | **Android TV / 10-ft OLED** | `:tvApp` | Solid high-contrast (`5%` overscan, `2px/5m` drift) | Preserved untouched in Pilot | Stage 2 V3 token upgrade (monitoring-only) |
| 10 | **Wear OS Watch** | `:wearApp` | Solid high-contrast (`Hold to review`) | Preserved untouched in Pilot | Stage 2 V3 token upgrade (`Open Phone to approve`) |
| 11 | **iPhone (iOS)** | `mobile/apple/ios` + `composeApp:iosMain` | Source-ready fallback | **`Source-ready only — no macOS host`** | Blocked locally (requires macOS/Xcode) |
| 12 | **iPad (iPadOS)** | `mobile/apple/ios` | Source-ready fallback | **`Source-ready only — no macOS host`** | Blocked locally (requires macOS/Xcode) |
| 13 | **Apple Watch / Apple TV** | `mobile/apple/{watchos,tvos}` | Source-ready SwiftUI | **`Source-ready only — no macOS host`** | Blocked locally (requires macOS/Xcode) |

**Host Toolchain Confirmed:** `JAVA_HOME = C:\Program Files\Microsoft\jdk-17.0.20.8-hotspot\`, Android SDK `C:\Users\taras\AppData\Local\Android\Sdk` (`android-35`, `android-36`, build-tools `34.0.0`/`36.0.0`), AVD `Pixel_10_Pro_XL`, physical USB devices `0`.

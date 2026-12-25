# 04 — Platform Compatibility Matrix (13 Device Categories)

| # | Device Category | UI / Host Tech | Proposed Min OS | Arch Priority | Local Host Capability | M00 Status |
|---|---|---|---|---|---|---|
| 1 | Android Phone | Compose Multiplatform | API 29 (confirm ADR-003 vs existing 26) | ARM64 | SDK `35`/`36`, AVD `Pixel_10_Pro_XL` (S22 candidate offline) | Existing v1.0.1 (`mobile/`) — Phase 7 not started |
| 2 | Android Tablet | Same Android app (adaptive) | API 29 | ARM64 | Need tablet AVD/system-image download | Planned (M22) |
| 3 | Android Foldable | Same Android app (posture) | API 29 | ARM64 | Need foldable AVD | Planned (M22) |
| 4 | Chromebook | Adaptive Android runtime | ChromeOS Android 11+/13+ | x86_64/ARM64 | Resizable emulator only; **real ChromeOS device missing** | Planned (M23, hardware-dependent) |
| 5 | Windows | Compose Desktop / JVM | Windows 11 | x64 | **Native host** (i7-1355U, Iris Xe, 16 GB RAM) | Planned (M23) |
| 6 | Linux | Compose Desktop / JVM | Ubuntu 22.04 LTS | x64 | WSL2 `StarX-SXIE-Verify` (headless build only — **no GUI proof**) | Planned (M23, conditional) |
| 7 | Wear OS | Compose for Wear OS | Wear OS 4 / API 33 (confirm) | ARM64/x86_64 | Need Wear OS AVD | Planned (M22) |
| 8 | Android TV | Compose for TV | Android TV 11 / API 30 (confirm) | ARM64/x86_64 | Need TV AVD (TCL Android TV candidate offline) | Planned (M22) |
| 9 | iPhone | Compose Multiplatform iOS | iOS 16 | ARM64 | No macOS host locally | **Source-ready only** (native build deferred) |
| 10 | iPad | Shared iOS app (adaptive) | iPadOS 16 | ARM64 | No macOS host locally | **Source-ready only** (native build deferred) |
| 11 | macOS | Compose Desktop / JVM + interop | macOS 13 | ARM64/x64 | No macOS host locally | **Source-ready only** (native build deferred) |
| 12 | Apple Watch | Native SwiftUI watchOS | watchOS 9/10 (confirm) | ARM64 | No macOS host locally | **Source-ready only** (native build deferred) |
| 13 | Apple TV | Native SwiftUI tvOS | tvOS 16 (confirm) | ARM64 | No macOS host locally | **Source-ready only** (native build deferred) |

## GPU / Optical Rendering Support Matrix
| Target | Primary Optical Path | Fallback Path |
|---|---|---|
| Android 13+ (API 33+) | `AGSL RuntimeShader` + `RenderEffect` | Balanced Canvas layered glass |
| Android 12 (API 31–32) | `RenderEffect` blur + edge Fresnel/specular shader layer | Balanced Canvas layered glass |
| Android 8–11 (API 26–30) | Layered Compose Canvas glass (explicitly NOT labelled volumetric refraction) | Efficiency solid readable surface |
| Windows / Linux / macOS | Skia `RuntimeEffect` (SKSL) verified in M03 prototype | Efficiency solid / lightweight translucent surface |
| iOS / iPadOS / tvOS / watchOS | Skia/SKSL or native SwiftUI/Metal (source-ready plan only) | Reduced-transparency solid material |
| Wear OS / Android TV | Efficiency/Balanced battery- & 10-ft-friendly materials | Solid high-contrast surfaces |

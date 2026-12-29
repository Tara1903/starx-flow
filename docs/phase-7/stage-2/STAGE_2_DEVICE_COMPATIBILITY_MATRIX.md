# StarX Flow Phase 7 Stage 2 — Exact 13-Device Compatibility Matrix

Do **not** expand or reduce this approved 13-category list. Compact Android smartphones remain a subcategory of **#1**. Apple TV (**#11**) and Apple Watch (**#13**) remain separate categories.

| # | Device Category | Required Experience | Target / Module | Stage 2 Verification Status |
|---:|---|---|---|---|
| 1 | **Android smartphones** *(incl. compact)* | Hybrid bottom dock, action-first UX, safe areas, IME | `:composeApp` | **Runtime verified** (`Pixel_10_Pro_XL` AVD API 36 + compact `720×1600 @ 320dpi` sim) |
| 2 | **Android tablets** | Adaptive rail (`< 840dp` / touch split) or bottom dock (`1280×800dp` wide landscape), master-detail | `:composeApp` | **Layout / `wm size` simulated** (`2560×1600 @ 320dpi` = `1280×800dp` bottom-dock mode, `1024×768`, `840×900` rail/split; physical pending) |
| 3 | **Android foldables** | `FoldingFeature`/hinge-aware dual-pane continuity | `:composeApp` | **Layout / `wm size` simulated** (`2208×1840 @ 420dpi` dual-pane, `673×841` portrait cover view, `840×700` synthetic hinge-split preview; physical pending) |
| 4 | **iPhone** | Native phone UX (`TabView` + `ComposeApp.framework`) | `mobile/apple/ios`, `mobile/iosApp` | **Source-ready only** (no macOS/Xcode host) |
| 5 | **iPad** | Adaptive multitasking (`NavigationSplitView`) | `mobile/apple/ios`, `mobile/iosApp` | **Source-ready only** (no macOS/Xcode host) |
| 6 | **Windows** | Full immersive borderless OS, Snap, Tray, PiP, SKSL | `:desktopApp` | **Runtime verified** (CPU matrix + live `DIRECT3D` GPU + Win32 JNA) |
| 7 | **macOS** | Platform-adaptive desktop (`packageDmg`, Keychain) | `:desktopApp`, `mobile/apple/macos` | **Source-ready only** (no macOS/Xcode host) |
| 8 | **Linux** | Adaptive native desktop application | `:desktopApp` | **Source-shared KMP** (Linux runtime host pending) |
| 9 | **Chromebooks** | Touch + pointer + keyboard hybrid (`EXPANDED`) | `:composeApp` / `:desktopApp` | **Layout-shared** (`1280×720`/`1440×900`; physical Chromebook pending) |
| 10 | **Android TV** | 10-ft monitoring-only, D-pad focus, OLED burn-in shift | `:tvApp` | **APK built & preview UI verified** (`:tvApp:assembleDebug`; physical TV pending) |
| 11 | **Apple TV** | 10-ft monitoring-only, read-only totals | `mobile/apple/tvos` | **Source-ready only** (no macOS/Xcode host; separate from #13) |
| 12 | **Wear OS** | Companion (summary, alerts, status, safe phone handoff) | `:wearApp` | **APK built & preview UI verified** (`:wearApp:assembleDebug`; physical watch pending) |
| 13 | **Apple Watch** | Companion (summary, alerts, safe iPhone handoff) | `mobile/apple/watchos` | **Source-ready only** (no macOS/Xcode host; separate from #11) |

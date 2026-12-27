# StarX Liquid V5 — Device Verification Matrix

| Device Category | Build Artifact | V5 Evidence Status |
|---|---|---|
| Windows Desktop | `:desktopApp:createDistributable` | **V5 captured (55 PNGs) + Win32 JNA Snap/DWM/tray/PiP coded**; AC GPU re-bench & live Snap clip pending |
| macOS / Linux Desktop | JVM KMP shared + `StarXMacApp.swift` | Source-aligned; native runtime deferred |
| Chromebooks | Shared adaptive layout (`>= 840dp`) | Desktop responsive width previews captured (`840`, `900`, `1024`, `1200`) |
| Android Smartphones | `:composeApp:assembleDebug` (`BUILD SUCCESSFUL`) | Desktop `320`/`360`/`390` previews captured; **real AVD runtime pending (V5.4)** |
| Android Tablets | `:composeApp:assembleDebug` | Desktop `840`/`841`/`1024` previews captured; real tablet runtime pending |
| Android Foldables | `:composeApp:assembleDebug` | Desktop `600`/`673`/`839` previews captured; posture runtime pending |
| Android TV | `:tvApp:assembleDebug` (`BUILD SUCCESSFUL`) | **Install `android-36;android-tv;x86_64` & capture real runtime (V5.6)** |
| Wear OS | `:wearApp:assembleDebug` (`BUILD SUCCESSFUL`) | **Install `android-36;android-wear-signed;x86_64` & capture real runtime (V5.6)** |
| iPhone / iPad | `mobile/apple/ios/StarXIOSRootView.swift` | **Source-ready only** (updated to V5 glossary & D-L05 tint); Xcode runtime deferred |
| Apple TV | `mobile/apple/tvos/StarXTVApp.swift` | **Source-ready only** (burn-in offset added); Xcode runtime deferred |
| Apple Watch | `mobile/apple/watchos/StarXWatchApp.swift` | **Source-ready only**; Xcode runtime deferred |

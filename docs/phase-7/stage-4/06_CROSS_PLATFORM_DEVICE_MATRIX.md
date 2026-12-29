# StarX Flow Phase 7, Stage 4 — Cross-Platform Device Matrix (Exact 13 Categories)

| # | Category | Build Artifact | Local Verification Tier | Physical HW Status |
|---|---|---|---|---|
| 1 | Android smartphones | `composeApp` APK (`universal` + `arm64-v8a`) + AAB | Release-signed internal test build + unit tests | Pending owner Samsung S22 USB/Wi-Fi connect |
| 2 | Android tablets | `composeApp` adaptive APK/AAB | Unit/layout verified (`840dp`–`1199dp`) | Pending HW |
| 3 | Android foldables | `composeApp` adaptive APK/AAB | Unit/layout verified (`673dp` hinge seam) | Pending HW |
| 4 | iPhone | Source (`iosApp/`) | `BLOCKED — EXTERNAL DEPENDENCY` (no macOS/Xcode) | Pending macOS |
| 5 | iPad | Source (`iosApp/`) | `BLOCKED — EXTERNAL DEPENDENCY` (no macOS/Xcode) | Pending macOS |
| 6 | Windows | `StarXFlow` portable + EXE/MSI | Packaged on Win11 (`jdk.unsupported` fixed) | Owner Dell Inspiron 14 5430 ready |
| 7 | macOS | Source (`desktopApp` macOS config) | `BLOCKED — EXTERNAL DEPENDENCY` (no macOS/Xcode) | Pending macOS |
| 8 | Linux | Source + KMP desktop target | Source-ready (no GUI runtime tested) | Pending HW |
| 9 | Chromebooks | `composeApp` Android adaptive | Adaptive layout source-ready | Pending HW |
| 10 | Android TV | `tvApp` APK (read-only monitoring) | Release-signed internal test build (API 30 fallback, no AGSL) | Pending owner TCL Android 11 TV connect |
| 11 | Apple TV | Source (`apple/`) | `BLOCKED — EXTERNAL DEPENDENCY` (no macOS/Xcode) | Pending macOS |
| 12 | Wear OS | `wearApp` APK (companion + phone handoff) | Release-signed internal test build | Pending HW |
| 13 | Apple Watch | Source (`apple/`) | `BLOCKED — EXTERNAL DEPENDENCY` (no macOS/Xcode) | Pending macOS |

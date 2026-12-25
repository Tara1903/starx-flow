# StarX Flow Apple Source-Ready Projects (M24)

**Status:** **`source-ready only`** — native macOS/Xcode compilation, signing, TestFlight, and App Store verification are **explicitly deferred** (`₹0` paid macOS cloud / Apple Developer membership policy).

| Target | Path | Mode |
|---|---|---|
| iPhone / iPad | `mobile/iosApp/` (existing) + `mobile/apple/ios/PrivacyInfo.xcprivacy` | Compose Multiplatform iOS (adaptive) |
| macOS | `mobile/apple/macos/StarXMacApp.swift` | Compose Desktop JVM / SwiftUI host wrapper |
| Apple Watch | `mobile/apple/watchos/StarXWatchApp.swift` | Companion-only (high-risk forces iPhone handoff) |
| Apple TV | `mobile/apple/tvos/StarXTVApp.swift` | 10-ft read-only display (`tv_display_readonly` pairing) |

See `docs/phase-7/10_RELEASE_PACKAGING_AND_APPLE_ACTIVATION.md` for step-by-step macOS activation instructions when a macOS host becomes available.

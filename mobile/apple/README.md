# StarX Flow Apple Source-Ready Projects (M24)

**Status:** **`Source-ready only — no macOS/Xcode host`** — native macOS/Xcode compilation, Metal shaders, signing, TestFlight, and App Store verification are **explicitly deferred** (`₹0` paid macOS cloud / Apple Developer membership policy).

- **Commercial Billing:** Creem is sole Merchant of Record (`Polar: 0`); Single Platform includes all 5 approved channels (`WhatsApp`, `Instagram`, `Messenger`, `Email`, `Web Chat`).
- **Meta Status:** 11/11 live Meta permissions, 4/4 active webhooks; Embedded Signup popup disabled pending Config ID; 7-day `HUMAN_AGENT` tag disabled pending separate Meta approval.

| Target | Path | Mode |
|---|---|---|
| Shared Apple API & Keychain | `mobile/apple/shared/StarXAppleApiBridge.swift` | Pairing v1.1 + `GET /api/mobile/v1/pairing/verify` + Keychain + HTTPS enforcement |
| iPhone / iPad | `mobile/iosApp/` + `mobile/apple/ios/{Info.plist,StarXFlow.entitlements,PrivacyInfo.xcprivacy,StarXIOSRootView.swift}` | Compose Multiplatform iOS adaptive host (`NavigationSplitView` / `TabView`) |
| macOS | `mobile/apple/macos/StarXMacApp.swift` | Compose Desktop JVM (`:desktopApp:packageDmg`) / SwiftUI host wrapper w/ `⌘K` |
| Apple Watch | `mobile/apple/watchos/StarXWatchApp.swift` | Companion-only (`watch_companion` pairing; high-risk forces iPhone handoff) |
| Apple TV | `mobile/apple/tvos/StarXTVApp.swift` | 10-ft read-only display (`tv_display_readonly` pairing; aggregate-only 30s polling) |
| Contract Tests | `mobile/apple/tests/StarXAppleContractTests.swift` | `XCTestCase` (8-char unambiguous OTP alphabet + HTTPS-only policy) |

See `docs/phase-7/10_RELEASE_PACKAGING_AND_APPLE_ACTIVATION.md` for step-by-step macOS activation instructions when a macOS host becomes available.

# Phase 8 — Release Matrix (`v1.1.3-phase8` Latest)

Public Releases Repository: `https://github.com/Tara1903/starx-flow-releases`
Latest Tag: `https://github.com/Tara1903/starx-flow-releases/releases/tag/v1.1.3-phase8`
Latest Checksums (`v1.1.3-phase8/SHA256SUMS.txt`): `33fe78670c9d71fbe10d25858bc6f407dcf7840d966b66e76bb304eb99b328fa`
Android Signing Cert SHA-256: `E9:BA:16:60:16:E2:FF:F0:70:D3:5D:68:2C:09:60:72:82:1F:CB:90:71:F6:D8:5B:B0:5F:15:7E:23:50:4B:90`

| Platform | Version / Build | Status | Tag | Artifact | Bytes | SHA-256 | Notes |
|---|---|---|---|---|---:|---|---|
| **Web App / PWA** | 1.1.0 | **LIVE PWA** | — | `https://starx-flow.runs-on.dev/dashboard` | — | — | Live FCM Web Push (`enabled: true`) |
| **ChromeOS** | 1.1.0 | **LIVE PWA** | — | `https://starx-flow.runs-on.dev/dashboard` | — | — | PWA recommended; universal Android APK optional |
| **Windows x64 (.exe)** | 1.1.2 / 2 | **VERIFIED DIRECT** | `v1.1.3-phase8` | `StarXFlow-Windows-1.1.2-x64.exe` | 130,331,136 | `a027e80a78f44f694d44498c2bbe31e0551cd25dd2c16517cc76c0e3856a2d27` | QR Image Scan + Action Center alerts; EV Authenticode pending |
| **Windows x64 (.msi)** | 1.1.2 / 2 | **VERIFIED DIRECT** | `v1.1.3-phase8` | `StarXFlow-Windows-1.1.2-x64.msi` | 129,647,828 | `48c2fab8009e1c71121b66c3337f414da5a3cff5d147b638763a7269fb5ef403` | Enterprise MSI; EV Authenticode pending |
| **Windows x64 (Portable)** | 1.1.2 / 2 | **VERIFIED DIRECT** | `v1.1.3-phase8` | `StarXFlow-Windows-1.1.2-x64-portable.zip` | 128,468,581 | `e8a45f8ae30951dcf795e971dd4f23da4f48fd141748471814fcff25f9a5186c` | No-install portable archive |
| **Android (Universal)** | 1.1.2 / 12 | **VERIFIED DIRECT** | `v1.1.3-phase8` | `StarXFlow-Android-universal-1.1.2-signed.apk` | 17,215,719 | `9e3fc9ab31bfa815a20f2b6d41b6dddef832ee90f83fddd64e4d21591447e88b` | All 4 ABIs (`arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`); Play Services QR scan + fixed Continue button |
| **Android (v1.1.1 fallback)** | 1.1.1 / 11 | **VERIFIED DIRECT** | `v1.1.1-phase8` | `StarXFlow-Android-arm64-v8a-1.1.1-phase8-signed.apk` | 11,310,297 | `63c37a4c7e1c7a77b400fa0ffbb1dd2bb06c3dc2b005ba1dd304893b819ec826` | Split `arm64-v8a` fallback preserved |
| **Android TV** | 1.1.0 / 2 | **BETA DIRECT** | `v1.1.2-phase8` | `StarXFlow-AndroidTV-1.1.0-fcm-qr-signed.apk` | 6,270,234 | `bd5de063aec69d35219d9bcd3292ee3512f88ff4f160f6f55c6b04c9d3b3baff` | FCM + Crashlytics + Perf + QR sign-in |
| **Wear OS** | 1.1.0 / 2 | **BETA DIRECT** | `v1.1.2-phase8` | `StarXFlow-WearOS-1.1.0-fcm-signed.apk` | 6,270,234 | `da8dc6972e3f3c29a21af60a8556ba36edace9486436564baf130504ef7cc9f8` | FCM + Crashlytics + Perf |
| **Linux (.deb)** | 1.1.2 | **BLOCKED** | — | — | — | — | Requires Linux host/runner for `jpackage` `.deb` |
| **macOS (.dmg)** | 1.1.2 | **SOURCE READY** | — | — | — | — | Requires macOS/Xcode, Apple Developer signing, notarization |
| **iOS / iPadOS** | 1.1.2 | **SOURCE READY** | — | — | — | — | Requires macOS/Xcode, Apple Developer cert & APNs |
| **watchOS / tvOS** | 1.0.0 | **SOURCE READY** | — | — | — | — | Requires macOS/Xcode, Apple Developer cert & APNs |

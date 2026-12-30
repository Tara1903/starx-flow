# Phase 8 — Release Matrix (`v1.1.0-phase8`)

Release Tag: `https://github.com/Tara1903/starx-flow/releases/tag/v1.1.0-phase8`
Checksums File: `SHA256SUMS.txt` (`4a4f85738085eec0ed35046b9cebce6d578971b1ce60a41a3a156553e5aa064a`)
Android Signing Cert SHA-256: `E9:BA:16:60:16:E2:FF:F0:70:D3:5D:68:2C:09:60:72:82:1F:CB:90:71:F6:D8:5B:B0:5F:15:7E:23:50:4B:90`

| Platform | Version / Build | Status | Artifact | Bytes | SHA-256 | Notes |
|---|---|---|---|---:|---|---|
| **Web App / PWA** | 1.1.0 | **LIVE PWA** | `https://starx-flow.runs-on.dev/dashboard` | — | — | Live FCM Web Push (`enabled: true`) |
| **ChromeOS** | 1.1.0 | **LIVE PWA** | `https://starx-flow.runs-on.dev/dashboard` | — | — | PWA recommended; Android APK optional |
| **Windows x64 (.exe)** | 1.1.0 / 1 | **VERIFIED DIRECT** | `StarXFlow-Windows-1.1.0-phase8-x64.exe` | 129,060,352 | `5aa6e6f8c6b81898ce12bd3d58005b081fcb7840d95f5254fcfa7be576ef6940` | Action Center alerts; EV Authenticode pending |
| **Windows x64 (.msi)** | 1.1.0 / 1 | **VERIFIED DIRECT** | `StarXFlow-Windows-1.1.0-phase8-x64.msi` | 128,377,370 | `27398003bd36e6a948bcea7edec1712ba855bce54cce62f72f3f280e4e3a6869` | Enterprise MSI; EV Authenticode pending |
| **Windows x64 (Portable)** | 1.1.0 / 1 | **VERIFIED DIRECT** | `StarXFlow-Windows-1.1.0-phase8-x64-portable.zip` | 127,204,256 | `cd09f94119f42f91a383e96260dff31a63c5b2f59d8a826ad6d1846271fc82c3` | No-install portable archive |
| **Android arm64-v8a** | 1.1.0 / 10 | **VERIFIED DIRECT** | `StarXFlow-Android-arm64-v8a-1.1.0-phase8-signed.apk` | 11,277,529 | `98a90963c206441fb3ed7e19d68a5c4cc089579c1bba6db6641b515b4a7d5082` | FCM + Crashlytics + Perf; APK v3 internal key |
| **Android armeabi-v7a** | 1.1.0 / 10 | **VERIFIED DIRECT** | `StarXFlow-Android-armeabi-v7a-1.1.0-phase8-signed.apk` | 10,859,743 | `039676aee876ee61d06a1557ec1cca7b2b90a501920757332051d7179d8d69d7` | FCM + Crashlytics + Perf; APK v3 internal key |
| **Android x86_64** | 1.1.0 / 10 | **VERIFIED DIRECT** | `StarXFlow-Android-x86_64-1.1.0-phase8-signed.apk` | 11,375,824 | `b077fb509c2c18b085743b3cd45c2bf642929c9a8f236e3ff4b107ec962ddd3c` | FCM + Crashlytics + Perf; APK v3 internal key |
| **Android TV** | 1.0.0 / 1 | **BETA DIRECT** | `StarXFlow-AndroidTV-1.1.0-phase8-beta-signed.apk` | 4,368,829 | `89108db212324dc152c080e25ad0debc7de729efdeae0cd0bb3b18b1c05554c8` | Registered in Firebase; FCM receiver pending |
| **Wear OS** | 1.0.0 / 1 | **BETA DIRECT** | `StarXFlow-WearOS-1.1.0-phase8-beta-signed.apk` | 4,417,981 | `5337c21d7a264f6c56a2cb260f49d0059d1346aba23c384cee2a1dfccc379e26` | Registered in Firebase; FCM receiver pending |
| **Linux (.deb)** | 1.1.0 | **BLOCKED** | — | — | — | Requires Linux host/runner for `jpackage` `.deb` |
| **macOS (.dmg)** | 1.1.0 | **SOURCE READY** | — | — | — | Requires macOS/Xcode, Apple Developer signing, notarization |
| **iOS / iPadOS** | 1.1.0 | **SOURCE READY** | — | — | — | Requires macOS/Xcode, Apple Developer cert & APNs |
| **watchOS / tvOS** | 1.0.0 | **SOURCE READY** | — | — | — | Requires macOS/Xcode, Apple Developer cert & APNs |

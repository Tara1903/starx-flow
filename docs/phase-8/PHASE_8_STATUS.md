# Phase 8 — Status

- **Release Tag:** `v1.1.0-phase8` (published publicly on GitHub Releases)
- **Active Branch:** `release/phase-7-final-integration` → `origin/main`
- **Web App / PWA:** LIVE (FCM Web Push `enabled: true`)
- **Windows x64 (`.exe`, `.msi`, portable `.zip`):** VERIFIED DIRECT (uploaded + SHA-256 verified; Authenticode pending)
- **Android (`arm64-v8a`, `armeabi-v7a`, `x86_64`):** VERIFIED DIRECT (FCM + Crashlytics + Perf bundled, APK v3 internal release key)
- **Android TV / Wear OS:** BETA DIRECT (uploaded; Firebase registered; FCM client receiver pending)
- **Linux (`.deb`):** BLOCKED (requires Linux build host/runner)
- **macOS / iOS / iPadOS / watchOS / tvOS:** SOURCE READY (requires macOS/Xcode, Apple Developer Program, APNs certs)
- **Unified `/download` + 3D Stage + Install Popup:** Implemented; awaiting final CI deploy & live verification in current run.

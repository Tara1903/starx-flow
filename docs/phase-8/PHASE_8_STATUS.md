# Phase 8 — Status

- **Latest Release Tags (`Tara1903/starx-flow-releases`):**
  - `v1.1.3-phase8` — Windows Desktop `1.1.2` (build `2`, `.exe`/`.msi`/portable `.zip`) + Universal Android `1.1.2` (build `12`, `arm64-v8a`/`armeabi-v7a`/`x86`/`x86_64`) with QR pairing scan & fixed Continue button
  - `v1.1.2-phase8` — Android TV `1.1.0` (build `2`, FCM + QR sign-in) & Wear OS `1.1.0` (build `2`, FCM)
  - `v1.1.1-phase8` & `v1.1.0-phase8` — preserved for backward link compatibility
- **Active Branch:** `release/phase-7-final-integration` → `origin/main`
- **Web App / PWA:** LIVE (FCM Web Push `enabled: true`, SEO/AEO/GEO `59/59` sitemap URLs + icons live)
- **Windows x64 (`.exe`, `.msi`, portable `.zip`):** VERIFIED DIRECT (`1.1.2`, SHA-256 verified, HTTP `200`; EV Authenticode pending)
- **Android (`arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`):** VERIFIED DIRECT (`1.1.2` universal APK, FCM + Crashlytics + Perf + Play Services QR Scanner, APK v3 internal release key)
- **Android TV / Wear OS:** BETA DIRECT (`1.1.0` build `2`, FCM + TV QR sign-in bundled; backend token registration pending pairing-API extension)
- **Linux (`.deb`):** BLOCKED (requires Linux build host/runner)
- **macOS / iOS / iPadOS / watchOS / tvOS:** SOURCE READY (requires macOS/Xcode, Apple Developer Program, APNs certs)
- **Unified `/download` + 3D Stage + Install Popup:** LIVE on `https://starx-flow.runs-on.dev/download` (backed by `/api/releases/catalog`).

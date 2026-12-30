# Phase 8 — Roadmap

1. **Completed:** Audit existing `/app`, release backend, Firebase apps, `three` stack, and signed/packaged builds.
2. **Completed:** Sign `armeabi-v7a` and `x86_64` ABI APKs from the FCM-bundled build; verify signer SHA-256 matches `ANDROID_APP_LINK_SHA256_FINGERPRINTS`.
3. **Completed:** Publish immutable public GitHub Release `v1.1.0-phase8` with all 8 direct binaries + `SHA256SUMS.txt`.
4. **Completed:** Add unified manifest (`src/lib/releases/platformCatalog.ts`), `/api/releases/catalog`, and automated catalog test.
5. **Completed:** Build volumetric 3D `/download` centre (`SpatialDownloadStage3D` + `DownloadCentreClient`), update `/app`, `Navbar`, `NimbusSpectrumFooter`, and `sitemap.ts`.
6. **Completed:** Upgrade `MobileAppDiscovery` into intelligent platform-aware install popup with 7-day dismissal persistence and route/PWA suppression.
7. **In Progress:** Run full lint, secrets, SEO, integrity, security, catalog, and build verification; push to `main` and watch `Vercel Production Release`; verify live endpoints and asset HTTP availability.
8. **Future / Blocked:** Linux `.deb` on a Linux CI runner; Windows EV Authenticode signing; Google Play Store release; Apple macOS/iOS/iPadOS/watchOS/tvOS builds & APNs; `tvApp`/`wearApp` client FCM receiver wiring.

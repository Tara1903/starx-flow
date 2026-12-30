# Phase 8 — Decisions

- **D-801 (Binary Host — Public GitHub Releases):** Chosen over Supabase Free Storage (50 MB per-object limit blocks 129 MB Windows installers) and paid CDNs (₹0 constraint). `Tara1903/starx-flow` is public, providing global HTTPS downloads up to 2 GB/asset.
- **D-802 (Reuse Existing `three@^0.187.0`):** Reused `createStarxPrismGeometry()`, `createStarxPrismMaterial()`, `installProgressiveStudioIBL()`, and `detectOpticalBudget()` with zero new npm dependencies.
- **D-803 (Keep Android In-App Updater Separate):** Preserved `src/lib/androidRelease.ts`, `/api/downloads/android`, and `/api/mobile/v1/releases/latest` untouched; `/api/releases/catalog` exposes the unified multi-platform manifest separately.
- **D-804 (Honest Signing & Blocker Labelling):** Disclosed Android internal release key fingerprint, Windows pending Authenticode EV signing, Linux host blocker, and Apple runner/APNs blocker directly in the UI and docs.
- **D-805 (Popup Restraint):** Evolved `MobileAppDiscovery` into a platform-aware installer prompt with 22s post-scroll delay, session cap, 7-day snooze, standalone-PWA check, and automatic suppression on `/download`, `/app`, internal, auth, and standalone routes.

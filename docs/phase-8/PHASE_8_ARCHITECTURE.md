# Phase 8 — Architecture

## Distribution Flow
1. **Binary Hosting:** Public GitHub Release [`v1.1.0-phase8`](https://github.com/Tara1903/starx-flow/releases/tag/v1.1.0-phase8) on `Tara1903/starx-flow` serves immutable HTTPS downloads up to 2 GB/file at ₹0 cost.
2. **Release Manifest:** `src/lib/releases/platformCatalog.ts` defines every platform entry, artifact byte size, SHA-256 hash, signing summary, install steps, and blocker note.
3. **Public Catalog API:** `GET /api/releases/catalog` returns the unified multi-platform manifest alongside `nativeUpdater` (sourced read-only from existing `resolvePublicAndroidReleaseManifest`).
4. **Native Updater Separation:** `src/lib/androidRelease.ts`, `src/lib/androidReleaseStore.ts`, `/api/downloads/android`, and `/api/mobile/v1/releases/latest` remain unchanged and isolated for the Android in-app update system.
5. **Web UI:**
   - `/download` renders `DownloadCentreClient` + `SpatialDownloadStage3D` (`three` `^0.187.0` with `RoomEnvironment` + progressive studio IBL, StarX compass prism, procedural desktop/tablet/phone/TV/watch geometry).
   - `/app` keeps its dedicated Android page and links prominently to `/download`.
   - `MobileAppDiscovery` in `ClientShell.tsx` detects the visitor OS/device, reads `/api/releases/catalog`, suppresses on non-marketing/standalone routes, and enforces a 22s delay + 7-day dismissal snooze.

## Key Reuse
- Reused `createStarxPrismGeometry()`, `createStarxPrismMaterial()`, and `installProgressiveStudioIBL()` from `src/lib/redesign/starxPrismGeometry.ts`.
- Reused `detectOpticalBudget()` from `src/lib/redesign/qualityTier.ts`.
- Reused `OpticalScene` and `OpticalSurface` in `MobileAppDiscovery.tsx`.
- Zero new npm packages installed for Phase 8.

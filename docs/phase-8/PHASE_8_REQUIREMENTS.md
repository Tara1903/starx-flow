# Phase 8 — Requirements

## Objective
Transform StarX Flow's multi-platform ecosystem into a verified, transparently distributed software suite with a unified public download centre, volumetric 3D device showcase, intelligent platform-aware installation popup, and immutable release metadata.

## Workstreams
- **A — Release Engineering:** Audit and publish verified builds across supported platforms without fabricating unavailable store links or binaries.
- **B — Unified Download Centre (`/download`):** Reuse `/app` rather than duplicating the Android in-app update backend; expose version, build, OS/arch, byte size, SHA-256 checksum, copy control, signing transparency, install steps, and release notes.
- **C — 3D Experience (`SpatialDownloadStage3D`):** Original obsidian-emerald volumetric liquid glass stage built on existing `three@^0.187.0` with interactive device orbit, pointer specular sweep, scroll parallax, reduced-motion handling, and WebGL fallback.
- **D — Intelligent Installation Popup (`MobileAppDiscovery`):** Separate from native in-app updater; OS/device detection, suppression on app/auth/download/standalone-PWA routes, configurable delay (22s post-scroll), session cap + 7-day dismissal persistence, accessible `<dialog>` UI.
- **E — Distribution Infrastructure:** Public immutable GitHub Release `v1.1.0-phase8` + unified `src/lib/releases/platformCatalog.ts` + `/api/releases/catalog` endpoint.
- **F — Quality Assurance:** Automated catalog, security, lint, SEO, integrity, schema, and production build gates plus live HTTP download and header checks.

## Constraints
- Additional expenditure: ₹0 (public GitHub Releases instead of paid CDN/Authenticode/Apple Developer).
- Zero secrets, keystores, or `google-services.json` committed or bundled in public assets.
- Honest distinction between VERIFIED, BETA, LIVE PWA, BLOCKED, and SOURCE READY.

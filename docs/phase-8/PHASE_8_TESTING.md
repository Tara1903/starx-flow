# Phase 8 — Testing & Verification

## Automated Checks
- `node --import tsx tests/test-phase8-release-catalog.ts` — validates catalog structure, HTTPS release host allowlist, SHA-256 format, byte sizes, blocked-platform empty artifacts, and OS detection matrix.
- `node --import tsx tests/test-android-download.ts` — preserves existing Android in-app updater contract.
- `npm run scan:secrets` — verifies zero leaked credentials.
- `npm run lint` — TypeScript `tsc --noEmit` + design consistency audit.
- `npm run test:seo` — verifies sitemap (including `/download`), canonical URLs, and schema markup.
- `npm run test:integrity` — verifies real-data integrity rules.
- `npm run test:security` — verifies RBAC & UI security checks.
- `npm run build` — production Next.js webpack build.
- Full 44-step `Vercel Production Release` GitHub Actions workflow on push to `main`.

## Manual / Pending Runtime Acceptance
- Verify live `GET /download`, `GET /api/releases/catalog`, and HTTP HEAD/redirect responses for GitHub Release `v1.1.0-phase8` assets.
- Owner hardware test recommended for clean upgrade of the rebuilt Windows `.exe`/`.msi` (Action Center toast delivery) and Android `arm64-v8a` APK (FCM push delivery).
- Real 3D WebGL visual check in browser with GPU acceleration and `prefers-reduced-motion` fallback.

# StarX Liquid V5 — Functional & Security Regression Report

**Updated:** 2026-12-27 | **Build:** 202 Gradle tasks `BUILD SUCCESSFUL` (`:design-system:desktopTest`, `:desktopApp:createDistributable`, `:composeApp:assembleDebug`, `:wearApp:assembleDebug`, `:tvApp:assembleDebug`).
- `POLAR_HITS=0` (Creem remains sole merchant of record).
- `APP_UI_HEX_HITS=0` (all feature colors resolve via semantic tokens).
- `SKSL_COMPILE_ERROR`: **0** (live V5 analytical-SDF shader active in Design Lab + Dock; blur-only control badge verified accurate!).
- Pending V5.7/V5.8: `npm run scan:secrets`, `PROD_GATE` check, full `:shared:desktopTest` regression, independent `security-auditor` & `gsd-ui-auditor` sign-off.

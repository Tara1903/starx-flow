# Dashboard Modernization Handover

**Status:** Ready to begin in `C:\Web Apps\starx-flow` once this external redesign release completes. Do NOT implement dashboard modernization changes under this integration PR.

## 1. Repository & Branch Anchor
- **Primary development workspace:** `C:\Web Apps\starx-flow`
- **Production branch:** `main`
- **Pre-integration recovery tag/branch:** `backup/pre-integration-main` (`1429071`)
- **Retired routine workspace (keep untouched on disk until explicitly deleted):** `C:\Web Apps\starx-flow-redesign`

## 2. CSS, Shell & Brand Boundaries Established
- **Public Marketing Styles (isolated from dashboard):**
  - `src/styles/public-obsidian.css`
  - `src/styles/public-redesign.css` (`.sx-public-shell` / `.sx-footer`)
  - `src/styles/commercial-motion.css` (`html:has(.cm-home)`)
  - `src/styles/public-brand.css` (`.sx-public-shell`, `.sx-nav-scene`, `.bp-page`, `.bp-home`, `.bp-footer`, `#consent-banner`)
  - `src/styles/final-blueprint.css` (`html:has(.bp-home)`)
  - `src/styles/flagship-polish.css` (adaptive `--sx-*` / `--bp-*` tokens & public layout classes)
- **`ClientShell` Boundary (`src/components/ClientShell.tsx`):**
  - Internal routes (`/dashboard*`, `/setup*`, `/admin*`) render with `isPublicMarketing = false`, disabling `DemoBusinessProvider`, `attachAdaptiveRootSync`, public enhanced `Navbar`, and `NimbusSpectrumFooter`.
  - Auth routes (`/login`, `/signup`, `/admin/login`, `/auth/*`) also keep `isPublicMarketing = false`.
- **Token Alignment for Upcoming Dashboard Modernization:**
  - Use Chromium-safe optical surface tokens (`--sf-void`, `--sf-forest`, `--sf-surface-base`, `--sf-emerald`, `--sf-mint`, `--sf-white`, `--sf-muted`) via a dedicated dashboard-scoped stylesheet rather than importing `.bp-*` or `.sx-public-shell` classes into internal workspace screens (`src/screens/`, `src/components/dashboard/`).
  - Keep Three.js/WebGL canvases off transactional workspace views (`/dashboard/*`, `/setup/*`, `/admin/*`) to preserve battery, memory, and zero layout interference on forms and data tables.
- **Protected Contracts to Preserve:**
  - Workspace-bound authorization & RLS (`leads`, `appointments`, `jobs`, `usage_events`, `connected_accounts`), PQC Phase 1–3 (`hybridAuth`, `cron-process-jobs`), Creem commercial entitlements, Resend email intake, Passkey + 8-char OTP auth, and Android/KMP API v1 endpoints.
  - Preserve `docs/audit/` as the immutable `58cc08a` baseline (`AGENTS.md`).

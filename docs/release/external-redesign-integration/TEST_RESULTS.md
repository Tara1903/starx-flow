# Integrated Verification Results

## Phase 1 — Source Redesign Pre-Integration Baseline (`C:\Web Apps\starx-flow-redesign`, `http://localhost:3100/`)
- `npm run lint`: PASS (`Audited 456 UI source files ... 0 violations`)
- `npx tsx tests/test-flagship-experience.ts`: PASS (`19 categories / 153 types`, `planRecommender`, `adaptiveExperience`)
- `npm run scan:secrets`: PASS (`1394 files`, 0 secrets)
- `node scripts/verify-fibre-performance.mjs --fast --contexts=2 --port=3100`:
  - Context 1 Pass 1 (Cold): `main.fps = 56.96`, `fibre.fps = 55.65`, `maxMs = 61.9`, `over100Ms = 0`, `tiers = ["high"]`
  - Context 1 Pass 2–3 (Repeat): `main.fps = 59.14 / 58.71`, `fibre.fps = 57.84 / 57.41`, `over100Ms = 0`
  - Context 2 Pass 1–3: `main.fps = 56.55 / 59.57 / 57.85`, `fibre.fps = 55.25 / 58.26 / 56.98`, `over100Ms = 0`
- `node scripts/verify-fibre-performance.mjs --fast --trace --display-only --contexts=2 --port=3100`:
  - Context 1 Pass 1 (Cold compositor-only): `displayed.fps = 56.55`, `medianMs = 16.65`, `p95Ms = 30.10`, `maxMs = 115.65`, `over100Ms = 1`, `tiers = ["high"]`
  - Context 1 Pass 2–3 (Repeat): `displayed.fps = 60.00 / 59.57`, `maxMs = 47.21 / 61.10`, `over100Ms = 0`
  - Context 2 Pass 1–3: `displayed.fps = 56.98 / 58.28 / 58.71`, `maxMs = 79.03 / 60.21 / 76.51`, `over100Ms = 0`

## Phase 7 — Integrated Destination Repository Verification (`C:\Web Apps\starx-flow`, `release/external-redesign-integration`)

### Static, Build, Security & Compliance Suites
- `npm run scan:secrets`: PASS (`1394` tracked files checked, 0 unredacted secrets)
- `npm run lint` (`tsc --noEmit && tsx scripts/audit-design-consistency.ts`): PASS (`456` UI files, 0 violations)
- `npm run build` (`next build --webpack` 16.4.6): PASS (build ID `GlYLz44NoOnB2VpJcYCjS`)
- `npm run test:seo:build`: PASS (`28 passed, 0 failed`; 55 sitemap URLs; `788` source & `392` built `.next/` artifacts clean)
- `npm run test:integrity`: PASS (`10 passed, 0 failed`)
- `npm run test:security`: PASS (`40 passed, 0 failed`)
- `npx tsx tests/test-flagship-experience.ts`: PASS
- `npx tsx tests/test-motion-v2.ts`: PASS
- `node --import tsx tests/commercial-architecture.test.mjs`: PASS (`12/12`)
- `node --import tsx tests/test-billing-entitlements.ts`: PASS (`27/27`)
- `node --import tsx tests/test-post-quantum-hybrid-auth.ts`: PASS (`20/20`)
- `node --import tsx tests/test-creem-compliance.ts`: PASS (`25/25`, after updating assertion to inspect both legacy `StarXFlowLanding.tsx` and active `HomeBlueprint`/`HeroParticleBrain`/`NimbusSpectrumFooter` components while preserving every prohibition)
- Other CI suite checks passing (13/13): `test-release-auth-containment`, `real-postgres-verification` (`63/63`), `test-atomic-appointment-reservation`, `test-booking-deposit-containment`, `test-public-booking-schedule`, `test-resend-staff-intake`, `test-job-batch-recovery`, `test-job-lease-recovery`, `test-creem-billing`, `test-creem-webhooks-and-lifecycle`, `test-scoped-usage-totals`, `test-durable-usage-events`, `test-team-invitation-seats`, `test-migration-replay` (74 migrations), `test-workspace-analytics`.
- **Pre-existing baseline failures unrelated to external redesign (also failing on `1429071` before integration):**
  - `tests/test-android-download.ts`: fails (`requests === 4 !== 0`) in CI/local because `androidReleaseStore` queries Supabase when `SUPABASE_URL` is configured on test env (`gh run 48550432648`).
  - `tests/test-orchestrator-usage.ts`: fails (`actual: 'I’ll ask a staff member to help.'` vs `expected: 'A team member will follow up shortly.'`). Untouched in this release.

### Live Destination Browser & Isolation Verification (`http://127.0.0.1:3105`)
- **Public Route Smoke & Overflow (`1440×900`, `1440×750`, `390×844`):** All 17 tested public routes (`/`, `/about`, `/pricing`, `/integrations`, `/industries`, `/industries/gyms-fitness`, `/security`, `/contact`, `/demo`, `/product`, `/features`, `/how-it-works`, `/privacy`, `/terms`, `/resources`, `/ai-automation`, `/whatsapp-ai-chatbot`) returned HTTP `200`, `overflowX: 0`, `h1Lines: 2` on `/`, `0` uncaught errors.
- **Flagship Interactive & Fallback Verification (`scripts/verify-flagship-experience.mjs --focused --no-captures`):** PASS (`desktop` `1440×900`, `mobile` `390×844`, `reduced motion` `360×800` & `768×1024`, all interactive drawers, inspector tabs, configurator controls, and dock open/dismiss; `0` errors).
- **Protected & Auth Isolation (`/login`, `/signup`, `/dashboard`, `/setup`, `/admin`, `/api/health`):** `/login` (`200`), `/signup` (`200`), `/dashboard` (-> `/login`), `/setup` (-> `/signup`), `/admin` (-> `/admin/login`), `/api/health` (`200`); `0` `.bp-*` wrappers, `0` adaptive root custom properties (`--bp-stage-gutter: ""`), `0` errors.
- **Destination Fibre FPS (`verify-fibre-performance.mjs --fast --contexts=2`):**
  - Context 1 Cold: `main.fps = 56.96`, `fibre.fps = 55.65`, `maxMs = 78.2`, `over100Ms = 0`, `tiers = ["high"]`
  - Context 1 Repeat: `main.fps = 54.82 / 58.70`, `fibre.fps = 53.96 / 57.39`, `over100Ms = 0`
  - Context 2 Cold: `main.fps = 55.26`, `fibre.fps = 54.39`, `maxMs = 75.8`, `over100Ms = 0`, `tiers = ["high"]`
  - Context 2 Repeat: `main.fps = 58.71 / 57.42`, `fibre.fps = 57.41 / 56.55`, `over100Ms = 0`

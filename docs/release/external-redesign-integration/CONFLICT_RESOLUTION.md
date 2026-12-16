# Conflict Resolution Log

## Overlap 1 — `docs/development/execution-state.json`
- **Destination (`C:\Web Apps\starx-flow`) modification:** Added `commercialCheckoutCheckpoint` (`2026-12-06`, commit `aa3812b`).
- **Source (`C:\Web Apps\starx-flow-redesign`) modification:** Added `flagshipCinematicViewportCheckpoint`, `flagshipPerformanceGateCheckpoint`, `flagshipStabilizationCheckpoint`, `flagshipCreativeFinishingCheckpoint`, `flagshipExperienceCheckpoint`, `energyFibresCheckpoint`, `commercialMotionCheckpoint`, `motionResearchCheckpoint`.
- **Resolution:** Merge JSON keys deterministically so BOTH `commercialCheckoutCheckpoint` AND the redesign checkpoints are preserved alongside a new `externalRedesignIntegrationCheckpoint`, without overwriting either workstream.

## Overlap 2 — Destination-Only Local Improvements (`C:\Web Apps\starx-flow`)
- **Files:** `.gitignore`, `AGENTS.md`, `tests/commercial-architecture.test.mjs`, `tests/test-billing-entitlements.ts`, `tests/test-creem-webhooks-and-lifecycle.ts` (plus untracked `docs/audit/`, `docs/development/COMMERCIAL-CHECKOUT-VERIFICATION.md`, `docs/final-completion-audit/`, `docs/investor-due-diligence/`).
- **Resolution:** Zero overlap with redesign files; preserved intact on `release/external-redesign-integration`. Commercial/Creem test updates, `.gitignore`, and `AGENTS.md` rules block will be staged carefully (or preserved) without losing any work.

## Overlap 3 — CSS Isolation (`[data-surface="light"]` in `src/styles/public-brand.css`)
- **Finding:** Line 93 of `public-brand.css` included an unscoped `[data-surface="light"]` selector next to `.bp-page [data-surface="light"]`. While internal dashboard routes do not currently set `data-surface="light"`, leaving an unscoped attribute selector in root layout styles creates future surface collision risk.
- **Resolution:** Tighten selector to `.bp-page[data-surface="light"], .bp-page [data-surface="light"], .bp-footer[data-surface="light"], .sx-public-shell [data-surface="light"]`.

## Overlap 4 — `public/llms.txt`, `public/llms-full.txt`, `src/app/sitemap.ts`, `src/lib/seoConfig.ts`
- **Resolution:** Adopt the redesign's updated provider-accurate descriptions (honestly distinguishing live Web Chat & Email from Meta WhatsApp/Instagram awaiting App Review) and `/contact` + `/industries` sitemap entries, then verify via `npm run test:seo:build`.

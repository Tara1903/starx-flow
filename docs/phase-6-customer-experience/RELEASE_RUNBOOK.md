# Release Runbook — Phase 6 (Template; Gated at M27)

> **DO NOT EXECUTE** until M26 Independent Audit passes AND owner explicitly approves M27.

## 1. Pre-Release Preflight
1. Verify Phase 5.1 24h quiet observation (`T_obs0 = 2026-12-23T12:15:32Z`) has been reviewed and approved.
2. Verify clean `feat/phase-6-customer-experience` branch ancestry against live `origin/main` (`0058e54` or successor).
3. Run all mandatory local gates:
   - `npm run scan:secrets` (**PASS 0/2,415**)
   - `npm run lint` (**PASS 0/608 UI files**)
   - `npm run test:schema` (**PASS 4/4**)
   - `npm run test:security` (**PASS 40/40**)
   - `npm run test:integrity` (**PASS 10/10**)
   - `npm run test:seo` / `npm run test:seo:build` (**PASS 28/28 + 546 `.next/` artifacts**)
   - `npm run build` (**PASS 324/324**)
   - Phase 6 & M26.1 suites (`test-phase6-customer-experience.ts` 11/11, `error-propagation.test.ts` PASS, `test-voice-simulation-isolation.mjs` PASS, `tests/phase6-m261/run.mjs` 14/14 API/E2E + 52 Playwright captures)
4. Verify **0 unapproved database migrations** (Phase 6 M03–M26.1 ships **`0` database migrations**; ledger stays `80`).
5. Confirm `vercel.json` retains `"regions": ["hnd1"]` and `"git": { "deploymentEnabled": { "main": false } }`.
6. Confirm `NEXT_PUBLIC_ENABLE_VOICE_SIMULATION` remains unset/`false` in Production (D-603).

## 2. Deployment & Verification (M28)
- Merge verified branch into `main` (no force-push) and push.
- Protected GitHub Actions `vercel-deploy.yml` runs all CI checks, deploys staged candidate, verifies candidate health/auth, auto-promotes to `https://starx-flow.runs-on.dev`, and runs canonical smoke checks.
- Verify live `dpl_...` identity, Tokyo `hnd1` header (`bom1::hnd1`), `SCHEDULER_RETENTION_ENABLED=false`, `0` idle scheduler receipts, and bounded authenticated customer smoke workflows (using authorized synthetic accounts only).

## 3. Rollback Plan
- **Instant App Rollback:** Re-promote **`dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY`** (`0058e54`, Phase 5.1 Tokyo `hnd1` baseline).
- **Schema Rollback:** Not required when Phase 6 ships `0` database migrations.
- **Emergency Kill Switches:** `executive.autonomy_paused`, `connect.global_enabled`, `connect.mcp_enabled`, `connect.dev_api_enabled` remain live and independent.

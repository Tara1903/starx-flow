# Release Runbook — Phase 6 (Template; Gated at M27)

> **DO NOT EXECUTE** until M26 Independent Audit passes AND owner explicitly approves M27.

## 1. Pre-Release Preflight
1. Verify Phase 5.1 24h quiet observation (`T_obs0 = 2026-12-23T12:15:32Z`) has been reviewed and approved.
2. Verify clean `feat/phase-6-customer-experience` branch ancestry against live `origin/main` (`0058e54` or successor).
3. Run all mandatory local gates:
   - `npm run scan:secrets`
   - `npm run lint`
   - `npm run test:schema`
   - `npm run test:security`
   - `npm run test:integrity`
   - `npm run test:seo`
   - `npm run build`
   - `npm run test:seo:build`
   - All Phase 6 suites (`test-phase6-*.ts` + Playwright authenticated desktop/mobile matrix)
4. Verify **0 unapproved database migrations** (if any additive index/migration is proposed, freeze exact SHA-256 allowlist for explicit M27 authorization; never run blanket `supabase db push`).
5. Confirm `vercel.json` retains `"regions": ["hnd1"]` and `"git": { "deploymentEnabled": { "main": false } }`.

## 2. Deployment & Verification (M28)
- Merge verified branch into `main` (no force-push) and push.
- Protected GitHub Actions `vercel-deploy.yml` runs all CI checks, deploys staged candidate, verifies candidate health/auth, auto-promotes to `https://starx-flow.runs-on.dev`, and runs canonical smoke checks.
- Verify live `dpl_...` identity, Tokyo `hnd1` header (`bom1::hnd1`), `SCHEDULER_RETENTION_ENABLED=false`, `0` idle scheduler receipts, and bounded authenticated customer smoke workflows (using authorized synthetic accounts only).

## 3. Rollback Plan
- **Instant App Rollback:** Re-promote **`dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY`** (`0058e54`, Phase 5.1 Tokyo `hnd1` baseline).
- **Schema Rollback:** Not required when Phase 6 ships `0` database migrations.
- **Emergency Kill Switches:** `executive.autonomy_paused`, `connect.global_enabled`, `connect.mcp_enabled`, `connect.dev_api_enabled` remain live and independent.

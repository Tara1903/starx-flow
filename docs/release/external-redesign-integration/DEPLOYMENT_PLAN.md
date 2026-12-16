# Deployment Plan

- **Canonical Production Domain:** `https://starx-flow.runs-on.dev/`
- **GitHub Repository:** `Tara1903/starx-flow` (production branch `main`, GitHub Actions `.github/workflows/check.yml` triggered on `push` to `main`)
- **Vercel Project:** `starx-flow` (`prj_NmWOgLefyhigRXGQfGR2wO3fJwS1`, team `team_fHvXnsz2z7mxWNY8RqCIGf1u`)

## Deployment Steps
1. Verify all integrated checks pass locally on `C:\Web Apps\starx-flow` (`release/external-redesign-integration`), including `npm run lint`, `npm run test:seo:build`, `npm run test:integrity`, `npm run test:security`, `tests/test-flagship-experience.ts`, `tests/test-motion-v2.ts`, CI suite tests, and `npm run build`.
2. Deploy preview build from `release/external-redesign-integration` (`vercel deploy`) or push branch and verify preview deployment before promoting.
3. Merge/fast-forward `release/external-redesign-integration` into `main` cleanly (`git push origin main`), triggering `.github/workflows/check.yml` and canonical Vercel production deployment (or `vercel deploy --prod` if Vercel Git integration requires CLI promotion — verify status cleanly).
4. Execute post-deploy smoke checks across `https://starx-flow.runs-on.dev/` and inspect HTTP status, SSR markers, security headers, API health, and auth/dashboard isolation without mutating production customer data.

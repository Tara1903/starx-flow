# External Redesign Integration Plan

## 1. Objective
Integrate the approved StarX Flow external website redesign from worktree `C:\Web Apps\starx-flow-redesign` (branch `feat/external-site-redesign`) into the canonical StarX Flow repository `C:\Web Apps\starx-flow` via integration branch `release/external-redesign-integration`, reconcile shared shell and documentation checkpoints without disturbing protected internal systems or `main` history, verify all static/unit/SEO/security/browser/performance gates, and release safely to `https://starx-flow.runs-on.dev/`.

## 2. Verified Topology
- **Canonical repo / destination:** `C:\Web Apps\starx-flow` (`main`, `origin/main` at `1429071ea7943ee2b0674dceb148aed33fd9d03f`)
- **Source redesign worktree:** `C:\Web Apps\starx-flow-redesign` (`feat/external-site-redesign`, also checked out at `1429071ea7943ee2b0674dceb148aed33fd9d03f` with uncommitted external redesign changes)
- **GitHub origin:** `https://github.com/Tara1903/starx-flow.git` (no branch protection on `main`; CI in `.github/workflows/check.yml` + `cron-process-jobs.yml`)
- **Hosting / Deployment:** Vercel project `starx-flow` (`prj_NmWOgLefyhigRXGQfGR2wO3fJwS1`), account `tarasinghsikh1903-9152`

## 3. Execution Phases
1. **Phase 0–1 (Complete):** Repository discovery, file classification, cold vs repeat source readiness audit (`verify-fibre-performance.mjs` confirmed `55–60 FPS` steady cadence on `http://localhost:3100/`, with 1 cold-pass compositor gap of `115.6 ms` cleanly recorded).
2. **Phase 2 (Active):** Create backup ref `backup/pre-integration-main` (`1429071`), patch backups in scratch, branch `release/external-redesign-integration`, and integration documentation.
3. **Phase 3–6:** Selectively copy approved modified/new public files & lightweight assets into `release/external-redesign-integration`; reconcile `docs/development/execution-state.json`; preserve `C:\Web Apps\starx-flow` local tests/AGENTS/.gitignore and untracked `docs/audit/` immutable baseline; tighten `[data-surface="light"]` scoping in `public-brand.css`; exclude heavy `.mp4`/`.png` evidence (`~910 MB`) and root scratch `.md` logs.
4. **Phase 7:** Run `npm ci` (if needed), `npm run scan:secrets`, `npm run lint`, `npm run test:seo:build`, `npm run test:integrity`, `npm run test:security`, `tests/test-flagship-experience.ts`, `tests/test-motion-v2.ts`, CI/commercial tests, `npm run build`, responsive/route/interactive Playwright checks, and authenticated dashboard/auth isolation verification against `C:\Web Apps\starx-flow`.
5. **Phase 8–10:** Commit cleanly to `release/external-redesign-integration`, verify preview deploy if needed, fast-forward/merge cleanly to `main` & push to `origin/main`, confirm production Vercel deployment on `https://starx-flow.runs-on.dev/`, and run live production smoke tests.
6. **Phase 11–14:** Audit final git diff & release hygiene, write `docs/dashboard-modernization/HANDOVER.md`, finalize `FINAL_RELEASE_REPORT.md`, and keep `C:\Web Apps\starx-flow-redesign` intact as recovery snapshot.

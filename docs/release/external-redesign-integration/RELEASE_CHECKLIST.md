# External Redesign Release Checklist

- [x] Pre-integration backup branch `backup/pre-integration-main` created at `1429071`
- [x] Existing destination diffs (`AGENTS.md`, `.gitignore`, `execution-state.json`, Creem tests) & untracked `docs/audit/` baseline preserved
- [x] Approved public routes, WebGL/flagship components, scoped CSS, lightweight assets, and verification tests copied to `release/external-redesign-integration`
- [x] Heavy local verification binaries (~910 MB `.mp4`/`.png` under `docs/`), `references/`, and temporary root `.md` logs excluded from repository integration
- [x] `docs/development/execution-state.json` merged cleanly preserving `commercialCheckoutCheckpoint`
- [x] `[data-surface="light"]` in `src/styles/public-brand.css` strictly scoped to public marketing wrappers
- [x] Integrated `npm run scan:secrets`, `npm run lint`, `npm run test:seo:build`, `npm run test:integrity`, `npm run test:security`, `tests/test-flagship-experience.ts`, `tests/test-motion-v2.ts`, commercial/PQC/Creem tests, and `npm run build` executed on `C:\Web Apps\starx-flow`
- [x] Browser viewport, interactive motion, destination FPS, and internal `/dashboard` + `/login` CSS/DOM isolation verified on `C:\Web Apps\starx-flow` build
- [x] Dashboard modernization handover (`docs/dashboard-modernization/HANDOVER.md`) created
- [x] Clean commit (`2fbedf8`) & push to `origin/main` + Vercel production deployment (`dpl_HpBB5knPBLN65S252AEMwiJLdUL8`) promoted and verified live on `https://starx-flow.runs-on.dev/`

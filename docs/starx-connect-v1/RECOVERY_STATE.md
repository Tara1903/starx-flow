# StarX Connect V1 — Recovery State (`M27` Live)

- **Workspace:** `C:\Web Apps\starx-flow`
- **Deployed `main` SHA:** `5b620fce003f9ff8025da722b8d91c918fb3c3b0`
- **Active Vercel Deployment:** `dpl_9kWfi2wGiwvr5M9SH2oZvLAm1fQF` (`https://starx-flow-9xy224az9-tarasinghsikh1903-9152s-projects.vercel.app`)
- **Rollback Ref / Deployment:** `rollback/pre-connect-v1` (`e1e2d90`) / `dpl_EjgpNCuxSV3E9mRJuojV2AJRuuuS`
- **Hosted Supabase:** `iotuxpcqewdzvqzncpad` (`PG 17.6`, `ledger = 77`, `max_ver = 20261223030000`, `connect.*` flags `true`)
- **Instant Kill Switch:** `UPDATE public.feature_flags SET enabled = false WHERE flag_key = 'connect.global_enabled';`
- **Next Actions:** Founder interactive private testing (ChatGPT / Antigravity / Claude Code / VS Code), consolidate cross-region authZ RPC to drop hosted p50 from ~2.2s to `< 300ms`, update minor stale availability copy on `/docs/connect`.

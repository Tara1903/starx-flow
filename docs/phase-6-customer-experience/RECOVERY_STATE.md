# Recovery State — Phase 6 (M26.1)

- **Current Phase / Gate:** `Phase 6 — M26_1_LOCAL_HARDENED_PASS_STOPPED_AT_M27`
- **Last Updated:** `2026-12-24`
- **Branch:** `feat/phase-6-customer-experience` (local only — **NO merge to `main`, NO push, NO deploy**)
- **Protected Prior Checkpoints:**
  - `463798e` — Phase 6 M00–M02 planning docs (27 docs), D-601..D-606
  - `813eb86` — M03 unified design system & font scoping
  - `b543979` — M04–M26 shared shell, workspace context, BFFs, notifications, first review fixes
  - *M26.1 checkpoint commit:* recorded on `feat/phase-6-customer-experience` immediately after this doc update
- **Live Production (`origin/main`):** `0058e549035d4c0c5f3b8f7c0bd27b8030fe59b1` (`dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY`, Tokyo `hnd1`)
- **Hosted Supabase (`iotuxpcqewdzvqzncpad`):** Ledger `80` (`max_version = 20261223060000`) — **untouched during M03–M26.1 (`0` migrations added)**
- **Phase 5.1 24h Quiet Observation:** `T_obs0 = 2026-12-23T12:15:32Z` (`scratch/phase51-t-obs0.json`, reviewable `>= 2026-12-24T17:45:32+05:30`) — **preserved undisturbed**
- **Protected Pre-Existing Owner Files (NEVER touch/stage):** `next-env.d.ts`, `.idea/`, `docs/audit/`, `docs/development/COMMERCIAL-CHECKOUT-VERIFICATION.md`, `docs/final-completion-audit/`, `docs/investor-due-diligence/`, `docs/release/starx-flow-1.0/*`

## Exact Resume Instructions (M27 Approval Gate)
1. Review [FINAL_ACCEPTANCE_REPORT.md](./FINAL_ACCEPTANCE_REPORT.md), [ACCEPTANCE_MATRIX.md](./ACCEPTANCE_MATRIX.md) (`9.4 / 10`), and `evidence/m26.1/`.
2. Run the Phase 5.1 24h quiet delta check (`scripts/phase51-compare-deltas.mjs`) against `T_obs0` before approving any production release.
3. Decide whether to:
   - **(a)** Address deferred Medium #5 (`authStore.ts` browser reads + `org`-scoped `execution_logs` Realtime) and run a 3rd visual pass locally first, OR
   - **(b)** Authorize M27 merge/deploy of `feat/phase-6-customer-experience` to `main` (triggering protected GitHub Actions `vercel-deploy.yml`) with M28 hosted smoke verification.
4. Do **not** merge, push, or deploy until explicit owner approval is granted.

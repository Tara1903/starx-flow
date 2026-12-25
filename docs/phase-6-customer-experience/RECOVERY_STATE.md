# Recovery State — Phase 6 (M26.2 Final Local RC)

- **Current Phase / Gate:** `Phase 6 — M26_2_FINAL_LOCAL_RC_READY_STOPPED_AT_M27`
- **Last Updated:** `2026-12-25`
- **Branch:** `feat/phase-6-customer-experience` (local only — **NO merge to `main`, NO push, NO deploy**)
- **Protected Prior Checkpoints:** `463798e` → `813eb86` → `b543979` → `e82f9e6` → **M26.2 checkpoint**
- **Live Production (`origin/main`):** `0058e549035d4c0c5f3b8f7c0bd27b8030fe59b1` (`dpl_6RmTuvvxRPNvhjvbKNkkigpxGLRY`, Tokyo `hnd1`)
- **Hosted Supabase (`iotuxpcqewdzvqzncpad`):** Ledger `80` (`0` Phase 6 migrations added)
- **Phase 5.1 Elapsed Observation (`t-obs24`, `30.421h`):** **`CONDITIONAL`** (scheduler `-93.2%` idle dispatches, temp IO **`6.52 GiB/day`** unattributed)
- **Protected Pre-Existing Owner Files (NEVER touch/stage):** `next-env.d.ts`, `.idea/`, `docs/audit/`, `docs/development/COMMERCIAL-CHECKOUT-VERIFICATION.md`, `docs/final-completion-audit/`, `docs/investor-due-diligence/`, `docs/release/starx-flow-1.0/*`

## Exact Resume Instructions (M27 Owner Approval Gate)
1. Review [`M27_OWNER_APPROVAL_PACKAGE.md`](./M27_OWNER_APPROVAL_PACKAGE.md), [`FINAL_ACCEPTANCE_REPORT.md`](./FINAL_ACCEPTANCE_REPORT.md), and [`ACCEPTANCE_MATRIX.md`](./ACCEPTANCE_MATRIX.md) (`9.5 / 10`).
2. Decide: **(a)** execute the Phase 5.1 read-only temp-IO diagnostic plan first (recommended), OR **(b)** explicitly authorize M27 merge/deploy of `feat/phase-6-customer-experience` to `main` (keeping `NEXT_PUBLIC_ENABLE_VOICE_SIMULATION` unset/`false`) and proceed to M28 hosted smoke + Realtime `wss://` verification.

# Recovery and Resume — Stabilization & Rust Preflight Checkpoint

- **Canonical Repository:** `C:\Web Apps\starx-flow`
- **Active Branch:** `feat/intelligence-engine-v2`
- **Preserved Spatial UI Branch:** `feat/unified-spatial-design-system` (`9b7c5c1`, tag `checkpoint/unified-spatial-20261216`)
- **Latest Migration (`81` local total):** `supabase/migrations/20261217020000_sxie_v2_search_tail_latency_opt.sql`
- **Linked Hosted Project:** `iotuxpcqewdzvqzncpad` (`34` remote entries verified read-only; `7` SXIE migrations unapplied awaiting owner authorization)

## Next Session Entry Actions
1. Review `docs/intelligence-engine-v2/INTEGRATION_PLAN.md` and `docs/rust-migration-readiness/FINAL_READINESS_GATE.md`.
2. When authorized by founder: merge `feat/intelligence-engine-v2` with `feat/unified-spatial-design-system` (`9b7c5c1`) on an integration branch (`integration/spatial-plus-sxie-v2`) and verify `test-billing-entitlements.ts` passes `27/27`.
3. When authorized by founder: back up & reconcile hosted Supabase `iotuxpcqewdzvqzncpad`, apply the 7 SXIE migrations, and test live multi-connection Postgres contention.
4. When authorized to install Rust toolchain (`rustup >= 1.97` + `scoop install erkamyaman/rust-anything@6.1.0`), begin Wave 1 recording on `tests/fixtures/sxie-golden-fixtures.ts`.

# Requirements — Phase 5.3

- **M00–M01:** Full 15-category resource-flow inventory, prioritized roadmap, persistent 27-doc suite + `execution-state.json` + `evidence/` before optimization edits.
- **Baseline integration closure (separate from Phase 5.3 savings):**
  1. Fail closed (`503`) for invalid/empty `organizationId` in `enforceEntitlement` / `loadOrganizationEntitlements` when `requireConfirmedRead` is omitted in production.
  2. Union Instagram `direct` + `secondaryAccountIds` matches and skip in-memory fallback on ambiguity; enforce fail-closed DB ambiguity rejection across WhatsApp, Instagram, and Messenger.
  3. Additive `connected_channels.organization_id` migration (`20261225030000`) and stop customer workspace dual-writes to user-keyed `connected_channels` (preserving `INTERNAL_PLATFORM_ORG_ID` support routes).
  4. Record Meta App Review approval/publication as of 2026-12-25 without altering production tokens or Meta configs.
  5. Complete 44-command `.github/workflows/check.yml` verification and preserve a clean baseline checkpoint.
- **M02–M19:** Disk accounting model, event-driven scheduler tightening (without recounting Phase 5.1's `-93.2%`), Rust vs TS vs PG benchmarks (`crates/sxie-wave1`), write amplification, WAL, temp IO, storage footprint, 329-index inventory, retention verification (without duplicating Phase 5.2.2's 42-day drain), memory/connection pressure, intelligence incremental processing (without duplicating Phase 5.2 RAG reuse), incremental analytics, resource-aware controls, 15 per-workflow disk budgets, local PG17 `0/1/10/100/1000` workspace scale tests, acceptance targets, security/durability tests, and diminishing-returns loop.
- **M20–M22:** Full verification suite, independent review (`0` Critical / `0` High), consolidated M27 owner approval package, stop before merge/push/deploy/Phase 7.
- **Hard boundaries:** `₹0` spend; zero prod mutations/migrations/retention enablement/`pg_stat_reset()`/stress tests/`VACUUM FULL`/global `work_mem` raises/WAL or fsync disabling/RLS weakening.

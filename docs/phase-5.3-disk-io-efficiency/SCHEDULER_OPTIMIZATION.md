# Scheduler Optimization (M03)

Phase 5.1's `-93.2%` idle HTTP reduction (vs 1 post/tick) is **baseline**, never recounted.

Remaining confirmed waste in `get_scheduler_due_subsystems` (`20261223040000:134-153`):
- `v_sxie_sweep_due` unconditionally fires every `15 min` (`96/day`) even with zero pending outbox, zero overdue actions, and zero active operational records.
- `v_autopilot_due` unconditionally fires every `15 min` (`96/day`) even with zero active non-paused Level-5 workspace policies and zero open platform incidents / failed jobs / stuck executions.

Phase 5.3 classification & tightening (implemented additively in `20261225040000_phase53_disk_io_optimizations.sql`):
- **Immediate Tier A (unchanged sub-minute latency):** `receptionist_jobs`, `workspace_event_outbox`, `cms_publication_schedules` trigger immediately on the 1-minute gate.
- **Tier B active-work-gated:** `sxieSweep` fires immediately on `v_outbox_due OR v_sxie_actions_due`, else every `60 min` only when at least one workspace has open operational signals (or `24h` safety tick). `autopilot` fires every `15 min` only when `NOT v_autopilot_paused` and at least one active non-paused Level-5 workspace policy or open platform incident/failed job/stuck execution exists; else `6h` safety check.
- **Tier C daily maintenance (unchanged):** 24h gate (`intake`, keys, `phase522_prune_scheduler_batch` when enabled).
- **Result on completely idle system:** Remaining dispatches drop from `~96/day` → `~1–4/day` (`-95.8% to -99.0%` vs Phase 5.1/5.2.2 baseline).

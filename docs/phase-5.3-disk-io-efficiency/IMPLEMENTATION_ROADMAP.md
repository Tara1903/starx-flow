# Implementation Roadmap (M00–M22)

Prioritized strictly by expected **total disk/IO/WAL/storage impact**, not novelty:

1. **Baseline (§1–§2):** Close residual entitlement invalid-UUID, IG `secondaryAccountIds` + Messenger ambiguity, and `connected_channels` dual-write defects; update Meta App Review docs (2026-12-25); verify 44-command workflow & commit baseline checkpoint.
2. **M00–M01:** Persist 27 planning docs + `execution-state.json` + commit planning checkpoint.
3. **P1 — M03 Scheduler idle waste:** Active-work-gated `sxieSweep` + `autopilot` predicates in `get_scheduler_due_subsystems` + filtered `select_sxie_background_workspaces` (cuts unconditional `~96/day` idle dispatches → `~1–4/day`).
4. **P2 — M05/M06/M07 Presence heartbeat:** Lite `verifyConversationAccessLite` (drop `leads(*), messages(*)` join!), hidden-tab pause + 25s active interval, conditional SQL upsert (`upsert_conversation_presence_if_stale`, 15s throttle).
5. **P3 — M07/M13 Analytics RPC:** Single-trip `get_workspace_analytics_summary` RPC replacing 10 unbounded table downloads (exact past 1,000 rows!).
6. **P4 — M12/M08 Knowledge unchanged-doc dedupe:** Tenant-scoped SHA-256 `content_hash` skip in `MultiTenantRAG.ingestDocument` + partial index.
7. **P5 — M09/M10 Indexes & retention:** Complete 329-index PG17 audit + targeted additive partial indexes + expired `conversation_presence` bounded cleanup.
8. **P6 — M04 Rust vs TS vs PG benchmarks:** Build/test `crates/sxie-wave1` on Windows x64 + Linux x64 parity, benchmark all 6 engines, promote Rust only on measured net system win (keep TS fallback).
9. **P7 — M14/M15/M16:** Resource-aware controls verification, 15 per-workflow disk budgets, PG17 `0/1/10/100/1000` simulated workspace scale benchmarks, M19 diminishing-returns critique.
10. **P8 — M18/M20/M21/M22:** Security/durability/parity tests, full workflow verification, independent review (`0C/0H`), consolidated M27 approval package. Stop before merge/push/deploy/Phase 7.

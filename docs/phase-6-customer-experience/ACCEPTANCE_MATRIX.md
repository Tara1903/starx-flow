# Acceptance Matrix & Weighted Scoring Rubric — Phase 6

Target: Evidence-supported **`>= 9.7 / 10`** (never 10/10). Current M00–M02 status: **Planning Complete (`NOT YET SCORED` for implementation)**.

| Category | Weight | Current M00 State | Pass Criteria for >= 9.7 |
|---|---:|---|---|
| Functional completeness (M03–M21) | 20% | Baseline audited | All 14 domains functional w/ real APIs, zero broken buttons, zero placeholders masquerading as live |
| Cross-module integration (M13) | 15% | Partial | All 8 required cross-module flows + entity-ID deep links verified end-to-end |
| Customer UX & design consistency (M03–M04) | 15% | Fragmented shell | Single shared `app/dashboard/layout.tsx`, zero light-mode drift, zero wrong-region literals, crisp empty/error/loading states |
| Security & tenant isolation (M24) | 15% | 11 direct writes + 1 unscoped channel open | 0 direct browser writes, 0 unscoped Realtime, 0 IDOR/cross-org leaks, Command strictly separated, RBAC & entitlements verified |
| Performance & resource efficiency (M22) | 10% | ~10 Overview calls + hard reload switch | `<= 3` initial Overview calls, `0` reload on switch, `0` additional idle DB/scheduler writes, Phase 5.1 preserved |
| AI execution reliability (M07, M14–M15) | 10% | Good engines, fragmented UX | Single `AutopilotAssistant` mount, gateway-only execution, 5 distinct state cards, verified outcomes |
| Responsive design & accessibility (M23) | 5% | `GlassSheet`/`GlassTooltip` gaps | WCAG 2.2 AA target verified across 6 viewports × dark/light w/ authenticated interactive screenshots |
| Automated verification (M25) | 5% | Strong CI + `test:schema` | All 42+ existing gates + new Phase 6 tests + 5 business scenarios green |
| Documentation & recovery readiness (M26–M28) | 5% | 27 planning docs complete | Accurate checkpoints, rollback plan, honest limitations, independent audit pass |
| **Total** | **100%** | **M00–M02 Planning Only** | **>= 9.7 / 10 (no blockers)** |

## Unconditional Blockers (Override Numerical Score)
- Any critical security vulnerability or secret leak.
- Any cross-tenant data leak (including workspace-switch race).
- Any unauthorized AI/tool execution bypassing approval or Unified Tool Gateway.
- Any material commercial entitlement/quota bypass or unapproved price change.
- Any data-loss regression or accidental disturbance of Phase 5.1 production observation.

# Decisions

- Preserve Phase 5.1 evidence and the original comparator. Separate routine samples from optional statement inventories after reproducing a spill.
- Treat the legacy 24-hour filename as a label. Use the actual stored timestamps.
- Preserve scheduler cadence, unresolved receipts, entitlements and production settings. Leave index selection pending representative workload evidence.
- Share only identical vectors within a single admission. Copy duplicate vectors and preserve fallback opportunities.
- Use the deployment alias, catalog and recovery files for identity. Require a separate source SHA binding before release.

## Phase 5.2.1 optimization dispositions

| Proposal | Disposition |
|---|---|
| Fast scheduler gate, debounce, backlog checks and lease fencing | Already implemented |
| Eliminate repeated provider calls on shared failure | Safe to implement now, implemented with lexical fallback |
| Lower scheduler frequency or remove urgent checks | Not beneficial due to responsiveness and recovery costs |
| New queue, indexes or background scheduling | Insufficient evidence |
| Run cron and receipt cleanup | Requires production authorization and backlog redesign |
| pg_net worker flush fix and physical storage reuse | Provider-dependent |
| Dashboard fetch cancellation, shared context, notification refresh and subscription lifecycle | Requires Phase 6 integration |
| Additional polling or reconnect timers | Not beneficial |
| Cache private data across tenant or permission changes | Not beneficial |
| Regional placement and existing deployment controls | Already implemented |
| Runtime, CDN, ISR, bundle or CI tuning | Insufficient evidence |
| Backend-level logging and new observation settings | Provider-dependent and requires production authorization |
| Routine counters instead of repeated statement inventories | Already implemented |

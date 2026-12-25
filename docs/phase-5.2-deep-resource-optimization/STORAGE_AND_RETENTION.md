# Storage and retention

The 104,538,112-byte response relation and 13,312,000-byte cron history account for roughly three quarters of the historical database size. Both have unknown reltuples (-1), zero reported live/dead tuples and no recorded autovacuum. This precludes reliable bloat estimates. The queue has its own activity and vacuum counters. The worker's six-hour TTL and 200-row batch govern expiration. Its ordered expiry query runs during queue processing. [Worker](https://github.com/supabase/pg_net/blob/v0.20.0/src/worker.c) · [Expiry query](https://github.com/supabase/pg_net/blob/v0.20.0/src/core.c)

Upstream 0.20.3 includes a fix for missing worker statistics flushes, which can impede autovacuum. Installed and highest available here are 0.20.0. Request supported provider guidance on version availability and space reuse. No extension intervention is proposed. [Fix](https://github.com/supabase/pg_net/pull/254) · [Release](https://github.com/supabase/pg_net/releases/tag/v0.20.3)

At capture, 4,727 completed and one failed receipt form an upper bound of 4,728 terminal candidates before age filtering. Protect all 909 dispatched receipts. Actual eligibility depends on age and unresolved outcomes. Require a separate read-only eligibility count, recovery review and owner authorization. Keep retention disabled. No recovery of space is assumed.

## Phase 5.2.1 eligibility

At 2026-12-25 12:00:54.499778 UTC, 64,596 successful cron runs exceeded seven days, totaling 9,301,824 logical row bytes (144 B each). No failed cron runs qualified. No receipts exceeded 14 days. Protect 909 unresolved dispatched receipts, one failed receipt and all 4,797 completed receipts. The existing defaults are operational thresholds, subject to audit and owner review.

On a synthetic PG17 table with 64,596 rows, three 1,000-row batches emitted 142,739, 129,989 and 137,956 WAL bytes, 410,684 in total. Each wrote zero temporary blocks. This excludes commit and vacuum effects. At one batch daily, the static backlog needs 65 batches. A minute scheduler adds up to 1,440 records daily, so 1,000 per day would fall behind by about 440. A supported retention redesign must preserve audit evidence, size batches against arrivals and verify recovery before authorization. Logical row size cannot predict physical reclamation. Retention remains disabled.

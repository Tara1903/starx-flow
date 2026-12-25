# Storage and retention

The 104,538,112-byte response relation and 13,312,000-byte cron history account for roughly three quarters of the historical database size. Both have unknown reltuples (-1), zero reported live/dead tuples and no recorded autovacuum. This precludes reliable bloat estimates. The queue has its own activity and vacuum counters. The worker's six-hour TTL and 200-row batch govern expiration. Its ordered expiry query runs during queue processing. [Worker](https://github.com/supabase/pg_net/blob/v0.20.0/src/worker.c) · [Expiry query](https://github.com/supabase/pg_net/blob/v0.20.0/src/core.c)

Upstream 0.20.3 includes a fix for missing worker statistics flushes, which can impede autovacuum. Installed and highest available here are 0.20.0. Request supported provider guidance on version availability and space reuse. No extension intervention is proposed. [Fix](https://github.com/supabase/pg_net/pull/254) · [Release](https://github.com/supabase/pg_net/releases/tag/v0.20.3)

At capture, 4,727 completed and one failed receipt form an upper bound of 4,728 terminal candidates before age filtering. Protect all 909 dispatched receipts. Actual eligibility depends on age and unresolved outcomes. Require a separate read-only eligibility count, recovery review and owner authorization. Keep retention disabled. No recovery of space is assumed.

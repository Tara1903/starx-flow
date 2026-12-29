# M00 investigation plan

1. M01–02 recover exact scratch snapshots, hash and sanitize, compare timestamps, counter epochs and per-relation writes. Reconcile the Phase 5.1 comparator against raw data. Treat the 10-minute scheduler sample as a separate window.
2. M03–04 prioritize temporary files. Use bounded read-only counter samples and existing provider telemetry. Compare quiet and active intervals, document diagnostic overhead, isolate background and failed work. Check installed and available extension versions, retention and vacuum. Escalate missing attribution with a sanitized support request.
3. M05–07 rank statements by total cost and frequency. Inspect gate, recovery and retention. Reproduce the strongest mechanism locally at 2184 kB. Validate any change against identical fixtures, including old records, concurrent tenants and failed acknowledgements. Preserve unresolved receipts.
4. M08–10 inspect frontend lifecycle, retrieval, inference, runtime and CI. Compare visible and hidden ten-minute intervals. Coordinate shared paths with Phase 6. Require measured evidence before changing customer behavior.
5. M11–14 budget resources by workflow and unit. Exercise synthetic 0/1/10/100/1000 workspace profiles with provider mocks. Check security, durability and functional parity. Record unknowns independently.
6. M15–17 run clean verification, independent review, repair and recheck. Commit recoverable checkpoints. Bind the approval package to an immutable candidate. M18 requires separate owner authorization.

Dependencies run from authenticated workspace selection through RLS and service-role RPCs to durable outbox and leased workers. The minute pg_cron gate feeds pg_net and the process-jobs route. Vercel provides a daily fallback. Intelligence uses SXIE retrieval, knowledge publication, quotas and approved external actions. Inspect the existing Phase 5.1 fixtures, schema contract, CI workflows and Next 16 guides before editing. Use the clean worktree, PGlite and local PostgreSQL 17 where available.

High risks include missed due work, cross-tenant reuse, duplicate external effects and observer-induced spills. Keep the original cadence, grants, audit history and release gates. Revert local changes by checkpoint. For a future release preserve compatible RPCs and the previous deployment. Stop on security or durability failure.

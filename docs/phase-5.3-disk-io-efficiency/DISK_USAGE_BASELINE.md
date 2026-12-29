# Disk Usage Baseline (M02 — Historical Snapshot vs Local PG17)

Separate categories (never combined into one percentage):

| Layer | Historical Production Snapshot (unverified today) | Local PG17.12 Measurement | Classification |
|---|---:|---|---|
| Database heap + index + TOAST (`pg_database_size`) | ~164.3 MB | Measured per scale profile in `evidence/` | Mix of app, audit, extension |
| Extension: `net._http_response` | ~100 MiB (unknown `reltuples = -1`) | Not present in vanilla PG17 | Provider-managed overhead (reclaimability unverified) |
| Extension: `cron.job_run_details` | ~12.7 MiB (`64,596` rows >7d = `9.30 MB` logical) | Modeled in `test-phase522-retention.mjs` | Potentially reclaimable logical rows (physical reuse unverified) |
| WAL storage (directory / retained) | ~96 MB | Separate from per-workload WAL bytes | Retained by PG/provider checkpoint config |
| System storage | ~170.5 MB | N/A | Provider/OS managed |
| Temporary files (ephemeral) | `8.26 GiB / 30.421h` (`6.52 GiB/day`), later `5.04 GB / 16h57m` (`6.65 GiB/day`) | Measured per query/workflow in `evidence/` | Open / unattributed prod incident |
| OS cache / swap allocation / active swap IO | RAM 56–68%, commit ~1.47 GB (active swap IO unobservable) | N/A | Provider-level observability gap |
| Essential customer data / audit / unresolved | Preserved verbatim (`909` dispatched receipts protected) | Preserved | Non-reclaimable |

No production introspection repeated in Phase 5.3; historical snapshots cited from `../phase-5.2-deep-resource-optimization/BASELINE_METRICS.md`.

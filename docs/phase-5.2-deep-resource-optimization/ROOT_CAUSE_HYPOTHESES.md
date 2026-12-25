# Initial ranking

| Rank | Evidence and hypothesis | Likelihood | Impact | Cost and test |
|---|---|---|---|---|
| 1 | Large untracked interval despite stable statement entries. Check worker, utility, failed and cancelled queries | High coverage gap | High | Low, compare scoped counters and backend classes |
| 2 | Repeated small files and low work_mem. Check extension and operational scans, sorts and materialization | Plausible | High | Medium, inspect upstream and replay locally |
| 3 | Historical monitoring and pg-meta spills | Confirmed historically | Low in recovered interval | Low, compare call deltas and isolate observer |
| 4 | App queries, RLS, windowing, JSON, retrieval and nested RPCs | Unknown | High | Medium, compare statement changes and plans |
| 5 | Eviction, reset or differing scope | Plausible historical distortion | Unknown | Low, compare epochs and deallocation |
| 6 | pg_net storage alone explains temp growth | Unsupported | Unknown | Low, distinguish size, live rows and activity |

The recovered snapshots disprove a zero-spill guarantee for the original diagnostic. Attribution of the remaining files is open.

## Phase 5.2.1

High diagnostic priority for untracked operational work, held cursors and post-materialization failures. The observed absence of transaction rollbacks weighs against routine failed client transactions as the sole cause. Catalog monitoring, PostgREST, extension SPI and background maintenance remain candidates pending per-backend file data. Ordinary successful nested RPC execution, parallel sort, and top-level utility execution with tracking enabled did not reproduce the discrepancy. A controlled workload can reproduce a mechanism without identifying its production source. Scope, deallocation, limited historical retention and unknown per-session settings constrain attribution.

# Database changes

Routine sampling reads database, WAL, statement epoch, worker and selected relation counters. A separate inventory materializes the statement view once with showtext=false and restricts results to the current database. Use the first for interval monitoring and the second only when ranked attribution is needed. Measure observer overhead separately. Ten routine snapshots plus one inventory consumed 235 local temporary blocks against 2,570 for ten legacy samples. This schedule produces fewer inventory observations.

The existing statement view materializes tuples before the outer filter. Projection alone failed to prevent local spills. Keep the historical scripts for reproducibility. No new indexes or production migrations. Confirm the actual plans, selectivity, redundant indexes and write costs before changing tenant joins, RLS, retrieval or scheduling. The current fixture did not justify index additions.

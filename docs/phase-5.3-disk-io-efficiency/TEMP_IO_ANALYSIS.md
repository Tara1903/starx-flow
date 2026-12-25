# Temporary IO Analysis (M07)

- **Open production incident (preserved, not closed):** `8.26 GiB` / `3,079` files / `30.421h` (`6.52 GiB/day`, `99.95%` gap); subsequent `5.04 GB` / `1,740` files / `16h57m` (`6.65 GiB/day`). Supabase support inquiry sent per owner context.
- **Phase 5.2.1 accounting mechanisms (reused, not repeated):** Failed sorts, cancelled queries, and held cursors create unattributed temp bytes under `pg_stat_statements`; ordinary successful nested RPCs accounted properly; legacy observer inventory spilled `2,570` blocks (fixed to `0` routine).
- **Phase 5.3 application-owned spill audit targets (measured on PG17.12 at `work_mem = 2184 kB`):**
  1. `analytics/summary` unbounded table scans + JS aggregation → single indexed SQL aggregate RPC.
  2. `retention` `ORDER BY end_time, runid` / `dispatched_at, id` → partial index on completed receipts.
  3. `presence` `SELECT *, leads(*), messages(*)` join → lightweight `conversations` ID/scope lookup.
  4. `sxieWorker` full `organizations` rotation scan → active-work-only selector.
  5. `knowledge_documents` unchanged re-ingest → SHA-256 content-hash short-circuit.
  6. `workforce_task_graphs` / large JSON payloads → inspect plans and bound sizes.
- Global `work_mem` is **never** raised.

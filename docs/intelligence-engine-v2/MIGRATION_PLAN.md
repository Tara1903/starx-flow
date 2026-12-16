# Intelligence Engine 2.0 migration plan

1. 20261211010000 adds provenance fields and ten internal tables. All ten have RLS and service-role access. Composite foreign keys bind graph edges, knowledge conflicts, document lineage, action plans and agent references to their workspace.
2. 20261211020000 adds the staff search RPC. It runs with caller privileges, checks current workspace membership and matches chunks to eligible documents in that same workspace.
3. 20261211030000 adds outbox leases and service-only functions for enqueue, claim and settlement. Existing job schedulers have no dependency on these functions.
4. 20261216163020 adds document receipts and audience, guards direct workspace writes, publishes or replaces revisions, and enqueues a knowledge event in the same transaction. The updated lexical RPC preserves its signature.
5. 20261216163152 projects published sources, revision edges and deterministic facts from the outbox. It stores possible conflicts with source references. The existing cron calls the scoped processor. The new source foreign key cascades graph records on document erasure.

Local verification uses a double migration replay over synthetic legacy rows and a separate full replay (79 SQL files) with PGlite compatibility shims for Supabase Auth and cron. Actual Data API schema exposure, hosted backup/restore, lock durations and multi-connection concurrency need rehearsal.

The hosted database reports PostgreSQL 17.6 and 34 migration-history entries, ending at 20261210020000. Catalog checks confirmed the canonical organizations, membership, agents, workflows, tasks and knowledge tables, and the columns and service-role reads needed by this increment. The SXIE outbox and provenance columns were absent. Baseline ledger file counts differ between repository and host. Reconcile the applied schema and migration history before forming an authorized deployment batch.

The composite set-null actions preserve workspace IDs when a referenced record is removed. This form is documented in [PostgreSQL foreign key constraints](https://www.postgresql.org/docs/15/ddl-constraints.html). For Data API requirements, see [Supabase RLS and grants](https://supabase.com/docs/guides/database/postgres/row-level-security).

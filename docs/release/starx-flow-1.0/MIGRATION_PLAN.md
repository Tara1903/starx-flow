# Database migration plan

Read-only Supabase inspection identified PostgreSQL 17.6, 34 hosted ledger rows, 116 public tables, and 381 public indexes. The baseline contains 85 versions. The release candidate adds one scheduling correction, bringing the total to 86. There are 23 shared version IDs, 51 historically reconciled local-only versions, 12 proposed forward local-only SXIE versions, and 11 hosted-only batches. A shared version ID records lineage. SQL definitions and constraints must still be compared where they affect the release.

The hosted catalog contains the legacy FTS function and the knowledge gap table. The newer action and outbox tables and SXIE RPCs were absent in this inspection. Reuse the detailed historical classification and check the working prerequisites with read-only catalog metadata. Preserve the hosted-only Mail and Device lineage. [Reconciliation inventory](../../intelligence-engine-v3/MIGRATION_INVENTORY.md) · [Supabase migration guidance](https://supabase.com/docs/guides/deployment/database-migrations)

Rehearse the ordered forward batch against an isolated synthetic pre-SXIE database. Track each migration’s transaction duration, lock requirements, app compatibility, data, RLS, grants, indexes and receipt semantics. Recheck backups and preconditions before any separately authorized production step. Use the checked version manifest in this directory. Avoid blanket migration synchronization across the two histories.

## Ordered forward candidate

1. `20261211010000_sxie_v2_core_foundation.sql`
2. `20261211020000_sxie_v2_grounded_workspace_search.sql`
3. `20261211030000_sxie_v2_outbox_leases.sql`
4. `20261216163020_sxie_workspace_knowledge_publication.sql`
5. `20261216163152_sxie_knowledge_outbox_projection.sql`
6. `20261217010000_sxie_v2_complete_intelligence.sql`
7. `20261217020000_sxie_v2_search_tail_latency_opt.sql`
8. `20261217030000_sxie_v3_search_accuracy_fix.sql`
9. `20261217040000_sxie_v31_durable_action_approvals.sql`
10. `20261217050000_sxie_v31_booking_demand_series.sql`
11. `20261217060000_sxie_v31_message_receipt_link.sql`
12. `20261217125737_sxie_schedule_workflow_outbox.sql`

[Version-by-version release manifest](migration-manifest.csv)

The complete allowlist uses SHA-256 over UTF-8 migration text with LF normalization. Synthetic TCP measured each forward script individually and preserved the pre-SXIE knowledge record and legacy search result. It also verified the original workspace separation and authenticated execute restriction. These timings use the local 17.12 server and cannot predict the production lock window. [Forward hashes](evidence/forward-migrations-sha256.txt) · [TCP rehearsal](evidence/repair-retests.txt)

The workflow revision repair uses the existing `workflows.edit_version` bigint and `workflow_edit_version` trigger, confirmed in the hosted catalog through a read-only query. The 20261122214915 historical migration therefore remains outside the proposed forward allowlist. A fresh independent TCP rehearsal proved scoped compare-and-swap and a reviewed retry under concurrent edits. [TCP retest](evidence/final-workflow-tcp.txt)

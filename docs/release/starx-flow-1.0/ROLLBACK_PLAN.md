# Rollback plan

Capture the current production alias, deployment identity and schema fingerprint before an authorized release. The observed serving revision is cfac205. Reconfirm it during the release window.

For an application regression on a compatible additive schema, restore the previous deployment alias after validating that revision's auth, search, booking and scheduler paths against the migrated schema. Pause affected workers through the existing authorized operational path when needed. Preserve leases, approvals and provider receipts for reconciliation.

For a schema fault, stop at the last recorded migration and preserve the failure evidence. Use an approved forward correction or independently validated restore. Avoid deleting a durable event table to revert an application release. A restore must account for accepted writes and provider effects after the recovery point.

# Database migration execution plan

The baseline deployment carries 34 hosted ledger entries. The candidate has 86 local migration files, including the 12 forward SXIE versions listed in [Migration plan](MIGRATION_PLAN.md). Historical local and hosted lineage differs. Require an operator-reviewed explicit allowlist and per-version hashes.

1. Verify target project, observed version, current aliases and approved recovery point. Confirm recent backup and separately exercised restore. Recheck public schema prerequisites, existing writes and provider receipts.
2. Rehearse from the 74-file synthetic pre-SXIE baseline with existing workspace, membership and knowledge rows. Keep each forward script atomic and record lock waits, SQL failures and rollbacks. The local setup shims hosted Auth, cron and other extensions.
3. Before authorized execution, assess existing knowledge chunk volume for stored tsvector conversion and GIN build. Confirm acceptable lock duration under representative load. Review function identity, grant parity, publication visibility, release-worker behavior and compatibility of the serving application.
4. After authorization, apply only reviewed scripts in the listed order using the approved versioned migration mechanism. Stop on unexpected dependencies, lock conditions, divergent ledger checks or partial outcomes.
5. Verify acknowledgements, scheduler lease recovery and quotas with controlled fixtures. Keep the current deployment available until all promotion checks pass.

The local rehearsal does not establish hosted lock duration. Avoid overwriting old history or planning an unconditional database rollback across accepted business writes.

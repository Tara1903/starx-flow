# Production database reconciliation

These forward-only SQL batches reconcile existing schema drift. They live outside the Supabase CLI migration directory and require separate approval against the exact target.

- 20261202000001 adds intake, mobile push preferences, and onboarding progress.
- 20261202000002 adds agent workspace scope and durable quota admission.
- 20261202000003 adds workspace-wide booking exclusion and replay protection.
- 20261202000004 adds workspace billing binding, safely converts unbound owner-verified legacy paid rows to `legacy_manual`, and aborts on unmapped external provider records.

Once `20261202000001` through `20261202000007` succeed on target `iotuxpcqewdzvqzncpad`, apply forward-only migration `supabase/migrations/20261202100000_creem_billing_architecture.sql` to activate Creem billing columns, webhook event ledger, and RPCs.
- 20261202000005 adds tenant-scoped job recovery and Resend intake.
- 20261202000006 adds workflow revisions, invitation controls, and workspace data policies.
- 20261202000007 adds guarded CRM writes and usage accounting. It requires 20261202000002.

Verify the recovery point, catalog prerequisites, data ownership, and local rehearsal evidence before execution. Keep provider binding records in the authorized private change set. Run an approved batch as one transaction with stop-on-error and retain its version, checksum, and execution evidence.

The sole production target is `iotuxpcqewdzvqzncpad`. After billing and credential blockers are closed and the fresh encrypted backup is validated, verify the target and rerun preconditions. Execute the seven SQL files listed above in version order through an explicit, verified connection. Stop on any error or unexpected catalog change. These batches leave the historical migration ledger intact. Record the checksums of the files actually executed and verify the catalog, row preservation and production liveness before closing the database change.

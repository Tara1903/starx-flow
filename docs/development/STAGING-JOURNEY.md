# Staging journey acceptance

Use Supabase CLI and Docker locally with synthetic workspace accounts. Use local provider fixtures first, with dedicated sandbox provider credentials and approved recipients for external channel checks. Follow the [owner inputs](OWNER-ACTION-REQUIRED.md).

1. Install from the lockfile and run lint, SEO, integrity and the browser fixture suite.
2. Restore and verify the encrypted production backup in an isolated local recovery database. Apply the reviewed reconciliation batches locally. Use a separate local database with synthetic records for application and integration tests. Reconcile intersecting active appointments before enabling the exclusion constraint.
3. Create a synthetic owner, complete configuration and verify the persisted assistant profile. Sign in as an invited synthetic member, claim the invite, reload and switch workspaces, then verify each dashboard against its own records.
4. Send a synthetic customer request through the approved communication channel. Capture a verified delivery ID, record the receiving workspace and verify authenticated staff can act on the handoff without exposing another workspace's records.

   For standard Resend intake, verify the provider receive ID, the human-controlled conversation and one inbound message. Replay the notification and verify the message count stays at one. Use the inbox view and an authorized staff action to verify the workflow.
5. Run a bounded, synthetic inference. Capture the configured provider, returned model and the trace outcome. Treat local rule responses and remote failures as separate outcomes.
6. Reserve one booking and verify PostgreSQL, operator calendar, customer confirmation and recovery. Replay the request, then test a conflicting slot and two separate workspaces.

   Exercise a non-UTC workspace and two services with different durations. Verify that public display and persisted UTC times agree. Check live calendar conflict behavior independently.
7. Use the [merchant gate](BOOKING-DEPOSIT-PROVIDER-GATE.md) for separate deposit settlement tests after a suitable provider is selected.

   For StarX Flow subscriptions, use the separate Polar sandbox organization. Complete a synthetic checkout, verify the signed delivery and provider order total against the invoice, and use the subscription event and provider dashboard to check entitlement changes. Replay the delivery and confirm one invoice. Exercise cancellation and inspect the linked subscription before and after its period ends.

Capture timestamps, release SHA, typed results and test identifiers. Exclude provider tokens, access links and personal information from exported evidence.

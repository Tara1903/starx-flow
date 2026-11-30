# Staging journey acceptance

Use dedicated test workspace accounts and provider credentials with a documented budget and approved test recipients. Follow the [owner inputs](OWNER-ACTION-REQUIRED.md) before touching hosted infrastructure.

1. Install from the lockfile and run lint, SEO, integrity and the browser fixture suite.
2. Apply and verify migrations only in the approved staging Supabase project. Reconcile intersecting active appointments before enabling the exclusion constraint.
3. Create a synthetic owner, complete configuration and verify the persisted assistant profile. Sign in as an invited synthetic member, claim the invite, reload and switch workspaces, then verify each dashboard against its own records.
4. Send a synthetic customer request through the approved communication channel. Capture a verified delivery ID, record the receiving workspace and verify authenticated staff can act on the handoff without exposing another workspace's records.
5. Run a bounded, synthetic inference. Capture the configured provider, returned model and the trace outcome. Treat local rule responses and remote failures as separate outcomes.
6. Reserve one booking and verify PostgreSQL, operator calendar, customer confirmation and recovery. Replay the request, then test a conflicting slot and two separate workspaces.
7. Use the [merchant gate](BOOKING-DEPOSIT-PROVIDER-GATE.md) for separate deposit settlement tests after a suitable provider is selected.

Capture timestamps, release SHA, typed results and test identifiers. Exclude provider tokens, access links and personal information from exported evidence.

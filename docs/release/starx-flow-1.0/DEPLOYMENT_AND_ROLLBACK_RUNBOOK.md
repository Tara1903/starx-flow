# Deployment and rollback runbook

## Pre-promotion

1. Identify the exact candidate commit and the exact currently serving revision at the start of the release window. Record the artifact and revert target. Confirm production authorization.
2. Archive the verified migration inventory with checksums. Confirm an independently verified backup and lock plan. Rehearse the older application against the forward-upgraded synthetic database.
3. Verify protected preview, application guardrails, human and device scenarios, owner external dispositions, and release gates. Obtain separate approval for hosted migrations and web promotion.

## Authorized release and monitoring

1. Execute the reviewed ordered database plan. Record results and migrate before enabling the new worker routes. Validate the previous application remains healthy.
2. Promote the exact compatible TypeScript candidate. Smoke test public pages, auth/session, workspace access, knowledge, inbox, booking, durable background work, quotas, billing state and Android distribution guardrails.
3. Monitor HTTP errors, latency by boundary, DB errors and locks, stalled leases, dead-letter volume, ambiguous receipts, RLS and provider failures. Compare with preflight evidence. Pause affected actions if durable acknowledgements or scope are uncertain.

For application rollback, restore the confirmed previous deployment after verifying schema compatibility. For a database fault, halt at the recorded migration boundary and use the reviewed forward fix or approved restore. Reconcile payments, messages and booking receipts before replay. [Rollback plan](ROLLBACK_PLAN.md)

The exact local candidate source is 8f9e0599e8095be2c04ccb88af5c951ad2b55b4e. Its verification checkpoint is e4ec74d539c4cbbe9bb5036df118532ad37cdb1f. The observed production main is cfac2059efc1db6e0052ca272bb5e06902153918 and its latest CI Check failed the Android download test. Prepare a reviewed Git integration path and a successful candidate CI run before any separately authorized promotion. Reconfirm the serving deployment and rollback target at the release window.

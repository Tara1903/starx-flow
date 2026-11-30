# Phase 07 report

**BLOCKED.** Platform subscriptions retain their existing Polar path. Online deposits are unavailable because the current provider and account configuration do not support the tenant merchant use case. Public booking, staff controls and AI no longer offer merchant checkout that cannot be verified. Legacy links show a limited read-only summary. No historical payment state changed.

The local booking-deposit containment and authentication tests passed. Signed Polar subscription paid-order fixtures exercised exact USD totals, including zero, configured product and buyer matching, one invoice across duplicate delivery IDs, rollback and retry. Subscriptions and entitlements use the separate subscription event path. Subscription events now require a durable claim and propagate write errors. Out-of-order lifecycle reconciliation, refunds and live verification remain open in the Polar sandbox. Tenant deposit settlement requires a separate approved merchant sandbox.

[Provider decision and acceptance criteria](../BOOKING-DEPOSIT-PROVIDER-GATE.md)

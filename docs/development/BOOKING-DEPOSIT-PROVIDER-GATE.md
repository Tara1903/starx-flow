# Booking deposit provider gate

Online booking deposits remain unavailable. Public and staff booking continue through their respective booking paths. The old deposit creation tool and payment actions are withdrawn. Legacy links display a limited read-only summary. A historical `paid` flag cannot establish that a payment was collected.

## Provider and merchant decision

The checked-in Polar configuration covers StarX Flow's own subscription products. There is one platform SDK client and no charged booking product or per-workspace merchant account binding. Polar's current Acceptable Use Policy excludes human services, physical products and marketplace sales of other businesses' services. The booking surface covers businesses that provide in-person services. Using the platform token for those deposits would create the wrong merchant relationship. [Polar Acceptable Use Policy](https://polar.sh/legal/acceptable-use-policy) · [Polar checkout contract](https://polar.sh/docs/api-reference/checkouts/create-session)

Polar's signed `order.paid` event can confirm a qualifying Polar purchase. It provides no evidence of payment for a legacy StarX Flow booking link. The separate historical Stripe Edge webhook handles subscriptions and invoices and does not bind bookings to tenant merchant accounts. [Polar order.paid](https://polar.sh/docs/api-reference/webhooks/order.paid)

## Conditions for restoring checkout

1. Select a provider that supports each participating business as merchant for its services. Confirm ownership of refunds, disputes, tax, fees and payouts and create isolated test merchant accounts.
2. Persist a tenant-scoped checkout intent after the appointment and price are server-verified. Store the merchant account, exact amount in minor units, currency, appointment and expiry. Use a stable operation key across provider and database retries.
3. Create checkout server-side and persist the provider checkout identifier. Keep deposit events separate from StarX Flow subscription billing.
4. Verify provider signatures and match the existing intent, merchant account, checkout, amount and currency before settlement. Apply settlement once in an atomic database operation scoped to the organization and linked records. Define refunds, disputes and expiry before release.
5. Test duplicate and out-of-order events, separate workspaces, wrong merchant, mismatched amount and currency, checkout expiry, interrupted writes, refund handling and recovery in a provider test environment. Reconcile legacy flags against merchant records before showing them as confirmed.

The repository changes do not create provider sessions or change historical records. A provider choice and isolated test-account access are the next external dependencies.

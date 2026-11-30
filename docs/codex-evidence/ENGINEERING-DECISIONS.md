# Engineering decisions

Bind selected workspace to verified membership, preserve booking integrity with one durable reservation, place inbound email in staff control before any customer action, and use a separate contract for Polar software subscriptions and tenant service deposits. Queue handback releases claims that were never started. Usage aggregation runs in PostgreSQL with verified scope and UTC boundaries.

Guest chat admits and meters a request in the same workspace-scoped database transaction. One unit counts when work is admitted, even if processing later fails. This bounds processing attempts and avoids a quota check racing a later usage write. Local migration and loopback tests verify the contract.

[Decision log](../development/DECISION-LOG.md) · [Merchant decision](../development/BOOKING-DEPOSIT-PROVIDER-GATE.md)

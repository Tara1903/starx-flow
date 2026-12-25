# Proposed local budgets

| Workflow | Budget or guard |
|---|---|
| Dashboard initialization | One inbox fetch and one scoped subscription |
| Idle workspace | ≤20 subscribed polls per 600 seconds, zero hidden polls after initialization |
| Workspace switching | One refresh per selected scope and zero stale writes |
| Incoming message | One durable admission and one visible action per idempotency key |
| CRM lead, booking, order | One durable creation per accepted request, zero duplicate commits |
| AI response and agent execution | One reservation per turn, bounded retries and recorded provider attempts |
| Autopilot | Preserve lease fencing and existing 15-minute proactive cadence |
| Connect | One atomic authorization RPC per request |
| Knowledge ingestion | ≤12 provider calls per document, one per distinct eligible input on success |
| Background maintenance | One gate per minute, zero idle HTTP dispatches, retain urgent processing |

These are proposed limits and invariants. Establish latency, CPU, memory, network and physical disk budgets from matched observations. Prioritize the unexplained temporary volume, cumulative scheduler cost and repeated retrieval.

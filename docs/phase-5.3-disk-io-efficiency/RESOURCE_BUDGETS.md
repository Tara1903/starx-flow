# Per-Operation Disk Budgets (M15)

Populated with exact PG17.12 measured values in `evidence/phase53-workflow-budgets.json` across all **15 required workflows**:
1. Idle workspace (1-minute tick + hidden dashboard tab)
2. Incoming message
3. AI response
4. CRM lead creation
5. Appointment booking
6. Order creation
7. Automation execution
8. Workforce task
9. Autopilot cycle
10. Connect tool invocation
11. Knowledge ingestion (new document)
12. Knowledge update (unchanged vs changed document)
13. Dashboard initialization
14. Analytics refresh
15. Background maintenance (retention batch)

Each row tracks: successful ops, DB requests, SQL statements, transactions, rows read/written, shared blocks hit/read/dirtied, temp bytes, WAL bytes, persistent growth bytes, local latency, and correctness parity. Idle overhead is separated from active workload overhead.

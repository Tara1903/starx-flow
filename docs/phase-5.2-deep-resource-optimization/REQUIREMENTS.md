# Boundaries

₹0 additional spend. Local changes and bounded read-only production diagnostics only. Preserve RLS, authorization, quotas, approvals, leases, idempotency, privacy, recovery and audit integrity. No live provider tests, customer communications, payments, Meta activation, data mutation, infrastructure changes, statistics resets, branch integration or release. Keep docs/audit immutable. Require separate owner approval for every production action beyond diagnostics.

Targets under equivalent load include idle dispatch 90–95%, unnecessary SQL 70–90%, unchanged writes 95–100%, attributable temporary IO ≥90% where feasible, unnecessary WAL 50–80%, idle requests 70–90% and confirmed duplicate inference 50–80%. Require zero critical or high findings, exposure, unauthorized writes, lost events, duplicate effects or critical regressions. Physical IO requires provider evidence.

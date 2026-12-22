---
name: starx-workforce
description: Draft AI employees, create bounded multi-agent teams, enqueue approved DAG runs, and monitor durable executions in StarX Flow.
---
1. Call `list_ai_employees` and `list_agent_teams` to avoid duplicates.
2. Use `generate_ai_employee` or `generate_automation` (preview-only, `autoActivated: false`).
3. Present generated capabilities and limits before asking the user to approve activation inside StarX Flow.
4. For approved runs, call `run_approved_workflow` with an `idempotencyKey` and poll `get_execution_status`.

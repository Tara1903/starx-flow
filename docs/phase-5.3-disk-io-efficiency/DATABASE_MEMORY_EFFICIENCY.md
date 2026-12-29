# Database Memory Efficiency (M11)

- **Historical indicators (unobservable active swap IO):** RAM 56–68%, commit ~1.47 GB, connections 15/60. Allocated swap / commit does not establish active swapping.
- **Avoidable memory & connection pressure addressed:**
  1. `analytics/summary` unbounded table downloads (`leads`, `orders`, `crm_deals`, `tasks`, `workflows`) replaced by single-trip SQL aggregate RPC (`get_workspace_analytics_summary`).
  2. `presence` `SELECT *, leads(*), messages(*)` replaced by narrow `id, user_id, organization_id` lookup + hidden-tab pause.
  3. `sxieWorker` avoids scanning inactive/empty workspaces every 15m.
  4. `get_scheduler_due_subsystems` avoids waking serverless invocations (`pg_net` + Vercel cold-start + PostgREST connection fan-out) when zero work exists.
  5. Existing Phase 6 single-flight auth hydration + bounded Realtime backoff (`6/120s`) retained.
- **No global PostgreSQL memory setting changes** (`work_mem`, `shared_buffers`, etc. untouched).

# Phase 5.3 Release Runbook (M27 Gate — Do NOT Execute Without Owner Approval)

## 1. Authorized Additive Migration Allowlist (Not Applied to Prod)

Hosted ledger baseline: **`80`**.

| Order | Migration | SHA-256 | Notes |
|---|---|---|---|
| 1 | `20261225010000_phase522_scheduler_retention.sql` | `16D4E2FBDEB80AA72A6F8840DA693FDD2665B96EAA0D77388B3CA42640E89D16` *(disk bytes)* | Phase 5.2.2 (retained unchanged; LF hash in Phase 5.2.2 freeze `F92B643FAA5C0916BFBD594093846E640EDCD20BB6489804C0B0A8E7A03438A9`) |
| 2 | `20261225020000_phase522_execution_log_scope.sql` | `7991B56ECF315B76477E1B9A3D8B8FCADB658CBFD98890216D46152D8F8E80A0` *(disk bytes)* | Phase 5.2.2 (retained unchanged; re-verify hash on target checkout before apply) |
| 3 | `20261225030000_phase53_connected_channels_org_scope.sql` | `65BCB32C7C142DA54434D7F06948896F69FEF854D0F68BDE39167270FDCC1C49` | Nullable `organization_id` + partial unique index |
| 4 | `20261225040000_phase53_disk_io_optimizations.sql` | `D36F6026651F766ABB1AE25133EC77FDD1D6DE4621C2331539F64B24864AEC03` | `SET LOCAL lock_timeout = '5s'`, 3 partial indexes, 5 `service_role`-only RPCs |

> [!WARNING]
> If `scheduler_dispatch_receipts` or `conversation_presence` exceed ~100k rows in production before rollout, execute the three `CREATE INDEX` statements with `CREATE INDEX CONCURRENTLY IF NOT EXISTS ...` outside a transaction block first, then apply the migration.

## 2. Optional Owner-Authorized Duplicate Index Cleanup (Deferred — NOT in `20261225040000`)

Real PG 17.12 `pg_index` audit identified **12 exact duplicate indexes** (`0` references in `src/` or `tests/`). Require explicit owner approval before running outside a transaction:

```sql
DROP INDEX CONCURRENTLY IF EXISTS public.idx_channel_identities_lookup;
DROP INDEX CONCURRENTLY IF EXISTS public.idx_crm_sequence_email_deliveries_provider;
DROP INDEX CONCURRENTLY IF EXISTS public.idx_channel_windows_lookup;
DROP INDEX CONCURRENTLY IF EXISTS public.idx_invoices_polar_order;
DROP INDEX CONCURRENTLY IF EXISTS public.idx_leads_organization_id;
DROP INDEX CONCURRENTLY IF EXISTS public.idx_platform_config_versions_entry;
DROP INDEX CONCURRENTLY IF EXISTS public.idx_prompt_versions_def;
DROP INDEX CONCURRENTLY IF EXISTS public.idx_polar_webhook_events_lookup;
DROP INDEX CONCURRENTLY IF EXISTS public.idx_provider_webhooks_lookup;
DROP INDEX CONCURRENTLY IF EXISTS public.idx_subscriptions_polar_sub;
DROP INDEX CONCURRENTLY IF EXISTS public.idx_web_versions_entry;
DROP INDEX CONCURRENTLY IF EXISTS public.idx_wf_agent_versions_agent;
```

## 3. Rollback Compatibility

- `20261225040000` is strictly additive and backward-compatible with pre-5.3 app code.
- App code gracefully handles `PGRST202`/`42883` for `upsert_conversation_presence_if_stale`, `prune_expired_conversation_presence`, and `get_workspace_analytics_summary`.
- To roll back scheduler gating alone, re-apply `get_scheduler_due_subsystems` from `20261223040000_phase51_scheduler_gate_and_retention.sql`.

## 4. Post-Release Observation Plan (24h–48h Read-Only)

1. Confirm `pg_cron` dispatches drop from ~`97`/day toward ~`25`/day when no Level-5 org / incident is active.
2. Confirm Tier A urgent latency remains `<= 60s`.
3. Track Supabase Disk IO balance, `pg_stat_database.temp_bytes` / `temp_files`, WAL bytes/day, and `pg_stat_statements` top readers to attribute the open `6.52–6.65 GiB/day` temp-IO incident.
4. Keep `SCHEDULER_RETENTION_ENABLED=false` until owner explicitly authorizes bounded retention drain.
5. Keep `NEXT_PUBLIC_ENABLE_VOICE_SIMULATION` unset/`false` (D-603).

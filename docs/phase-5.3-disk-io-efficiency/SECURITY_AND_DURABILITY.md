# Security and Durability (M18)

Every Phase 5.3 change preserves: authentication, authorization, RLS, tenant isolation, organization membership, workspace roles, entitlements (now fail-closed on invalid/empty UUIDs in production!), quotas, billing enforcement, approval gates, audit integrity, GDPR export/erasure, durable execution, idempotency, lease fencing, and recovery.

Specific Phase 5.3 invariants tested:
- Unchanged-document SHA-256 deduplication is **strictly tenant-scoped** (`organization_id`) — zero cross-tenant existence side channels.
- Ambiguous Meta mappings fail closed across **WhatsApp, Instagram (primary + `secondaryAccountIds`), and Messenger** (even when in-memory registries are populated).
- Customer `connected_channels` dual-write eliminated so Org B cannot clobber Org A for same-user multi-workspace accounts (`INTERNAL_PLATFORM_ORG_ID` support routes preserved).
- `get_workspace_analytics_summary` and `upsert_conversation_presence_if_stale` pin `SET search_path = ''`, revoke `PUBLIC, anon, authenticated`, and grant `service_role` only.
- `get_scheduler_due_subsystems` preserves immediate Tier A dispatch (`jobs`, `outbox`, `cms`) and never hides failed/overdue actions.
- Rust addon keeps strict TypeScript fallback and 4 MB payload guard; parity tested across `win32-x64-msvc` and `linux-x64-gnu`.
- Zero `UNLOGGED` authoritative tables, zero `fsync`/`WAL` weakening, zero global `work_mem` increase.

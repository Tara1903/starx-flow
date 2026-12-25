# 07 — Offline-First Sync & Outbox Protocol

## 1. Authoritative Source & Scoping
- **Server is authoritative.** Clients cache only records entitled to `(user_id, organization_id, role)`.
- Atomic workspace switching: abort active sync/realtime flows, clear/switch scoped repository handle, confirm membership before displaying or replaying.
- Encrypted sensitive local storage using OS-protected keys (no plaintext fallback for auth tokens or sensitive payloads); display explicit stale-data timestamps (`Synced 4m ago · Offline`).

## 2. Synchronization Model
- **Incremental pull:** Reuse `/api/mobile/v1/sync` (`sync_change_log` cursor `seq` pagination, max `100`/page) plus typed REST reconciliation when gaps/out-of-order events occur.
- **Realtime signal:** Supabase Realtime (`inbox_changes:${orgId}`, `execution_logs:${userId}:${orgId}`) treated purely as a **hint**, never a correctness guarantee; bounded progressive backoff (`1s → 2s → 5s → 10s → 30s → 60s` cap matching web Phase 6).
- **Tombstones & eviction:** Hard/soft delete propagation, bounded attachment quotas, LRU cache eviction, automatic purge on sign-out, account removal, or revoked workspace membership.

## 3. Mutation Outbox Allowlist & Conflict Rules
| Category | Offline Queue Allowed? | Conflict Policy |
|---|---|---|
| Inbox message **draft** (local) | Yes (labelled `Draft — local only`) | Local per `(org, convo, user)` |
| Outbound message send | Optional (idempotent `clientMutationId`, explicit `Queued` vs `Delivered`!) | Server authoritative; reject on expired Meta window / human takeover |
| Task / Lead status note updates | Yes (allowlisted in `/api/mobile/v1/sync` `upsert`) | Version/timestamp check; surface conflict UI on mismatch |
| Appointments create/reschedule | **Online-required default** (slot race protection) | Server exclusion constraint (`btree_gist`) authoritative |
| Payments / Checkout / Billing | **NEVER** (online-only) | Server / Creem authoritative |
| Destructive admin / Team / GDPR | **NEVER** (online-only) | Server authoritative |
| High-risk AI / Workforce / Autopilot approvals | **NEVER** (online-only, nonce + expiry) | Server authoritative |

- Outbox states: `queued` → `sending` → `sent` / `failed` / `conflicted` / `rejected`. Bounded exponential backoff with jitter, dead-letter queue with visible retry/discard, crash/process-kill survival, deduplicated via persisted idempotency keys.

## 4. Fault Test Scenarios (Required in M07 & M27)
Airplane mode toggle, mid-flight process kill, lost HTTP acknowledgment, duplicate/out-of-order Realtime events, membership revocation before replay, workspace switch during active sync, disk-full/corrupt DB recovery, clock skew, 429 `Retry-After`.

# Architecture Decisions — Phase 5.1 (Proposed, Awaiting M00 Approval)

## ADR-51-01 — Keep `₹0` Stack (No External Redis / Queues / Plan Upgrades)
- **Decision:** Solve resource exhaustion strictly using existing PostgreSQL 17.6, Supabase Free/existing tier, Vercel Hobby/existing tier, and GitHub Actions.
- **Rationale:** Owner expenditure ceiling is `₹0`. Live working set fits in RAM (`99.9989%` cache hit); problem is idle waste + `pg_net 0.20.0` bug, not lack of compute scale.

## ADR-51-02 — DB-Side Fast-Path Dispatch Gate + Cadence Tiering
- **Decision:** Add lightweight indexed `EXISTS` due-work checks inside `invoke_starx_receptionist_worker()` before Vault decryption, `net.http_post`, or `scheduler_dispatch_receipts` insertion. Split work into 3 cadence tiers:
  - **Tier A (`*/5` default, or `*/2` if owner prefers):** Due `receptionist_jobs`, due `workspace_event_outbox`, due/expiring `cms_publication_schedules`.
  - **Tier B (`15 min`):** `sxie` sweep/reconcile/insight evaluation, `autopilot` proactive tick, `meta_catalogs` due sync, stale AI turn reconciliation.
  - **Tier C (`24 h` daily window):** `purge_expired_intake_submissions`, `purge_expired_service_signing_keys`, `purge_old_service_key_audit_logs`, `cron.job_run_details` (retain 7d), `scheduler_dispatch_receipts` (retain 14d).
- **Trade-off:** Worst-case appointment reminder / retry delay moves from `60 s` to `5 min` under `*/5` (explicit owner sign-off required in M00!). `*/1` + DB gate avoids extra latency *only* if `cron.log_run = off` is permitted on Supabase (verify in M03).

## ADR-51-03 — Single Authoritative Scheduler + PQC Canary Separation
- **Decision:** Keep Supabase `pg_cron` as the sole operational trigger. Re-scope `.github/workflows/cron-process-jobs.yml` to `workflow_dispatch` + optional `1×/day` `?dry_run=1` PQC hybrid-signature canary. Evaluate removing redundant `vercel.json` `0 8 * * *` cron (or keeping solely as daily heartbeat).

## ADR-51-04 — Change-Detected Upserts for `workspace_insights` & Conditional `autopilot_scheduler_state` Lease
- **Decision:** Never bump `last_detected_at` or write a single-row lease when nothing changed or no eligible org exists. Use `IS DISTINCT FROM` guards + atomic `lease_expires_at` predicate in SQL.
- **Security/Durability:** Preserves overlap fencing and insight freshness for real changes.

## ADR-51-05 — Upgrade `pg_net` to `>= 0.20.3` (Owner-Gated Platform Patch)
- **Decision:** Request owner verification of Supabase Postgres minor patch / `ALTER EXTENSION pg_net UPDATE;` to resolve upstream `net._http_response` dead-tuple stats bug (`0.20.0` → `>= 0.20.3`). Keep `net` schema ACL hardening from `migration 010` intact.
- **Fallback (if upgrade unavailable on current patch):** Slim `/api/cron/process-jobs` response JSON (`854 B` → `< 100 B`) + DB fast-path gate cuts inserts from `1,440/day` to near-`0/day` when idle; evaluate `pg_net` TTL/cleanup only via officially documented Supabase paths (never touch internal `pg_net` tables recklessly).

## ADR-51-06 — Consolidated Single-RPC Connect Authorization (`SECURITY DEFINER`, `search_path = ''`)
- **Decision:** Collapse the 5–7 sequential HTTP hops in `authenticateConnectRequest()` (`authContext.ts` + `oauthServer.ts` + `enforceEntitlement.ts`) into 1 atomic PostgreSQL RPC that verifies token/key hash, revocation, expiry, audience metadata, active client/grant, org membership role, org status, entitlements (including `internal_business_entitlements` + billing parent), and atomic rate-limit admission.
- **Security Requirement:** Strictly preserve 12-way restrictive intersection, `service_role`-only `EXECUTE`, `SET search_path = ''`, zero secret logging, and fail-closed on malformed payloads. Separate security-auditor review + PG17 race/revocation tests required before rollout!

## ADR-51-07 — Evaluate Function Region Alignment (Owner-Approved Option, `₹0`)
- **Decision:** Document option to benchmark Vercel Function region alignment (`bom1` vs `hnd1` Tokyo alongside Supabase `ap-northeast-1`) after ADR-51-06 ships. Do **not** change region blindly before verifying impact on India-region SSR/dashboard UX.

## ADR-51-08 — Tenant-Filtered Coalesced Realtime + Visibility-Guarded Polling
- **Decision:** Filter `dashboardStore.ts` Realtime subscriptions by `organization_id=eq.<activeOrgId>`, debounce/coalesce rapid events (`>= 250ms`), increase visible fallback polling interval while Realtime is `SUBSCRIBED` (`6s` → `30s`), and add `document.visibilityState === 'visible'` guard on `ConversationThread.tsx` `20s` presence ping. Keep `WebChatWidget.tsx` & `widget.js` existing guards (optional idle backoff `15s → 45s`).

## ADR-51-09 — Do Not Add Speculative Indexes or Raise Global `work_mem`
- **Decision:** Zero blind indexes on tiny 1–3 page tables (`leads`, `conversations`, `meta_catalogs`, `autopilot_scheduler_state`). Zero global `work_mem` changes without OOM analysis across `max_connections = 60`.

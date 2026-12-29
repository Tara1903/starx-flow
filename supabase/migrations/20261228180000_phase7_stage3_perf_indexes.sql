-- =============================================================================
-- StarX Flow Phase 7, Stage 3 — Additive Performance Indexes (Local Tested Only)
-- =============================================================================
-- Targets exact Seq Scan & Sort findings verified via EXPLAIN ANALYZE on PG 17.12:
--   1. Q2_leads_recent_org: Seq Scan (leads) + Sort(created_at DESC)
--   2. Q4_approvals_pending_org: Seq Scan (autopilot_approvals) + Sort(created_at DESC)
--   3. Q5_device_revocation_lookup: Seq Scan (native_device_sessions) on hot auth path
--   4. Q6_leads_status_count_org: Seq Scan (leads) for dashboard status aggregates
--
-- Strictly additive, RLS-preserving, idempotent (`IF NOT EXISTS`), zero DDL drops.
-- Production/staging application requires explicit owner authorization.

CREATE INDEX IF NOT EXISTS idx_leads_org_created_desc
  ON public.leads (organization_id, created_at DESC)
  INCLUDE (name, email, status);

CREATE INDEX IF NOT EXISTS idx_leads_org_status
  ON public.leads (organization_id, status);

CREATE INDEX IF NOT EXISTS idx_autopilot_approvals_ws_pending_org_created
  ON public.autopilot_approvals (organization_id, created_at DESC)
  INCLUDE (capability_id, risk_class, expires_at)
  WHERE domain_scope = 'workspace' AND status = 'pending';

CREATE INDEX IF NOT EXISTS idx_native_device_sessions_user_device
  ON public.native_device_sessions (user_id, device_id)
  INCLUDE (platform, scope, organization_id, revoked_at);

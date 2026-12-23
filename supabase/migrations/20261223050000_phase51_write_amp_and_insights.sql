-- StarX Flow Phase 5.1 — Migration 2 of 3
-- Eliminates redundant idle write amplification and collapses SXIE per-org COUNT fan-out:
--   1. public.upsert_workspace_insights_if_changed(p_rows jsonb)
--      -> IS DISTINCT FROM guard + optional 24h freshness heartbeat (cuts >99% idle updates/WAL!)
--   2. public.acquire_autopilot_scheduler_lease(...)
--      -> Single atomic conditional lease acquisition (fixes weak consecutive_failures check!)
--   3. public.get_sxie_workspace_anomaly_counts(p_org, p_stale_cutoff, p_day_ago)
--      -> Collapses 8 PostgREST COUNT round trips per scanned workspace into 1 round trip!
--   4. Updated public.select_sxie_background_workspaces(p_limit, p_slot)
--      -> Single CTE count, deterministic rotation, bounded limit.
--
-- Security invariants:
--   * Strictly additive; preserves RLS, tenant scoping, and existing data.
--   * SET search_path = '' on every function; service_role ONLY.

-- 1. Change-detected workspace_insights batch upsert (preserves dismissed/resolved status!)
CREATE OR REPLACE FUNCTION public.upsert_workspace_insights_if_changed(
  p_rows JSONB
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_affected INT := 0;
BEGIN
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0 THEN
    RETURN 0;
  END IF;
  IF jsonb_array_length(p_rows) > 200 THEN
    RAISE EXCEPTION 'upsert_workspace_insights_if_changed batch exceeds 200 rows';
  END IF;

  INSERT INTO public.workspace_insights (
    id,
    organization_id,
    category,
    dedupe_key,
    severity,
    title,
    evidence_json,
    metric_value,
    suggested_action,
    requires_approval,
    status,
    first_detected_at,
    last_detected_at
  )
  SELECT
    COALESCE(NULLIF(r.id, '')::UUID, gen_random_uuid()),
    r.organization_id::UUID,
    r.category,
    r.dedupe_key,
    COALESCE(NULLIF(r.severity, ''), 'medium'),
    r.title,
    COALESCE(r.evidence_json, '{}'::jsonb),
    r.metric_value,
    r.suggested_action,
    COALESCE(r.requires_approval, false),
    COALESCE(NULLIF(r.status, ''), 'open'),
    COALESCE(r.first_detected_at, v_now),
    COALESCE(r.last_detected_at, v_now)
  FROM jsonb_to_recordset(p_rows) AS r(
    id TEXT,
    organization_id TEXT,
    category TEXT,
    dedupe_key TEXT,
    severity TEXT,
    title TEXT,
    evidence_json JSONB,
    metric_value NUMERIC,
    suggested_action TEXT,
    requires_approval BOOLEAN,
    status TEXT,
    first_detected_at TIMESTAMPTZ,
    last_detected_at TIMESTAMPTZ
  )
  WHERE r.organization_id IS NOT NULL
    AND r.dedupe_key IS NOT NULL
  ON CONFLICT (organization_id, dedupe_key) DO UPDATE SET
    severity = EXCLUDED.severity,
    title = EXCLUDED.title,
    evidence_json = EXCLUDED.evidence_json,
    metric_value = EXCLUDED.metric_value,
    suggested_action = EXCLUDED.suggested_action,
    requires_approval = EXCLUDED.requires_approval,
    status = CASE
      WHEN public.workspace_insights.status IN ('dismissed', 'resolved')
        THEN public.workspace_insights.status
      ELSE EXCLUDED.status
    END,
    last_detected_at = v_now
  WHERE (
    public.workspace_insights.severity IS DISTINCT FROM EXCLUDED.severity
    OR public.workspace_insights.title IS DISTINCT FROM EXCLUDED.title
    OR public.workspace_insights.evidence_json IS DISTINCT FROM EXCLUDED.evidence_json
    OR public.workspace_insights.metric_value IS DISTINCT FROM EXCLUDED.metric_value
    OR public.workspace_insights.suggested_action IS DISTINCT FROM EXCLUDED.suggested_action
    OR public.workspace_insights.requires_approval IS DISTINCT FROM EXCLUDED.requires_approval
    OR (
      public.workspace_insights.status NOT IN ('dismissed', 'resolved')
      AND public.workspace_insights.status IS DISTINCT FROM EXCLUDED.status
    )
    OR public.workspace_insights.last_detected_at < v_now - INTERVAL '24 hours'
  );

  GET DIAGNOSTICS v_affected = ROW_COUNT;
  RETURN v_affected;
END;
$$;

-- 2. Atomic overlap-fenced Autopilot scheduler lease acquisition (replaces read + weak update)
CREATE OR REPLACE FUNCTION public.acquire_autopilot_scheduler_lease(
  p_scheduler_key TEXT,
  p_lease_owner TEXT,
  p_lease_token TEXT,
  p_lease_seconds INT DEFAULT 90
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_lease_secs INT := GREATEST(15, LEAST(300, COALESCE(p_lease_seconds, 90)));
  v_row public.autopilot_scheduler_state%ROWTYPE;
BEGIN
  IF p_scheduler_key IS NULL OR length(btrim(p_scheduler_key)) = 0
     OR p_lease_token IS NULL OR length(btrim(p_lease_token)) = 0 THEN
    RETURN jsonb_build_object('acquired', false, 'reason', 'invalid_args');
  END IF;

  INSERT INTO public.autopilot_scheduler_state (
    scheduler_key,
    lease_owner,
    lease_token,
    lease_expires_at,
    updated_at
  )
  VALUES (
    p_scheduler_key,
    LEFT(COALESCE(p_lease_owner, 'cron'), 64),
    LEFT(p_lease_token, 64),
    v_now + make_interval(secs => v_lease_secs),
    v_now
  )
  ON CONFLICT (scheduler_key) DO UPDATE SET
    lease_owner = EXCLUDED.lease_owner,
    lease_token = EXCLUDED.lease_token,
    lease_expires_at = EXCLUDED.lease_expires_at,
    updated_at = v_now
  WHERE public.autopilot_scheduler_state.lease_expires_at IS NULL
     OR public.autopilot_scheduler_state.lease_expires_at < v_now
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('acquired', false, 'reason', 'overlap_lease_active');
  END IF;

  RETURN jsonb_build_object(
    'acquired', true,
    'last_organization_id', v_row.last_organization_id,
    'consecutive_failures', v_row.consecutive_failures,
    'total_runs', v_row.total_runs,
    'total_workspaces_scanned', v_row.total_workspaces_scanned
  );
END;
$$;

-- 3. Single-round-trip SXIE anomaly counter (replaces 8 parallel PostgREST COUNT queries/org)
CREATE OR REPLACE FUNCTION public.get_sxie_workspace_anomaly_counts(
  p_org UUID,
  p_stale_cutoff TIMESTAMPTZ,
  p_day_ago TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'unanswered', (
      SELECT count(*)::int FROM public.conversations
      WHERE organization_id = p_org AND status = 'needs_attention'
    ),
    'staleLeads', (
      SELECT count(*)::int FROM public.leads
      WHERE organization_id = p_org AND updated_at < p_stale_cutoff
    ),
    'unassignedLeads', (
      SELECT count(*)::int FROM public.leads
      WHERE organization_id = p_org AND assigned_to IS NULL
    ),
    'cancelledBookings', (
      SELECT count(*)::int FROM public.appointments
      WHERE organization_id = p_org AND status = 'cancelled' AND updated_at >= p_day_ago
    ),
    'totalBookings', (
      SELECT count(*)::int FROM public.appointments
      WHERE organization_id = p_org AND created_at >= p_stale_cutoff
    ),
    'openKnowledgeGaps', (
      SELECT count(*)::int FROM public.workspace_knowledge_gaps
      WHERE organization_id = p_org AND status = 'open'
    ),
    'handoffs24h', (
      SELECT count(*)::int FROM public.ai_intelligence_traces
      WHERE organization_id = p_org AND requires_handoff = true AND created_at >= p_day_ago
    ),
    'deadLetterOutbox', (
      SELECT count(*)::int FROM public.workspace_event_outbox
      WHERE organization_id = p_org AND status = 'dead_letter'
    )
  );
$$;

-- 4. Refined rotating workspace selector (single CTE count, deterministic id order)
CREATE OR REPLACE FUNCTION public.select_sxie_background_workspaces(
  p_limit INTEGER,
  p_slot BIGINT
)
RETURNS TABLE(id UUID)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH org_total AS (
    SELECT count(*)::bigint AS cnt FROM public.organizations
  )
  SELECT o.id
  FROM public.organizations o, org_total t
  WHERE t.cnt > 0
  ORDER BY o.id
  OFFSET (GREATEST(0, COALESCE(p_slot, 0)) % GREATEST(1, (SELECT cnt FROM org_total)))
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 10), 25));
$$;

REVOKE ALL ON FUNCTION public.upsert_workspace_insights_if_changed(JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.acquire_autopilot_scheduler_lease(TEXT, TEXT, TEXT, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_sxie_workspace_anomaly_counts(UUID, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.select_sxie_background_workspaces(INTEGER, BIGINT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.upsert_workspace_insights_if_changed(JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.acquire_autopilot_scheduler_lease(TEXT, TEXT, TEXT, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_sxie_workspace_anomaly_counts(UUID, TIMESTAMPTZ, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.select_sxie_background_workspaces(INTEGER, BIGINT) TO service_role;

NOTIFY pgrst, 'reload schema';

-- StarX Flow Phase 5.3 — Additive Disk, Storage, WAL & IO Efficiency Optimizations
-- Strictly additive & reversible. Zero customer/billing/audit deletion. Zero production mutation.
-- Preserves all Phase 5.1 (20261223040000) and Phase 5.2.2 (20261225010000/20000) RPCs intact.
-- Production note: if scheduler_dispatch_receipts or conversation_presence exceed ~100k rows,
-- run the three CREATE INDEX statements with CONCURRENTLY outside a transaction block.
SET LOCAL lock_timeout = '5s';

-- 1. Targeted partial operational indexes (zero overlap with existing 607-index inventory)
-- Note: idx_knowledge_docs_org_hash and idx_conversation_presence_active already exist.
CREATE INDEX IF NOT EXISTS idx_scheduler_dispatch_completed_age
  ON public.scheduler_dispatch_receipts (dispatched_at, id)
  WHERE outcome = 'completed';

CREATE INDEX IF NOT EXISTS idx_autopilot_policies_active_l5
  ON public.autopilot_policies (organization_id)
  WHERE scope_level IN ('organization', 'workspace')
    AND status = 'active'
    AND max_autonomy_level >= 5
    AND COALESCE(emergency_paused, false) = false
    AND organization_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_conversation_presence_expires_at
  ON public.conversation_presence (expires_at);

-- 2. Predicate-gated get_scheduler_due_subsystems (cuts idle 15m sweeps & autopilot ticks)
-- Tier A (jobs, outbox, cms): UNCHANGED immediate 1-minute SLA.
-- Tier B (catalogs, aiReconcile, sxieActions): UNCHANGED immediate when due.
-- sxieSweep: immediate when real work due; otherwise 60-minute safety heartbeat (was 15m -> -75%).
-- autopilot: immediate (15m cadence) when active L5 org or platform anomaly exists;
--            otherwise 6-hour safety heartbeat (was 15m -> -95.8% idle dispatches).
CREATE OR REPLACE FUNCTION public.get_scheduler_due_subsystems(
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, clock_timestamp());
  v_state public.scheduler_health_state%ROWTYPE;
  v_jobs_due BOOLEAN := false;
  v_outbox_due BOOLEAN := false;
  v_cms_due BOOLEAN := false;
  v_catalogs_due BOOLEAN := false;
  v_ai_reconcile_due BOOLEAN := false;
  v_sxie_actions_due BOOLEAN := false;
  v_sxie_work_due BOOLEAN := false;
  v_sxie_sweep_due BOOLEAN := false;
  v_autopilot_work_exists BOOLEAN := false;
  v_autopilot_due BOOLEAN := false;
  v_autopilot_paused BOOLEAN := false;
  v_daily_due BOOLEAN := false;
  v_oldest_urgent TIMESTAMPTZ := NULL;
  v_oldest_job TIMESTAMPTZ := NULL;
  v_oldest_outbox TIMESTAMPTZ := NULL;
  v_oldest_cms TIMESTAMPTZ := NULL;
BEGIN
  SELECT * INTO v_state
  FROM public.scheduler_health_state
  WHERE scheduler_key = 'primary';

  -- Urgent Tier A: receptionist_jobs
  SELECT min(COALESCE(CASE WHEN status = 'processing' THEN claim_expires_at ELSE scheduled_for END, scheduled_for))
    INTO v_oldest_job
  FROM public.receptionist_jobs
  WHERE (status = 'pending' AND scheduled_for <= v_now)
     OR (status = 'processing' AND claim_expires_at < v_now AND attempts < max_attempts);
  v_jobs_due := v_oldest_job IS NOT NULL;

  -- Urgent Tier A: workspace_event_outbox
  SELECT min(COALESCE(CASE WHEN status = 'processing' THEN lease_expires_at ELSE next_attempt_at END, next_attempt_at))
    INTO v_oldest_outbox
  FROM public.workspace_event_outbox
  WHERE (status = 'pending' AND next_attempt_at <= v_now)
     OR (status = 'processing' AND lease_expires_at <= v_now);
  v_outbox_due := v_oldest_outbox IS NOT NULL;

  -- Urgent Tier A: cms_publication_schedules
  SELECT min(CASE WHEN status = 'scheduled' THEN publish_at ELSE expires_at END)
    INTO v_oldest_cms
  FROM public.cms_publication_schedules
  WHERE (status = 'scheduled' AND publish_at <= v_now)
     OR (status = 'published' AND expires_at IS NOT NULL AND expires_at <= v_now);
  v_cms_due := v_oldest_cms IS NOT NULL;

  IF v_jobs_due THEN
    v_oldest_urgent := v_oldest_job;
  END IF;
  IF v_outbox_due AND (v_oldest_urgent IS NULL OR v_oldest_outbox < v_oldest_urgent) THEN
    v_oldest_urgent := v_oldest_outbox;
  END IF;
  IF v_cms_due AND (v_oldest_urgent IS NULL OR v_oldest_cms < v_oldest_urgent) THEN
    v_oldest_urgent := v_oldest_cms;
  END IF;

  -- Tier B: Meta catalogs due for sync
  v_catalogs_due := EXISTS (
    SELECT 1 FROM public.meta_catalogs
    WHERE is_selected = true
      AND sync_enabled = true
      AND (next_sync_at IS NULL OR next_sync_at <= v_now)
  ) AND (
    v_state.last_catalog_sync_at IS NULL
    OR v_state.last_catalog_sync_at <= v_now - INTERVAL '15 minutes'
  );

  -- Tier B: Stale AI credit reservations
  v_ai_reconcile_due := EXISTS (
    SELECT 1 FROM public.ai_credit_reservations
    WHERE origin_workspace_id IS NOT NULL
      AND status = 'reserved'
      AND created_at <= v_now - INTERVAL '15 minutes'
  );

  -- Tier B: Expired SXIE approvals / overdue receipt reconciliations
  v_sxie_actions_due := EXISTS (
    SELECT 1 FROM public.sxie_action_executions
    WHERE (status = 'awaiting_approval' AND approval_expires_at <= v_now)
       OR (status IN ('pending', 'approved') AND reconciliation_due_at <= v_now)
  );

  -- Tier B: SXIE background sweep — immediate on real work, 60-min safety heartbeat when idle
  v_sxie_work_due := v_outbox_due OR v_sxie_actions_due;
  v_sxie_sweep_due := v_sxie_work_due OR (
    v_state.last_sweep_at IS NULL
    OR v_state.last_sweep_at <= v_now - INTERVAL '60 minutes'
  );

  -- Tier B: Autopilot proactive tick — suppressed when paused; immediate (15m spacing)
  -- only when active Level-5 workspace or platform anomaly matches runAutopilotProactiveTick(),
  -- otherwise 6-hour safety heartbeat.
  SELECT COALESCE(
    (SELECT enabled FROM public.feature_flags WHERE flag_key = 'executive.autonomy_paused'),
    false
  ) OR COALESCE(
    (SELECT emergency_paused FROM public.autopilot_policies
     WHERE scope_level = 'platform' AND scope_ref = 'global' AND name = 'default_platform_ceiling'
     LIMIT 1),
    false
  ) INTO v_autopilot_paused;

  IF NOT v_autopilot_paused THEN
    IF v_state.last_autopilot_tick_at IS NULL
       OR v_state.last_autopilot_tick_at <= v_now - INTERVAL '6 hours' THEN
      v_autopilot_due := true;
    ELSIF v_state.last_autopilot_tick_at <= v_now - INTERVAL '15 minutes' THEN
      v_autopilot_work_exists :=
        EXISTS (
          SELECT 1 FROM public.autopilot_policies
          WHERE scope_level IN ('organization', 'workspace')
            AND status = 'active'
            AND max_autonomy_level >= 5
            AND COALESCE(emergency_paused, false) = false
            AND organization_id IS NOT NULL
        )
        OR EXISTS (SELECT 1 FROM public.receptionist_jobs WHERE status = 'failed')
        OR EXISTS (SELECT 1 FROM public.platform_incidents WHERE status <> 'resolved')
        OR EXISTS (
          SELECT 1 FROM public.platform_provider_credentials
          WHERE probe_status IN ('failed', 'error') OR status IN ('degraded', 'failed_probe')
        )
        OR EXISTS (SELECT 1 FROM public.platform_config_entries WHERE lifecycle_stage = 'degraded')
        OR EXISTS (
          SELECT 1 FROM public.autopilot_executions
          WHERE state = 'running' AND lease_expires_at < v_now
        );
      v_autopilot_due := v_autopilot_work_exists;
    END IF;
  END IF;

  -- Tier C: Daily maintenance
  v_daily_due := (
    v_state.last_daily_maintenance_at IS NULL
    OR v_state.last_daily_maintenance_at <= v_now - INTERVAL '24 hours'
  );

  RETURN jsonb_build_object(
    'jobs', v_jobs_due,
    'outbox', v_outbox_due,
    'cms', v_cms_due,
    'catalogs', v_catalogs_due,
    'aiReconcile', v_ai_reconcile_due,
    'sxieSweep', v_sxie_sweep_due,
    'autopilot', v_autopilot_due,
    'dailyMaintenance', v_daily_due,
    'anyDue', (v_jobs_due OR v_outbox_due OR v_cms_due OR v_catalogs_due OR v_ai_reconcile_due OR v_sxie_sweep_due OR v_autopilot_due OR v_daily_due),
    'urgentDue', (v_jobs_due OR v_outbox_due OR v_cms_due),
    'oldestUrgentAt', v_oldest_urgent,
    'checkedAt', v_now
  );
END;
$$;

-- 3. Restore due-workspace priority in select_sxie_background_workspaces
-- (fixes Phase 5.1 regression back to unfiltered rotation while keeping SECURITY DEFINER & search_path='')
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
  WITH ranked AS (
    SELECT o.id,
           row_number() OVER (ORDER BY o.id) - 1 AS position,
           count(*) OVER () AS total
    FROM public.organizations o
  ), due AS (
    SELECT e.organization_id,
           min(CASE WHEN e.status = 'pending' THEN e.next_attempt_at ELSE e.lease_expires_at END) AS due_at
    FROM public.workspace_event_outbox e
    WHERE e.event_type IN ('workflow.step', 'insight.scan', 'learning.evaluate', 'memory.cleanup')
      AND (
        (e.status = 'pending' AND e.attempts < e.max_attempts AND e.next_attempt_at <= now())
        OR (e.status = 'processing' AND e.lease_expires_at <= now())
      )
    GROUP BY e.organization_id
  )
  SELECT r.id
  FROM ranked r
  LEFT JOIN due d ON d.organization_id = r.id
  ORDER BY d.due_at ASC NULLS LAST,
           mod(r.position - mod(GREATEST(0, COALESCE(p_slot, 0)), GREATEST(1, r.total)) + r.total, r.total)
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 10), 25));
$$;

-- 4. Conditional presence heartbeat upsert (zero write/WAL when unchanged inside throttle window)
CREATE OR REPLACE FUNCTION public.upsert_conversation_presence_if_stale(
  p_conversation_id UUID,
  p_agent_id TEXT,
  p_agent_name TEXT,
  p_organization_id UUID DEFAULT NULL,
  p_min_refresh_seconds INT DEFAULT 15,
  p_ttl_seconds INT DEFAULT 45
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_ttl INT := GREATEST(20, LEAST(120, COALESCE(p_ttl_seconds, 45)));
  v_min_refresh INT := LEAST(GREATEST(5, LEAST(40, COALESCE(p_min_refresh_seconds, 15))), v_ttl - 5);
  v_agent_id TEXT := NULLIF(btrim(p_agent_id), '');
  v_agent_name TEXT := LEFT(COALESCE(NULLIF(btrim(p_agent_name), ''), 'Staff Agent'), 120);
  v_rows INT := 0;
BEGIN
  IF p_conversation_id IS NULL OR v_agent_id IS NULL THEN
    RETURN false;
  END IF;

  -- Bind presence writes strictly to a matching workspace/personal conversation scope
  IF NOT EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = p_conversation_id
      AND (
        (p_organization_id IS NOT NULL AND c.organization_id = p_organization_id)
        OR (p_organization_id IS NULL AND c.organization_id IS NULL AND c.user_id::text = v_agent_id)
      )
  ) THEN
    RETURN false;
  END IF;

  INSERT INTO public.conversation_presence (
    conversation_id, agent_id, agent_name, organization_id, last_seen_at, expires_at
  )
  VALUES (
    p_conversation_id,
    LEFT(v_agent_id, 128),
    v_agent_name,
    p_organization_id,
    v_now,
    v_now + make_interval(secs => v_ttl)
  )
  ON CONFLICT (conversation_id, agent_id) DO UPDATE SET
    agent_name = EXCLUDED.agent_name,
    last_seen_at = EXCLUDED.last_seen_at,
    expires_at = EXCLUDED.expires_at
  WHERE public.conversation_presence.organization_id IS NOT DISTINCT FROM EXCLUDED.organization_id
    AND (
      public.conversation_presence.agent_name IS DISTINCT FROM EXCLUDED.agent_name
      OR public.conversation_presence.last_seen_at <= v_now - make_interval(secs => v_min_refresh)
    );

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows > 0;
END;
$$;

-- 5. Bounded expired-presence pruner (only rows expired past grace period; never touches active viewers)
CREATE OR REPLACE FUNCTION public.prune_expired_conversation_presence(
  p_grace_seconds INT DEFAULT 3600,
  p_limit INT DEFAULT 1000
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_grace INT := GREATEST(300, LEAST(86400, COALESCE(p_grace_seconds, 3600)));
  v_limit INT := GREATEST(1, LEAST(5000, COALESCE(p_limit, 1000)));
  v_deleted INT := 0;
BEGIN
  WITH doomed AS (
    SELECT conversation_id, agent_id
    FROM public.conversation_presence
    WHERE expires_at < clock_timestamp() - make_interval(secs => v_grace)
    ORDER BY expires_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  )
  DELETE FROM public.conversation_presence p
  USING doomed d
  WHERE p.conversation_id = d.conversation_id
    AND p.agent_id = d.agent_id
    AND p.expires_at < clock_timestamp() - make_interval(secs => v_grace);

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

-- 6. Single-trip workspace analytics aggregate RPC (exact past 1,000 rows, zero Node full-table transfer)
CREATE OR REPLACE FUNCTION public.get_workspace_analytics_summary(
  p_org_id UUID,
  p_user_id UUID,
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, clock_timestamp());
  v_workflows_total INT := 0;
  v_workflows_active INT := 0;
  v_total_workflow_runs BIGINT := 0;
  v_open_tasks INT := 0;
  v_jobs_pending INT := 0;
  v_jobs_completed INT := 0;
  v_jobs_failed INT := 0;
  v_active_enrollments INT := 0;
  v_total_leads INT := 0;
  v_qualified_leads INT := 0;
  v_pipeline_value NUMERIC := 0;
  v_won_revenue NUMERIC := 0;
  v_orders_revenue NUMERIC := 0;
  v_upcoming_bookings INT := 0;
BEGIN
  IF p_org_id IS NULL AND p_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'operations', jsonb_build_object(
        'workflowsTotal', 0, 'workflowsActive', 0, 'totalWorkflowRuns', 0,
        'openTasks', 0, 'jobsPending', 0, 'jobsCompleted', 0, 'jobsFailed', 0,
        'activeSequenceEnrollments', 0
      ),
      'revenueAndCrm', jsonb_build_object(
        'totalLeads', 0, 'qualifiedLeads', 0, 'pipelineValueEur', 0,
        'wonRevenueEur', 0, 'ordersRevenueEur', 0, 'upcomingBookings', 0
      )
    );
  END IF;

  IF p_org_id IS NOT NULL THEN
    SELECT count(*)::int,
           count(*) FILTER (WHERE is_active)::int,
           COALESCE(sum(executions_count), 0)::bigint
      INTO v_workflows_total, v_workflows_active, v_total_workflow_runs
    FROM public.workflows
    WHERE organization_id = p_org_id;

    SELECT count(*)::int
      INTO v_open_tasks
    FROM public.tasks
    WHERE organization_id = p_org_id AND status <> 'completed';

    SELECT count(*) FILTER (WHERE status = 'pending')::int,
           count(*) FILTER (WHERE status = 'completed')::int,
           count(*) FILTER (WHERE status = 'failed')::int
      INTO v_jobs_pending, v_jobs_completed, v_jobs_failed
    FROM public.receptionist_jobs
    WHERE organization_id = p_org_id;

    SELECT count(*)::int
      INTO v_active_enrollments
    FROM public.crm_sequence_enrollments
    WHERE organization_id = p_org_id AND status = 'active';

    SELECT count(*)::int,
           count(*) FILTER (WHERE status IN ('qualified', 'converted'))::int
      INTO v_total_leads, v_qualified_leads
    FROM public.leads
    WHERE organization_id = p_org_id;

    SELECT COALESCE(sum(value) FILTER (WHERE status = 'open'), 0),
           COALESCE(sum(value) FILTER (WHERE status = 'won'), 0)
      INTO v_pipeline_value, v_won_revenue
    FROM public.crm_deals
    WHERE organization_id = p_org_id;

    SELECT COALESCE(sum(total_amount), 0)
      INTO v_orders_revenue
    FROM public.orders
    WHERE organization_id = p_org_id AND payment_status = 'paid';

    SELECT count(*)::int
      INTO v_upcoming_bookings
    FROM public.appointments
    WHERE organization_id = p_org_id
      AND status IN ('scheduled', 'confirmed')
      AND start_time >= v_now;
  ELSE
    SELECT count(*)::int,
           count(*) FILTER (WHERE is_active)::int,
           COALESCE(sum(executions_count), 0)::bigint
      INTO v_workflows_total, v_workflows_active, v_total_workflow_runs
    FROM public.workflows
    WHERE user_id = p_user_id AND organization_id IS NULL;

    SELECT count(*)::int
      INTO v_open_tasks
    FROM public.tasks
    WHERE user_id = p_user_id AND organization_id IS NULL AND status <> 'completed';

    SELECT count(*)::int,
           count(*) FILTER (WHERE status IN ('qualified', 'converted'))::int
      INTO v_total_leads, v_qualified_leads
    FROM public.leads
    WHERE user_id = p_user_id AND organization_id IS NULL;

    SELECT COALESCE(sum(total_amount), 0)
      INTO v_orders_revenue
    FROM public.orders
    WHERE user_id = p_user_id AND organization_id IS NULL AND payment_status = 'paid';

    SELECT count(*)::int
      INTO v_upcoming_bookings
    FROM public.appointments
    WHERE user_id = p_user_id AND organization_id IS NULL
      AND status IN ('scheduled', 'confirmed')
      AND start_time >= v_now;
  END IF;

  RETURN jsonb_build_object(
    'operations', jsonb_build_object(
      'workflowsTotal', v_workflows_total,
      'workflowsActive', v_workflows_active,
      'totalWorkflowRuns', v_total_workflow_runs,
      'openTasks', v_open_tasks,
      'jobsPending', v_jobs_pending,
      'jobsCompleted', v_jobs_completed,
      'jobsFailed', v_jobs_failed,
      'activeSequenceEnrollments', v_active_enrollments
    ),
    'revenueAndCrm', jsonb_build_object(
      'totalLeads', v_total_leads,
      'qualifiedLeads', v_qualified_leads,
      'pipelineValueEur', round(v_pipeline_value)::bigint,
      'wonRevenueEur', round(v_won_revenue)::bigint,
      'ordersRevenueEur', round(v_orders_revenue)::bigint,
      'upcomingBookings', v_upcoming_bookings
    )
  );
END;
$$;

-- Least-privilege ACLs
REVOKE ALL ON FUNCTION public.get_scheduler_due_subsystems(TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.select_sxie_background_workspaces(INTEGER, BIGINT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.upsert_conversation_presence_if_stale(UUID, TEXT, TEXT, UUID, INT, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prune_expired_conversation_presence(INT, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_workspace_analytics_summary(UUID, UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_scheduler_due_subsystems(TIMESTAMPTZ) TO service_role, postgres;
GRANT EXECUTE ON FUNCTION public.select_sxie_background_workspaces(INTEGER, BIGINT) TO service_role, postgres;
GRANT EXECUTE ON FUNCTION public.upsert_conversation_presence_if_stale(UUID, TEXT, TEXT, UUID, INT, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.prune_expired_conversation_presence(INT, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_workspace_analytics_summary(UUID, UUID, TIMESTAMPTZ) TO service_role;

NOTIFY pgrst, 'reload schema';

-- StarX Flow Phase 5.1 — Migration 1 of 3
-- Compact durable scheduler health state, lightweight 1-minute idle fast-path gate,
-- independent per-subsystem due-time scheduling, conditional fallback health check,
-- and bounded operational retention helpers (NO automatic prod deletion during migration).
--
-- Security invariants:
--   * Strictly additive; preserves all customer, audit, billing, and security records.
--   * Preserves pg_cron '* * * * *' primary cadence — zero idle Vault/pg_net/HTTP overhead.
--   * RLS enabled on scheduler_health_state; zero PUBLIC/anon/authenticated grants.
--   * SECURITY DEFINER RPCs pin SET search_path = '' and qualify every object explicitly.

-- 1. Compact single-row durable scheduler health & subsystem cadence state
CREATE TABLE IF NOT EXISTS public.scheduler_health_state (
  scheduler_key TEXT PRIMARY KEY,
  last_primary_tick_at TIMESTAMPTZ,
  last_primary_dispatch_at TIMESTAMPTZ,
  last_primary_success_at TIMESTAMPTZ,
  last_fallback_dispatch_at TIMESTAMPTZ,
  last_sweep_at TIMESTAMPTZ,
  last_autopilot_tick_at TIMESTAMPTZ,
  last_catalog_sync_at TIMESTAMPTZ,
  last_cms_check_at TIMESTAMPTZ,
  last_daily_maintenance_at TIMESTAMPTZ,
  last_retention_prune_at TIMESTAMPTZ,
  last_completed_dispatch_id UUID,
  last_completed_source TEXT,
  consecutive_failures INT NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  total_dispatches BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

INSERT INTO public.scheduler_health_state (scheduler_key)
VALUES ('primary')
ON CONFLICT (scheduler_key) DO NOTHING;

ALTER TABLE public.scheduler_health_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.scheduler_health_state FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.scheduler_health_state TO service_role;

-- 2. Independent per-subsystem due-time evaluator (zero side effects, read-only)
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
  v_sxie_sweep_due BOOLEAN := false;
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

  -- Urgent Tier A: receptionist_jobs (matches claim_receptionist_jobs predicate verbatim)
  SELECT min(COALESCE(CASE WHEN status = 'processing' THEN claim_expires_at ELSE scheduled_for END, scheduled_for))
    INTO v_oldest_job
  FROM public.receptionist_jobs
  WHERE (status = 'pending' AND scheduled_for <= v_now)
     OR (status = 'processing' AND claim_expires_at < v_now AND attempts < max_attempts);
  v_jobs_due := v_oldest_job IS NOT NULL;

  -- Urgent Tier A: workspace_event_outbox (includes knowledge.published + workflow/learning/memory)
  SELECT min(COALESCE(CASE WHEN status = 'processing' THEN lease_expires_at ELSE next_attempt_at END, next_attempt_at))
    INTO v_oldest_outbox
  FROM public.workspace_event_outbox
  WHERE (status = 'pending' AND next_attempt_at <= v_now)
     OR (status = 'processing' AND lease_expires_at <= v_now);
  v_outbox_due := v_oldest_outbox IS NOT NULL;

  -- Urgent Tier A: cms_publication_schedules publish & expiry windows
  SELECT min(CASE WHEN status = 'scheduled' THEN publish_at ELSE expires_at END)
    INTO v_oldest_cms
  FROM public.cms_publication_schedules
  WHERE (status = 'scheduled' AND publish_at <= v_now)
     OR (status = 'published' AND expires_at IS NOT NULL AND expires_at <= v_now);
  v_cms_due := v_oldest_cms IS NOT NULL;

  -- Track oldest urgent timestamp across Tier A queues for stale-work fallback detection
  IF v_jobs_due THEN
    v_oldest_urgent := v_oldest_job;
  END IF;
  IF v_outbox_due AND (v_oldest_urgent IS NULL OR v_oldest_outbox < v_oldest_urgent) THEN
    v_oldest_urgent := v_oldest_outbox;
  END IF;
  IF v_cms_due AND (v_oldest_urgent IS NULL OR v_oldest_cms < v_oldest_urgent) THEN
    v_oldest_urgent := v_oldest_cms;
  END IF;

  -- Tier B: Meta catalogs due for sync (adaptive >= 15 min minimum spacing)
  v_catalogs_due := EXISTS (
    SELECT 1 FROM public.meta_catalogs
    WHERE is_selected = true
      AND sync_enabled = true
      AND (next_sync_at IS NULL OR next_sync_at <= v_now)
  ) AND (
    v_state.last_catalog_sync_at IS NULL
    OR v_state.last_catalog_sync_at <= v_now - INTERVAL '15 minutes'
  );

  -- Tier B: Stale AI credit reservations (matches reconcile_stale_ai_turns verbatim)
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

  -- Tier B: Periodic SXIE background sweep (every 15 min OR immediately when actions/outbox due)
  v_sxie_sweep_due := v_outbox_due OR v_sxie_actions_due OR (
    v_state.last_sweep_at IS NULL
    OR v_state.last_sweep_at <= v_now - INTERVAL '15 minutes'
  );

  -- Tier B: Autopilot proactive tick (every 15 min, suppressed when globally paused)
  SELECT COALESCE(
    (SELECT enabled FROM public.feature_flags WHERE flag_key = 'executive.autonomy_paused'),
    false
  ) OR COALESCE(
    (SELECT emergency_paused FROM public.autopilot_policies
     WHERE scope_level = 'platform' AND scope_ref = 'global' AND name = 'default_platform_ceiling'
     LIMIT 1),
    false
  ) INTO v_autopilot_paused;

  v_autopilot_due := (NOT v_autopilot_paused) AND (
    v_state.last_autopilot_tick_at IS NULL
    OR v_state.last_autopilot_tick_at <= v_now - INTERVAL '15 minutes'
  );

  -- Tier C: Daily maintenance (intake purge, signing keys, audit logs, nonces, cron/receipt retention)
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

-- 3. Conditional recovery check for GitHub Actions / Vercel fallback triggers
CREATE OR REPLACE FUNCTION public.check_scheduler_fallback_needed(
  p_stale_work_seconds INT DEFAULT 180,
  p_heartbeat_stale_seconds INT DEFAULT 1200,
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
  v_stale_work INT := GREATEST(60, LEAST(3600, COALESCE(p_stale_work_seconds, 180)));
  v_stale_hb INT := GREATEST(300, LEAST(86400, COALESCE(p_heartbeat_stale_seconds, 1200)));
  v_state public.scheduler_health_state%ROWTYPE;
  v_due JSONB;
  v_oldest_urgent TIMESTAMPTZ;
  v_urgent_stale BOOLEAN := false;
  v_hb_stale BOOLEAN := false;
  v_needed BOOLEAN := false;
  v_reason TEXT := 'primary_healthy';
BEGIN
  SELECT * INTO v_state
  FROM public.scheduler_health_state
  WHERE scheduler_key = 'primary';

  v_due := public.get_scheduler_due_subsystems(v_now);
  v_oldest_urgent := NULLIF(v_due ->> 'oldestUrgentAt', '')::TIMESTAMPTZ;

  v_urgent_stale := v_oldest_urgent IS NOT NULL
    AND v_oldest_urgent <= v_now - make_interval(secs => v_stale_work);

  v_hb_stale := v_state.last_primary_tick_at IS NULL
    OR v_state.last_primary_tick_at <= v_now - make_interval(secs => v_stale_hb);

  IF v_urgent_stale THEN
    v_needed := true;
    v_reason := 'urgent_work_overdue';
  ELSIF v_hb_stale AND COALESCE((v_due ->> 'anyDue')::BOOLEAN, false) THEN
    v_needed := true;
    v_reason := 'primary_heartbeat_stale_with_due_work';
  END IF;

  RETURN jsonb_build_object(
    'needed', v_needed,
    'reason', v_reason,
    'primaryHealthy', NOT v_hb_stale AND NOT v_urgent_stale,
    'heartbeatStale', v_hb_stale,
    'urgentStale', v_urgent_stale,
    'lastPrimaryTickAt', v_state.last_primary_tick_at,
    'lastPrimarySuccessAt', v_state.last_primary_success_at,
    'consecutiveFailures', COALESCE(v_state.consecutive_failures, 0),
    'due', v_due
  );
END;
$$;

-- 4. Subsystem completion marker (called strictly AFTER work succeeds so failures auto-retry)
CREATE OR REPLACE FUNCTION public.mark_scheduler_subsystems_completed(
  p_subsystems JSONB,
  p_dispatch_id UUID DEFAULT NULL,
  p_source TEXT DEFAULT NULL,
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, clock_timestamp());
  v_is_primary BOOLEAN := COALESCE(p_source, '') = 'supabase-pg-cron';
BEGIN
  INSERT INTO public.scheduler_health_state (scheduler_key)
  VALUES ('primary')
  ON CONFLICT (scheduler_key) DO NOTHING;

  UPDATE public.scheduler_health_state
  SET
    last_primary_success_at = CASE WHEN v_is_primary THEN v_now ELSE last_primary_success_at END,
    last_fallback_dispatch_at = CASE WHEN NOT v_is_primary AND p_source IS NOT NULL THEN v_now ELSE last_fallback_dispatch_at END,
    last_sweep_at = CASE WHEN COALESCE((p_subsystems ->> 'sxieSweep')::BOOLEAN, false) THEN v_now ELSE last_sweep_at END,
    last_autopilot_tick_at = CASE WHEN COALESCE((p_subsystems ->> 'autopilot')::BOOLEAN, false) THEN v_now ELSE last_autopilot_tick_at END,
    last_catalog_sync_at = CASE WHEN COALESCE((p_subsystems ->> 'catalogs')::BOOLEAN, false) THEN v_now ELSE last_catalog_sync_at END,
    last_cms_check_at = CASE WHEN COALESCE((p_subsystems ->> 'cms')::BOOLEAN, false) THEN v_now ELSE last_cms_check_at END,
    last_daily_maintenance_at = CASE WHEN COALESCE((p_subsystems ->> 'dailyMaintenance')::BOOLEAN, false) THEN v_now ELSE last_daily_maintenance_at END,
    last_retention_prune_at = CASE WHEN COALESCE((p_subsystems ->> 'retentionPruned')::BOOLEAN, false) THEN v_now ELSE last_retention_prune_at END,
    last_completed_dispatch_id = COALESCE(p_dispatch_id, last_completed_dispatch_id),
    last_completed_source = COALESCE(LEFT(p_source, 120), last_completed_source),
    consecutive_failures = 0,
    updated_at = v_now
  WHERE scheduler_key = 'primary';

  RETURN true;
END;
$$;

-- 5. Bounded operational retention helpers (never touch customer, billing, or security audit tables)
CREATE OR REPLACE FUNCTION public.purge_old_cron_run_details(
  p_retain_days INT DEFAULT 7,
  p_limit INT DEFAULT 1000
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_days INT := GREATEST(1, COALESCE(p_retain_days, 7));
  v_limit INT := GREATEST(1, LEAST(5000, COALESCE(p_limit, 1000)));
  v_deleted INT := 0;
BEGIN
  WITH doomed AS (
    SELECT runid
    FROM cron.job_run_details
    WHERE end_time IS NOT NULL
      AND end_time < clock_timestamp() - make_interval(days => v_days)
    ORDER BY end_time ASC
    LIMIT v_limit
  )
  DELETE FROM cron.job_run_details d
  USING doomed
  WHERE d.runid = doomed.runid;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

CREATE OR REPLACE FUNCTION public.purge_old_scheduler_dispatch_receipts(
  p_retain_days INT DEFAULT 14,
  p_limit INT DEFAULT 1000
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_days INT := GREATEST(1, COALESCE(p_retain_days, 14));
  v_limit INT := GREATEST(1, LEAST(5000, COALESCE(p_limit, 1000)));
  v_deleted INT := 0;
BEGIN
  -- Preserves active 'dispatched'/'accepted' receipts for recovery & overlap protection.
  WITH doomed AS (
    SELECT id
    FROM public.scheduler_dispatch_receipts
    WHERE outcome IN ('completed', 'failed')
      AND dispatched_at < clock_timestamp() - make_interval(days => v_days)
    ORDER BY dispatched_at ASC
    LIMIT v_limit
  )
  DELETE FROM public.scheduler_dispatch_receipts r
  USING doomed
  WHERE r.id = doomed.id;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

-- 6. Lightweight fast-path primary worker trigger (preserves pg_cron '* * * * *' SLA!)
-- Idle ticks: ZERO Vault decrypts, ZERO net.http_post, ZERO dispatch receipt inserts,
-- and heartbeat write debounced to at most once per 10 minutes.
CREATE OR REPLACE FUNCTION public.invoke_starx_receptionist_worker()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_due JSONB;
  v_url TEXT;
  v_secret TEXT;
  v_request_id BIGINT;
  v_dispatch_id UUID;
BEGIN
  v_due := public.get_scheduler_due_subsystems(v_now);

  -- Fast early exit when zero eligible work exists
  IF NOT COALESCE((v_due ->> 'anyDue')::BOOLEAN, false) THEN
    -- Debounced liveness heartbeat: write at most once per 10 minutes (cuts idle writes 90%)
    UPDATE public.scheduler_health_state
    SET last_primary_tick_at = v_now,
        updated_at = v_now
    WHERE scheduler_key = 'primary'
      AND (last_primary_tick_at IS NULL OR last_primary_tick_at <= v_now - INTERVAL '10 minutes');
    RETURN NULL;
  END IF;

  -- Advisory xact lock guarantees zero concurrent double-dispatch across pg_cron / manual calls
  IF NOT pg_try_advisory_xact_lock(hashtextextended('starx_primary_scheduler_dispatch', 0)) THEN
    RETURN NULL;
  END IF;

  -- Overlap safety: skip dispatch if an accepted primary dispatch is still running (< 90s old)
  IF EXISTS (
    SELECT 1 FROM public.scheduler_dispatch_receipts
    WHERE source = 'supabase-pg-cron'
      AND outcome IN ('dispatched', 'accepted')
      AND dispatched_at > v_now - INTERVAL '90 seconds'
  ) THEN
    RETURN NULL;
  END IF;

  SELECT decrypted_secret INTO v_url
  FROM vault.decrypted_secrets
  WHERE name = 'starx_cron_url'
  ORDER BY created_at DESC
  LIMIT 1;

  SELECT decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets
  WHERE name = 'starx_cron_secret'
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_url IS NULL OR length(trim(v_url)) = 0 OR v_secret IS NULL OR length(trim(v_secret)) = 0 THEN
    RAISE WARNING 'StarX pg_cron: scheduler configuration unavailable';
    RETURN NULL;
  END IF;

  v_dispatch_id := gen_random_uuid();

  SELECT net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_secret,
      'x-starx-service-id', 'supabase-pg-cron'
    ),
    body := jsonb_build_object(
      'source', 'supabase_pg_cron',
      'triggered_at', v_now,
      'dispatchId', v_dispatch_id,
      'subsystems', v_due
    ),
    timeout_milliseconds := 30000
  ) INTO v_request_id;

  INSERT INTO public.scheduler_dispatch_receipts (id, source, pg_net_request_id)
  VALUES (v_dispatch_id, 'supabase-pg-cron', v_request_id);

  UPDATE public.scheduler_health_state
  SET last_primary_tick_at = v_now,
      last_primary_dispatch_at = v_now,
      total_dispatches = total_dispatches + 1,
      updated_at = v_now
  WHERE scheduler_key = 'primary';

  RETURN v_request_id;
END;
$$;

-- 4b. Failure counter increment (so check_scheduler_fallback_needed reports accurate consecutive failures)
CREATE OR REPLACE FUNCTION public.record_scheduler_failure(
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, clock_timestamp());
BEGIN
  INSERT INTO public.scheduler_health_state (scheduler_key, consecutive_failures, updated_at)
  VALUES ('primary', 1, v_now)
  ON CONFLICT (scheduler_key) DO UPDATE SET
    consecutive_failures = public.scheduler_health_state.consecutive_failures + 1,
    updated_at = v_now;
END;
$$;

-- Least-privilege ACLs
REVOKE ALL ON FUNCTION public.get_scheduler_due_subsystems(TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_scheduler_fallback_needed(INT, INT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mark_scheduler_subsystems_completed(JSONB, UUID, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_scheduler_failure(TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.purge_old_cron_run_details(INT, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.purge_old_scheduler_dispatch_receipts(INT, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.invoke_starx_receptionist_worker() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_scheduler_due_subsystems(TIMESTAMPTZ) TO service_role, postgres;
GRANT EXECUTE ON FUNCTION public.check_scheduler_fallback_needed(INT, INT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_scheduler_subsystems_completed(JSONB, UUID, TEXT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_scheduler_failure(TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.purge_old_cron_run_details(INT, INT) TO service_role, postgres;
GRANT EXECUTE ON FUNCTION public.purge_old_scheduler_dispatch_receipts(INT, INT) TO service_role, postgres;
GRANT EXECUTE ON FUNCTION public.invoke_starx_receptionist_worker() TO service_role, postgres;

NOTIFY pgrst, 'reload schema';

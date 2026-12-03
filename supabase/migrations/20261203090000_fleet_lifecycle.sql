-- Fleet runs keep the receptionist queue's wire statuses. Additional states and
-- attempt history belong only to agent_execution rows.
ALTER TABLE public.receptionist_jobs
  ADD COLUMN fleet_trigger text,
  ADD COLUMN fleet_scheduled_for timestamptz,
  ADD COLUMN fleet_started_at timestamptz,
  ADD COLUMN fleet_attempt_started_at timestamptz,
  ADD COLUMN fleet_cancel_requested_at timestamptz,
  ADD COLUMN fleet_cancel_requested_by uuid,
  ADD COLUMN fleet_retry_of uuid,
  ADD COLUMN fleet_outcome text,
  ADD COLUMN fleet_result jsonb,
  ADD COLUMN fleet_attempt_history jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN fleet_approval_status text,
  ADD COLUMN fleet_approval_expires_at timestamptz,
  ADD COLUMN fleet_approval_decided_at timestamptz,
  ADD COLUMN fleet_approval_decided_by uuid;

ALTER TABLE public.agents
  ADD COLUMN fleet_paused boolean NOT NULL DEFAULT false,
  ADD COLUMN fleet_schedule_time time,
  ADD COLUMN fleet_schedule_zone text,
  ADD COLUMN fleet_schedule_message text,
  ADD COLUMN fleet_schedule_actor uuid,
  ADD COLUMN fleet_next_run_at timestamptz;

CREATE TABLE public.fleet_emergency_stops (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  scope text NOT NULL,
  stopped_at timestamptz NOT NULL,
  stopped_by uuid NOT NULL,
  cleared_at timestamptz,
  cleared_by uuid,
  PRIMARY KEY (organization_id, scope)
);

ALTER TABLE public.fleet_emergency_stops ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fleet_emergency_stops FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fleet_emergency_stops TO service_role;

CREATE INDEX fleet_recurring_due ON public.agents (fleet_next_run_at, id)
  WHERE is_active AND NOT fleet_paused AND fleet_next_run_at IS NOT NULL;
CREATE INDEX fleet_history ON public.receptionist_jobs (organization_id, created_at DESC, id)
  WHERE job_type = 'agent_execution';
CREATE INDEX fleet_active_by_agent ON public.receptionist_jobs (organization_id, target_id, status)
  WHERE job_type = 'agent_execution' AND status IN ('pending', 'processing');

DROP POLICY IF EXISTS receptionist_jobs_staff_read ON public.receptionist_jobs;
CREATE POLICY receptionist_jobs_staff_read ON public.receptionist_jobs
  FOR SELECT TO authenticated USING (
    job_type <> 'agent_execution' AND organization_id IN (SELECT public.auth_user_org_ids())
  );

-- Existing mobile clients still use PostgREST to enable/disable agents.
-- Restrictive policies preserve that contract for workspace administrators.
CREATE POLICY fleet_agent_admin_insert ON public.agents AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (organization_id IS NULL OR EXISTS (
    SELECT 1 FROM public.organization_members m WHERE m.organization_id = agents.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.role IN ('admin', 'owner')
  ));
CREATE POLICY fleet_agent_admin_update ON public.agents AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (organization_id IS NULL OR EXISTS (
    SELECT 1 FROM public.organization_members m WHERE m.organization_id = agents.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.role IN ('admin', 'owner')
  )) WITH CHECK (organization_id IS NULL OR EXISTS (
    SELECT 1 FROM public.organization_members m WHERE m.organization_id = agents.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.role IN ('admin', 'owner')
  ));
CREATE POLICY fleet_agent_admin_delete ON public.agents AS RESTRICTIVE FOR DELETE TO authenticated
  USING (organization_id IS NULL OR EXISTS (
    SELECT 1 FROM public.organization_members m WHERE m.organization_id = agents.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.role IN ('admin', 'owner')
  ));

-- Fleet configuration is updated through the scoped server operation. Existing
-- authenticated agent writes may continue to set legacy fields.
CREATE FUNCTION public.protect_fleet_config() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.fleet_paused OR NEW.fleet_schedule_time IS NOT NULL OR NEW.fleet_schedule_zone IS NOT NULL
        OR NEW.fleet_schedule_message IS NOT NULL OR NEW.fleet_schedule_actor IS NOT NULL
        OR NEW.fleet_next_run_at IS NOT NULL THEN
        RAISE insufficient_privilege USING MESSAGE = 'Fleet configuration requires the server API';
      END IF;
    ELSIF (NEW.organization_id, NEW.fleet_paused, NEW.fleet_schedule_time, NEW.fleet_schedule_zone,
      NEW.fleet_schedule_message, NEW.fleet_schedule_actor, NEW.fleet_next_run_at)
      IS DISTINCT FROM (OLD.organization_id, OLD.fleet_paused, OLD.fleet_schedule_time, OLD.fleet_schedule_zone,
      OLD.fleet_schedule_message, OLD.fleet_schedule_actor, OLD.fleet_next_run_at) THEN
      RAISE insufficient_privilege USING MESSAGE = 'Fleet configuration requires the server API';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER protect_fleet_config BEFORE INSERT OR UPDATE ON public.agents
  FOR EACH ROW EXECUTE FUNCTION public.protect_fleet_config();

CREATE FUNCTION public.fleet_can_manage(p_organization_id uuid, p_actor_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members
    WHERE organization_id = p_organization_id AND user_id = p_actor_id AND role IN ('owner', 'admin'));
$$;

CREATE FUNCTION public.fleet_is_stopped(p_organization_id uuid, p_agent_id text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.fleet_emergency_stops
    WHERE organization_id = p_organization_id AND scope IN ('workspace', p_agent_id) AND cleared_at IS NULL);
$$;

CREATE FUNCTION public.next_fleet_schedule(p_time time, p_zone text, p_after timestamptz) RETURNS timestamptz
LANGUAGE sql STABLE STRICT SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN candidate > p_after THEN candidate ELSE (local_date + 1 + p_time) AT TIME ZONE p_zone END
  FROM (SELECT (p_after AT TIME ZONE p_zone)::date AS local_date) d
  CROSS JOIN LATERAL (SELECT (local_date + p_time) AT TIME ZONE p_zone AS candidate) c;
$$;

-- Fence all Fleet admission, claiming and operator controls per workspace.
CREATE FUNCTION public.fleet_lock_key(p_organization_id uuid) RETURNS bigint
LANGUAGE sql IMMUTABLE STRICT SET search_path = public, pg_temp AS $$
  SELECT hashtextextended('fleet:' || p_organization_id::text, 0);
$$;

CREATE FUNCTION public.cancel_fleet_scope(p_org uuid, p_agent uuid, p_actor uuid) RETURNS void
LANGUAGE sql SET search_path = public, pg_temp AS $$
  UPDATE public.receptionist_jobs SET
    fleet_cancel_requested_at = coalesce(fleet_cancel_requested_at, clock_timestamp()),
    fleet_cancel_requested_by = coalesce(fleet_cancel_requested_by, p_actor),
    fleet_approval_status = CASE WHEN fleet_approval_status = 'pending' THEN 'cancelled' ELSE fleet_approval_status END,
    status = CASE WHEN status = 'pending' THEN 'cancelled' ELSE status END,
    completed_at = CASE WHEN status = 'pending' THEN clock_timestamp() ELSE completed_at END,
    updated_at = clock_timestamp()
  WHERE organization_id = p_org AND job_type = 'agent_execution' AND status IN ('pending', 'processing')
    AND (p_agent IS NULL OR target_id = p_agent::text);
$$;

CREATE FUNCTION public.cancel_inactive_fleet_agent() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF OLD.organization_id IS NOT NULL AND (TG_OP = 'DELETE' OR OLD.organization_id IS DISTINCT FROM NEW.organization_id
    OR (OLD.is_active AND NOT NEW.is_active)) THEN
    PERFORM public.cancel_fleet_scope(OLD.organization_id, OLD.id, auth.uid());
  END IF;
  RETURN NULL;
END;
$$;
CREATE TRIGGER cancel_inactive_fleet_agent AFTER UPDATE OF is_active, organization_id OR DELETE ON public.agents
  FOR EACH ROW EXECUTE FUNCTION public.cancel_inactive_fleet_agent();

CREATE FUNCTION public.configure_fleet_agent(
  p_organization_id uuid, p_actor_id uuid, p_agent_id uuid, p_status text DEFAULT NULL,
  p_change_schedule boolean DEFAULT false, p_schedule_time time DEFAULT NULL,
  p_time_zone text DEFAULT NULL, p_message text DEFAULT NULL
) RETURNS text LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  agent public.agents%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(public.fleet_lock_key(p_organization_id));
  IF NOT public.fleet_can_manage(p_organization_id, p_actor_id) THEN RETURN 'forbidden'; END IF;
  IF p_status IS NOT NULL AND p_status NOT IN ('paused', 'enabled', 'disabled') THEN RETURN 'invalid'; END IF;
  IF p_change_schedule AND p_schedule_time IS NOT NULL AND (
    p_schedule_time >= time '24:00' OR p_time_zone IS NULL OR p_message IS NULL
    OR length(btrim(p_message)) NOT BETWEEN 1 AND 4000
    OR NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_time_zone)
  ) THEN RETURN 'invalid'; END IF;
  SELECT * INTO agent FROM public.agents WHERE id = p_agent_id AND organization_id = p_organization_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF (p_status = 'enabled' OR (p_change_schedule AND p_schedule_time IS NOT NULL))
    AND public.fleet_is_stopped(p_organization_id, p_agent_id::text) THEN RETURN 'stopped'; END IF;
  IF p_status = 'paused' AND NOT agent.is_active THEN RETURN 'inactive'; END IF;
  IF p_change_schedule THEN
    agent.fleet_schedule_time := p_schedule_time;
    agent.fleet_schedule_zone := CASE WHEN p_schedule_time IS NOT NULL THEN p_time_zone END;
    agent.fleet_schedule_message := CASE WHEN p_schedule_time IS NOT NULL THEN btrim(p_message) END;
    agent.fleet_schedule_actor := CASE WHEN p_schedule_time IS NOT NULL THEN p_actor_id END;
  END IF;
  UPDATE public.agents SET
    is_active = coalesce(p_status <> 'disabled', agent.is_active),
    fleet_paused = coalesce(p_status = 'paused', agent.fleet_paused),
    fleet_schedule_time = agent.fleet_schedule_time,
    fleet_schedule_zone = agent.fleet_schedule_zone,
    fleet_schedule_message = agent.fleet_schedule_message,
    fleet_schedule_actor = agent.fleet_schedule_actor,
    fleet_next_run_at = public.next_fleet_schedule(agent.fleet_schedule_time, agent.fleet_schedule_zone, clock_timestamp()),
    updated_at = clock_timestamp()
  WHERE id = p_agent_id AND organization_id = p_organization_id;
  IF p_status = 'paused' OR p_change_schedule THEN
    UPDATE public.receptionist_jobs SET status = 'cancelled', fleet_cancel_requested_at = clock_timestamp(),
      fleet_cancel_requested_by = p_actor_id, completed_at = clock_timestamp(), updated_at = clock_timestamp()
    WHERE organization_id = p_organization_id AND job_type = 'agent_execution' AND target_id = p_agent_id::text
      AND status = 'pending' AND fleet_trigger = 'recurring' AND fleet_approval_status IS DISTINCT FROM 'pending';
  END IF;
  RETURN 'ok';
END;
$$;

CREATE FUNCTION public.enqueue_fleet_execution(
  p_organization_id uuid, p_agent_id uuid, p_actor_id uuid, p_message text, p_scheduled_for timestamptz,
  p_idempotency_key text, p_expected_plan text, p_workflow_limit integer,
  p_occurrence timestamptz DEFAULT NULL, p_retry_of uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  agent public.agents%ROWTYPE;
  job public.receptionist_jobs%ROWTYPE;
  prior public.receptionist_jobs%ROWTYPE;
  v_now timestamptz := clock_timestamp();
  v_month timestamptz := date_trunc('month', v_now AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  v_plan text;
  v_key text;
  v_trigger text;
BEGIN
  PERFORM pg_advisory_xact_lock(public.fleet_lock_key(p_organization_id));
  SELECT * INTO agent FROM public.agents WHERE id = p_agent_id AND organization_id = p_organization_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('code', 'not_found'); END IF;
  IF p_occurrence IS NOT NULL THEN
    IF NOT agent.is_active OR agent.fleet_paused OR public.fleet_is_stopped(p_organization_id, p_agent_id::text)
      OR agent.fleet_next_run_at IS DISTINCT FROM p_occurrence OR p_occurrence > v_now THEN
      RETURN jsonb_build_object('code', 'not_due');
    END IF;
    -- One local occurrence may run up to 15 minutes late. No catch-up bursts.
    UPDATE public.agents SET fleet_next_run_at = public.next_fleet_schedule(fleet_schedule_time, fleet_schedule_zone, v_now)
    WHERE id = p_agent_id AND organization_id = p_organization_id;
    IF p_occurrence < v_now - interval '15 minutes' THEN RETURN jsonb_build_object('code', 'missed'); END IF;
    IF p_actor_id IS DISTINCT FROM agent.fleet_schedule_actor THEN RETURN jsonb_build_object('code', 'forbidden'); END IF;
    p_message := agent.fleet_schedule_message;
    p_scheduled_for := p_occurrence;
    v_key := 'fleet:daily:' || p_agent_id || ':' || ((p_occurrence AT TIME ZONE agent.fleet_schedule_zone)::date)::text;
    v_trigger := 'recurring';
  ELSIF p_retry_of IS NOT NULL THEN
    SELECT * INTO prior FROM public.receptionist_jobs WHERE id = p_retry_of AND organization_id = p_organization_id
      AND target_id = p_agent_id::text AND job_type = 'agent_execution';
    IF NOT FOUND THEN RETURN jsonb_build_object('code', 'not_found'); END IF;
    IF prior.status <> 'failed' OR prior.fleet_outcome NOT IN ('retry', 'timed_out')
      OR prior.fleet_outcome IS NULL OR prior.fleet_retry_of IS NOT NULL THEN RETURN jsonb_build_object('code', 'invalid_state'); END IF;
    p_message := prior.payload ->> 'message';
    p_scheduled_for := v_now;
    v_key := 'fleet:retry:' || p_retry_of;
    v_trigger := 'retry';
  ELSE
    IF length(p_idempotency_key) NOT BETWEEN 8 AND 128 OR p_idempotency_key IS NULL
      OR p_scheduled_for IS NULL OR p_scheduled_for > v_now + interval '90 days' THEN
      RETURN jsonb_build_object('code', 'invalid');
    END IF;
    v_key := 'agent:' || p_idempotency_key;
    v_trigger := CASE WHEN p_scheduled_for > v_now THEN 'scheduled' ELSE 'manual' END;
  END IF;
  IF NOT public.fleet_can_manage(p_organization_id, p_actor_id) THEN RETURN jsonb_build_object('code', 'forbidden'); END IF;
  SELECT * INTO job FROM public.receptionist_jobs WHERE organization_id = p_organization_id AND idempotency_key = v_key;
  IF FOUND THEN
    IF job.job_type <> 'agent_execution' OR job.target_id <> p_agent_id::text OR job.recipient <> p_actor_id::text
      OR job.payload ->> 'message' IS DISTINCT FROM btrim(p_message) THEN RETURN jsonb_build_object('code', 'conflict'); END IF;
    RETURN jsonb_build_object('code', 'duplicate', 'id', job.id, 'status', job.status, 'scheduled_for', job.scheduled_for);
  END IF;
  IF public.fleet_is_stopped(p_organization_id, p_agent_id::text) THEN RETURN jsonb_build_object('code', 'stopped'); END IF;
  IF NOT agent.is_active OR agent.fleet_paused THEN RETURN jsonb_build_object('code', 'inactive'); END IF;
  IF p_message IS NULL OR length(btrim(p_message)) NOT BETWEEN 1 AND 4000
    OR p_workflow_limit IS NULL OR p_workflow_limit < -1 THEN RETURN jsonb_build_object('code', 'invalid'); END IF;
  SELECT plan INTO v_plan FROM public.organizations WHERE id = p_organization_id FOR SHARE;
  IF NOT FOUND OR v_plan IS DISTINCT FROM p_expected_plan THEN RETURN jsonb_build_object('code', 'workspace_changed'); END IF;
  IF p_occurrence IS NOT NULL AND EXISTS (SELECT 1 FROM public.receptionist_jobs WHERE organization_id = p_organization_id
    AND job_type = 'agent_execution' AND target_id = p_agent_id::text AND status IN ('pending', 'processing')) THEN
    RETURN jsonb_build_object('code', 'overlap');
  END IF;
  IF (SELECT count(*) FROM public.receptionist_jobs WHERE organization_id = p_organization_id
    AND job_type = 'agent_execution' AND status IN ('pending', 'processing')) >= 50 THEN
    RETURN jsonb_build_object('code', 'queue_full');
  END IF;
  IF p_workflow_limit >= 0 AND (SELECT coalesce(sum(quantity), 0) FROM public.usage_records
    WHERE organization_id = p_organization_id AND metric_type = 'workflow_executions'
      AND recorded_at >= v_month AND recorded_at < (v_month AT TIME ZONE 'UTC' + interval '1 month') AT TIME ZONE 'UTC') >= p_workflow_limit THEN
    RETURN jsonb_build_object('code', 'limit_reached');
  END IF;

  INSERT INTO public.receptionist_jobs (organization_id, job_type, target_id, channel, recipient, payload, scheduled_for,
    idempotency_key, max_attempts, fleet_trigger, fleet_scheduled_for, fleet_retry_of)
  VALUES (p_organization_id, 'agent_execution', p_agent_id::text, 'web', p_actor_id::text,
    jsonb_build_object('message', btrim(p_message), 'agentId', p_agent_id, 'requestedBy', p_actor_id),
    p_scheduled_for, v_key, 3, v_trigger, p_scheduled_for, p_retry_of)
  RETURNING * INTO job;
  PERFORM public.record_usage_event(p_actor_id, p_organization_id, 'workflow_executions', 1,
    encode(sha256(job.id::text::bytea), 'hex'));
  RETURN jsonb_build_object('code', 'queued', 'id', job.id, 'status', job.status, 'scheduled_for', job.scheduled_for);
END;
$$;

CREATE FUNCTION public.control_fleet_execution(
  p_organization_id uuid, p_actor_id uuid, p_action text, p_agent_id uuid DEFAULT NULL, p_job_id uuid DEFAULT NULL
) RETURNS text LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_scope text := coalesce(p_agent_id::text, 'workspace');
  job public.receptionist_jobs%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(public.fleet_lock_key(p_organization_id));
  IF NOT public.fleet_can_manage(p_organization_id, p_actor_id) THEN RETURN 'forbidden'; END IF;
  IF p_action IN ('stop', 'clear_stop') THEN
    IF p_agent_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.agents WHERE id = p_agent_id
      AND organization_id = p_organization_id) THEN RETURN 'not_found'; END IF;
    IF p_action = 'stop' THEN
      INSERT INTO public.fleet_emergency_stops (organization_id, scope, stopped_at, stopped_by)
      VALUES (p_organization_id, v_scope, v_now, p_actor_id)
      ON CONFLICT (organization_id, scope) DO UPDATE SET stopped_at = excluded.stopped_at, stopped_by = excluded.stopped_by,
        cleared_at = NULL, cleared_by = NULL WHERE fleet_emergency_stops.cleared_at IS NOT NULL;
      PERFORM public.cancel_fleet_scope(p_organization_id, p_agent_id, p_actor_id);
    ELSE
      UPDATE public.fleet_emergency_stops SET cleared_at = v_now, cleared_by = p_actor_id
      WHERE organization_id = p_organization_id AND scope = v_scope AND cleared_at IS NULL;
      IF FOUND THEN
        UPDATE public.agents SET fleet_next_run_at = public.next_fleet_schedule(fleet_schedule_time, fleet_schedule_zone, v_now)
        WHERE organization_id = p_organization_id AND fleet_schedule_time IS NOT NULL AND (p_agent_id IS NULL OR id = p_agent_id);
      END IF;
    END IF;
    RETURN 'ok';
  END IF;

  SELECT * INTO job FROM public.receptionist_jobs WHERE id = p_job_id AND organization_id = p_organization_id
    AND job_type = 'agent_execution' FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF p_action = 'cancel' THEN
    IF job.status = 'cancelled' THEN RETURN 'ok'; END IF;
    IF job.status NOT IN ('pending', 'processing') THEN RETURN 'invalid_state'; END IF;
    UPDATE public.receptionist_jobs SET
      fleet_cancel_requested_at = coalesce(fleet_cancel_requested_at, v_now),
      fleet_cancel_requested_by = coalesce(fleet_cancel_requested_by, p_actor_id),
      fleet_approval_status = CASE WHEN fleet_approval_status = 'pending' THEN 'cancelled' ELSE fleet_approval_status END,
      status = CASE WHEN status = 'pending' THEN 'cancelled' ELSE status END,
      completed_at = CASE WHEN status = 'pending' THEN v_now ELSE completed_at END,
      updated_at = v_now WHERE id = job.id;
    RETURN 'ok';
  END IF;
  IF p_action IN ('approve', 'reject') THEN
    IF job.status <> 'pending' OR job.fleet_approval_status IS DISTINCT FROM 'pending' THEN RETURN 'invalid_state'; END IF;
    IF job.fleet_approval_expires_at <= v_now THEN RETURN 'expired'; END IF;
    IF public.fleet_is_stopped(p_organization_id, job.target_id) THEN RETURN 'stopped'; END IF;
    UPDATE public.receptionist_jobs SET status = CASE WHEN p_action = 'approve' THEN 'completed' ELSE 'cancelled' END,
      fleet_approval_status = CASE WHEN p_action = 'approve' THEN 'approved' ELSE 'rejected' END,
      fleet_approval_decided_at = v_now, fleet_approval_decided_by = p_actor_id,
      completed_at = v_now, updated_at = v_now WHERE id = job.id;
    RETURN 'ok';
  END IF;
  RETURN 'invalid';
END;
$$;

CREATE FUNCTION public.fleet_execution_guard(p_job_id uuid, p_worker_id text) RETURNS text
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  job public.receptionist_jobs%ROWTYPE;
BEGIN
  SELECT * INTO job FROM public.receptionist_jobs WHERE id = p_job_id AND job_type = 'agent_execution'
    AND status = 'processing' AND worker_id = p_worker_id AND claim_expires_at > clock_timestamp();
  IF NOT FOUND THEN RETURN 'lost'; END IF;
  IF job.fleet_cancel_requested_at IS NOT NULL OR public.fleet_is_stopped(job.organization_id, job.target_id) THEN
    RETURN 'cancelled';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.agents WHERE id::text = job.target_id AND organization_id = job.organization_id AND is_active)
    OR NOT EXISTS (SELECT 1 FROM public.organization_members WHERE organization_id = job.organization_id
      AND user_id::text = job.recipient AND role IN ('admin', 'owner')) THEN RETURN 'invalid'; END IF;
  RETURN 'allowed';
END;
$$;

CREATE FUNCTION public.fleet_begin_execution(
  p_job_id uuid, p_worker_id text, p_expected_plan text, p_requests_limit integer, p_conversations_limit integer
) RETURNS text LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  job public.receptionist_jobs%ROWTYPE;
  v_owner uuid;
  v_status text;
  v_now timestamptz;
BEGIN
  SELECT * INTO job FROM public.receptionist_jobs WHERE id = p_job_id AND job_type = 'agent_execution';
  IF NOT FOUND THEN RETURN 'lost'; END IF;
  PERFORM pg_advisory_xact_lock(public.fleet_lock_key(job.organization_id));
  SELECT * INTO job FROM public.receptionist_jobs WHERE id = p_job_id FOR UPDATE;
  v_status := public.fleet_execution_guard(p_job_id, p_worker_id);
  IF v_status <> 'allowed' THEN RETURN v_status; END IF;
  IF job.fleet_attempt_started_at IS NOT NULL THEN RETURN 'lost'; END IF;
  SELECT user_id INTO v_owner FROM public.organization_members WHERE organization_id = job.organization_id
    AND role = 'owner' ORDER BY created_at, user_id LIMIT 1;
  IF NOT FOUND THEN RETURN 'workspace_changed'; END IF;
  v_status := public.admit_workspace_ai_turn(job.organization_id, v_owner, p_expected_plan, p_requests_limit, p_conversations_limit);
  IF v_status <> 'admitted' THEN RETURN v_status; END IF;
  v_now := clock_timestamp();
  UPDATE public.receptionist_jobs SET fleet_started_at = coalesce(fleet_started_at, v_now),
    fleet_attempt_started_at = v_now, updated_at = v_now WHERE id = p_job_id;
  RETURN 'allowed';
END;
$$;

CREATE FUNCTION public.settle_fleet_execution(
  p_job_id uuid, p_worker_id text, p_outcome text, p_error text, p_details jsonb
) RETURNS text LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  job public.receptionist_jobs%ROWTYPE;
  v_now timestamptz;
  v_guard text;
  v_status text;
  v_error text := left(p_error, 300);
BEGIN
  IF p_outcome IS NULL OR p_outcome NOT IN ('completed', 'retry', 'failed', 'timed_out', 'cancelled', 'awaiting_approval')
    OR octet_length(p_details::text) > 24000 THEN RETURN 'invalid'; END IF;
  SELECT * INTO job FROM public.receptionist_jobs WHERE id = p_job_id AND job_type = 'agent_execution';
  IF NOT FOUND THEN RETURN 'lost'; END IF;
  PERFORM pg_advisory_xact_lock(public.fleet_lock_key(job.organization_id));
  SELECT * INTO job FROM public.receptionist_jobs WHERE id = p_job_id FOR UPDATE;
  v_guard := public.fleet_execution_guard(p_job_id, p_worker_id);
  IF v_guard = 'lost' THEN RETURN 'lost'; END IF;
  IF v_guard = 'cancelled' THEN p_outcome := 'cancelled'; v_error := NULL; END IF;
  IF v_guard = 'invalid' THEN p_outcome := 'failed'; v_error := 'Agent or requester is no longer authorized.'; END IF;
  IF p_outcome IN ('completed', 'awaiting_approval') AND (job.fleet_attempt_started_at IS NULL
    OR coalesce(p_details ->> 'provider', '') NOT IN ('nvidia', 'gemini')) THEN RETURN 'invalid'; END IF;

  v_now := clock_timestamp();
  v_status := CASE WHEN p_outcome = 'awaiting_approval' OR (p_outcome = 'retry' AND job.attempts < job.max_attempts) THEN 'pending'
    WHEN p_outcome IN ('completed', 'cancelled') THEN p_outcome ELSE 'failed' END;
  UPDATE public.receptionist_jobs SET status = v_status, worker_id = NULL, claim_expires_at = NULL,
    scheduled_for = CASE WHEN p_outcome = 'retry' AND v_status = 'pending'
      THEN v_now + make_interval(secs => 30 * (1 << least(5, greatest(0, job.attempts - 1)))) ELSE scheduled_for END,
    completed_at = CASE WHEN v_status <> 'pending' THEN v_now END,
    updated_at = v_now, last_error = v_error, fleet_outcome = p_outcome,
    fleet_result = CASE WHEN p_outcome IN ('completed', 'awaiting_approval') THEN p_details END,
    fleet_attempt_history = fleet_attempt_history || jsonb_build_array(jsonb_build_object(
      'attempt', job.attempts, 'status', p_outcome, 'started_at', job.fleet_attempt_started_at, 'completed_at', v_now,
      'error', v_error, 'usage', p_details -> 'usage')),
    fleet_attempt_started_at = NULL,
    fleet_approval_status = CASE WHEN p_outcome = 'awaiting_approval' THEN 'pending' END,
    fleet_approval_expires_at = CASE WHEN p_outcome = 'awaiting_approval' THEN v_now + interval '24 hours' END
  WHERE id = p_job_id;

  -- Trace and queue acknowledgement commit together. Raw prompts, arguments and
  -- model replies stay out of workspace-wide operational analytics.
  IF p_outcome IN ('completed', 'awaiting_approval') THEN
    INSERT INTO public.ai_intelligence_traces (organization_id, agent_id, agent_name, intent, channel, provider, model,
      tool_names_used, rag_chunks_count, memories_count, requires_handoff, latency_ms, status, metadata)
    SELECT job.organization_id, a.id, a.name, a.role, 'fleet', p_details ->> 'provider', left(coalesce(p_details ->> 'model', ''), 128),
      ARRAY(SELECT item ->> 'tool' FROM jsonb_array_elements(coalesce(p_details -> 'toolOutcomes', '[]')) item),
      coalesce((p_details ->> 'ragChunksCount')::integer, 0), coalesce((p_details ->> 'memoriesCount')::integer, 0),
      p_outcome = 'awaiting_approval', coalesce((p_details ->> 'latencyMs')::integer, 0),
      CASE WHEN p_outcome = 'awaiting_approval' THEN 'handoff' ELSE 'completed' END,
      jsonb_build_object('durableJobId', job.id, 'usage', p_details -> 'usage')
    FROM public.agents a WHERE a.id::text = job.target_id AND a.organization_id = job.organization_id;
  END IF;
  RETURN CASE WHEN p_outcome = 'awaiting_approval' THEN 'waiting_for_approval' ELSE v_status END;
END;
$$;

-- Fleet control and worker RPCs are server-only. PostgreSQL grants EXECUTE to
-- PUBLIC by default, so revoke explicitly before granting the queue worker role.
REVOKE ALL ON FUNCTION public.configure_fleet_agent(uuid, uuid, uuid, text, boolean, time, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.configure_fleet_agent(uuid, uuid, uuid, text, boolean, time, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.control_fleet_execution(uuid, uuid, text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.control_fleet_execution(uuid, uuid, text, uuid, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.enqueue_fleet_execution(uuid, uuid, uuid, text, timestamptz, text, text, integer, timestamptz, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_fleet_execution(uuid, uuid, uuid, text, timestamptz, text, text, integer, timestamptz, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.fleet_execution_guard(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fleet_execution_guard(uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.fleet_begin_execution(uuid, text, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fleet_begin_execution(uuid, text, text, integer, integer) TO service_role;
REVOKE ALL ON FUNCTION public.settle_fleet_execution(uuid, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_fleet_execution(uuid, text, text, text, jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.claim_receptionist_jobs(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_receptionist_jobs(text, integer, integer) TO service_role;
REVOKE ALL ON FUNCTION public.claim_receptionist_jobs(text, integer, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_receptionist_jobs(text, integer, integer, uuid) TO service_role;

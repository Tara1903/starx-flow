-- Private draft. Apply only through the reviewed reconciliation procedure.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';
set local search_path = public, extensions, pg_catalog, pg_temp;

do $preflight$
begin
  if to_regclass('public.organizations') is null then raise exception 'Missing prerequisite public.organizations'; end if;
  if to_regclass('public.organization_members') is null then raise exception 'Missing prerequisite public.organization_members'; end if;
  if to_regclass('public.agents') is null then raise exception 'Missing prerequisite public.agents'; end if;
  if to_regclass('public.ai_intelligence_traces') is null then raise exception 'Missing prerequisite public.ai_intelligence_traces'; end if;
  if to_regclass('public.usage_records') is null then raise exception 'Missing prerequisite public.usage_records'; end if;
  if to_regprocedure('public.auth_user_org_ids()') is null then raise exception 'Missing prerequisite auth_user_org_ids()'; end if;
  if to_regprocedure('public.admit_workspace_web_chat(uuid,uuid,text,integer)') is not null then raise exception 'Unexpected existing function admit_workspace_web_chat(uuid,uuid,text,integer)'; end if;
  if to_regprocedure('public.admit_workspace_ai_turn(uuid,uuid,text,integer,integer)') is not null then raise exception 'Unexpected existing function admit_workspace_ai_turn(uuid,uuid,text,integer,integer)'; end if;
  if to_regprocedure('public.admit_lead_finder_search(uuid,uuid,text,integer,text)') is not null then raise exception 'Unexpected existing function admit_lead_finder_search(uuid,uuid,text,integer,text)'; end if;
  if to_regprocedure('public.record_usage_event(uuid,uuid,text,integer,text)') is not null then raise exception 'Unexpected existing function record_usage_event(uuid,uuid,text,integer,text)'; end if;
end;
$preflight$;

alter table public.usage_records add column idempotency_key text;

create unique index usage_records_org_metric_event
on public.usage_records (organization_id, metric_type, idempotency_key)
where organization_id is not null and idempotency_key is not null;

create unique index usage_records_personal_metric_event
on public.usage_records (user_id, metric_type, idempotency_key)
where organization_id is null and idempotency_key is not null;

create function public.record_usage_event(
  p_user_id uuid, p_organization_id uuid, p_metric_type text, p_quantity integer, p_idempotency_key text
)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := p_user_id;
begin
  if p_user_id is null or p_quantity is null or p_quantity < 0 or p_metric_type is null
    or length(p_metric_type) not between 1 and 80
    or (p_idempotency_key is not null and p_idempotency_key !~ '^[a-f0-9]{64}$') then
    raise exception 'Invalid usage event';
  end if;

  if p_organization_id is not null then
    -- Existing channel and job workers use the workspace id as their actor.
    if p_user_id = p_organization_id then
      select user_id into v_user_id from public.organization_members
      where organization_id = p_organization_id and role = 'owner'
      order by created_at, user_id limit 1;
    end if;
    if v_user_id is null or not exists (
      select 1 from public.organization_members where organization_id = p_organization_id and user_id = v_user_id
    ) then
      raise exception 'Usage actor is outside the workspace';
    end if;
  end if;

  insert into public.usage_records (user_id, organization_id, metric_type, quantity, idempotency_key)
  values (v_user_id, p_organization_id, p_metric_type, p_quantity, p_idempotency_key)
  on conflict do nothing;
  return found;
end;
$$;

revoke insert, update, delete on public.usage_records from public, anon, authenticated;
drop policy if exists "System can insert usage records" on public.usage_records;
grant select, insert, update, delete on public.usage_records to service_role;

revoke all on function public.record_usage_event(uuid, uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.record_usage_event(uuid, uuid, text, integer, text) to service_role;

create function public.admit_workspace_web_chat(
  p_organization_id uuid, p_owner_id uuid, p_expected_plan text, p_monthly_limit integer
)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_plan text;
  v_now timestamptz;
  v_month timestamp;
  v_used bigint;
begin
  if p_organization_id is null or p_owner_id is null or p_monthly_limit is null or p_monthly_limit < 0 then
    raise exception 'Invalid quota admission';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('web-chat-quota:' || p_organization_id::text, 0));
  select plan into v_plan from public.organizations where id = p_organization_id for share;
  if not found or not exists (
    select 1 from public.organization_members
    where organization_id = p_organization_id and user_id = p_owner_id and role = 'owner'
  ) or v_plan is distinct from p_expected_plan then
    return 'workspace_changed';
  end if;
  v_now := clock_timestamp();
  v_month := date_trunc('month', v_now at time zone 'UTC');
  select coalesce(sum(quantity), 0) into v_used from public.usage_records
  where organization_id = p_organization_id and metric_type = 'web_chat_messages'
    and recorded_at >= v_month at time zone 'UTC'
    and recorded_at < (v_month + interval '1 month') at time zone 'UTC';
  if v_used >= p_monthly_limit then return 'limit_reached'; end if;
  insert into public.usage_records(user_id, organization_id, metric_type, quantity, recorded_at)
  values (p_owner_id, p_organization_id, 'web_chat_messages', 1, v_now);
  return 'admitted';
end;
$$;

revoke all on function public.admit_workspace_web_chat(uuid, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.admit_workspace_web_chat(uuid, uuid, text, integer) to service_role;

create function public.admit_workspace_ai_turn(
  p_organization_id uuid, p_owner_id uuid, p_expected_plan text,
  p_requests_limit integer, p_conversations_limit integer
)
returns text language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_plan text;
  v_now timestamptz;
  v_month timestamp;
  v_requests bigint;
  v_conversations bigint;
begin
  if p_organization_id is null or p_owner_id is null or
     p_requests_limit is null or p_requests_limit < -1 or
     p_conversations_limit is null or p_conversations_limit < -1 then
    raise exception 'Invalid AI admission';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ai-turn-quota:' || p_organization_id::text, 0));
  select plan into v_plan from public.organizations where id = p_organization_id for share;
  if not found or v_plan is distinct from p_expected_plan or not exists (
    select 1 from public.organization_members where organization_id = p_organization_id
      and user_id = p_owner_id and role = 'owner'
  ) then return 'workspace_changed'; end if;
  v_now := clock_timestamp();
  v_month := date_trunc('month', v_now at time zone 'UTC');
  select coalesce(sum(quantity) filter (where metric_type = 'ai_requests'), 0),
         coalesce(sum(quantity) filter (where metric_type = 'ai_conversations'), 0)
  into v_requests, v_conversations from public.usage_records
  where organization_id = p_organization_id
    and metric_type in ('ai_requests', 'ai_conversations')
    and recorded_at >= v_month at time zone 'UTC'
    and recorded_at < (v_month + interval '1 month') at time zone 'UTC';
  if (p_requests_limit >= 0 and v_requests >= p_requests_limit) or
     (p_conversations_limit >= 0 and v_conversations >= p_conversations_limit) then
    return 'limit_reached';
  end if;
  insert into public.usage_records(user_id, organization_id, metric_type, quantity, recorded_at)
  values (p_owner_id, p_organization_id, 'ai_requests', 1, v_now),
         (p_owner_id, p_organization_id, 'ai_conversations', 1, v_now);
  return 'admitted';
end;
$$;
revoke all on function public.admit_workspace_ai_turn(uuid, uuid, text, integer, integer)
from public, anon, authenticated;
grant execute on function public.admit_workspace_ai_turn(uuid, uuid, text, integer, integer)
to service_role;

-- ==============================================================================
-- STARX-FLOW — AUTONOMOUS AI AGENT FLEET & LEAD FINDER QUOTA (ADDITIVE MIGRATION)
-- 1. Workspace-scopes `public.agents` with knowledge scope, handoff coordination,
--    bounded execution limits, and human supervision controls.
-- 2. Extends `public.ai_intelligence_traces` with agent attribution, hop count,
--    micro-cost metering, execution status, and error recovery telemetry.
-- 3. Adds atomic `admit_lead_finder_search` RPC for Lead Finder quota/cost control.
-- ==============================================================================

ALTER TABLE IF EXISTS public.agents
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS knowledge_categories TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS allowed_handoff_roles TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS max_execution_steps INTEGER NOT NULL DEFAULT 4,
  ADD COLUMN IF NOT EXISTS require_human_approval BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

CREATE INDEX IF NOT EXISTS idx_agents_org_role_active
  ON public.agents(organization_id, role, is_active);

DROP POLICY IF EXISTS "Users can manage own agents" ON public.agents;
DROP POLICY IF EXISTS "Users can view own agents" ON public.agents;
DROP POLICY IF EXISTS "Users can insert own agents" ON public.agents;
DROP POLICY IF EXISTS "Users can update own agents" ON public.agents;
DROP POLICY IF EXISTS "Org members manage agents" ON public.agents;

CREATE POLICY "Org members manage agents" ON public.agents
  FOR ALL TO authenticated
  USING (
    (organization_id IS NULL AND user_id = (SELECT auth.uid()))
    OR (organization_id IS NOT NULL AND organization_id IN (SELECT public.auth_user_org_ids()))
  )
  WITH CHECK (
    (organization_id IS NULL AND user_id = (SELECT auth.uid()))
    OR (organization_id IS NOT NULL AND organization_id IN (SELECT public.auth_user_org_ids()))
  );

DROP POLICY IF EXISTS "Service role manages agents" ON public.agents;
CREATE POLICY "Service role manages agents" ON public.agents
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.agents TO authenticated, service_role;

ALTER TABLE IF EXISTS public.ai_intelligence_traces
  ADD COLUMN IF NOT EXISTS agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS agent_name TEXT,
  ADD COLUMN IF NOT EXISTS delegated_from_role TEXT,
  ADD COLUMN IF NOT EXISTS hop_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS estimated_cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS error_message TEXT;

CREATE INDEX IF NOT EXISTS idx_ai_traces_org_agent_created
  ON public.ai_intelligence_traces(organization_id, agent_id, created_at DESC);

-- Atomic workspace quota admission for Automated Lead Finder searches
CREATE OR REPLACE FUNCTION public.admit_lead_finder_search(
  p_organization_id uuid,
  p_owner_id uuid,
  p_expected_plan text,
  p_monthly_limit integer,
  p_idempotency_key text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_plan text;
  v_used bigint;
  v_now timestamptz := clock_timestamp();
  v_month_start timestamptz := date_trunc('month', v_now AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
BEGIN
  IF p_organization_id IS NULL OR p_owner_id IS NULL OR p_monthly_limit IS NULL OR p_monthly_limit < -1 THEN
    RETURN 'invalid';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('lead-finder-quota:' || p_organization_id::text, 0)
  );

  SELECT plan INTO v_plan FROM public.organizations WHERE id = p_organization_id;
  IF NOT FOUND OR coalesce(v_plan, 'free') <> coalesce(p_expected_plan, 'free') OR NOT EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE organization_id = p_organization_id AND user_id = p_owner_id AND role = 'owner'
  ) THEN
    RETURN 'plan_changed';
  END IF;

  IF p_idempotency_key IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.usage_records
    WHERE organization_id = p_organization_id
      AND metric_type = 'lead_finder_searches'
      AND idempotency_key = p_idempotency_key
  ) THEN
    RETURN 'duplicate';
  END IF;

  IF p_monthly_limit >= 0 THEN
    SELECT coalesce(sum(quantity), 0) INTO v_used
    FROM public.usage_records
    WHERE organization_id = p_organization_id
      AND metric_type = 'lead_finder_searches'
      AND recorded_at >= v_month_start;

    IF v_used >= p_monthly_limit THEN
      RETURN 'limit_reached';
    END IF;
  END IF;

  INSERT INTO public.usage_records(user_id, organization_id, metric_type, quantity, recorded_at, idempotency_key)
  VALUES (p_owner_id, p_organization_id, 'lead_finder_searches', 1, v_now, p_idempotency_key);

  RETURN 'admitted';
END;
$$;

REVOKE ALL ON FUNCTION public.admit_lead_finder_search(uuid, uuid, text, integer, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admit_lead_finder_search(uuid, uuid, text, integer, text) TO service_role;

commit;

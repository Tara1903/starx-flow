-- Bind each durable Fleet attempt to its own commercial receipt. Claim expiry
-- and settlement transition that receipt in the same job transaction.
alter table public.receptionist_jobs add column if not exists fleet_ai_operation_id uuid;

create function public.fleet_begin_execution(p_job_id uuid,p_worker_id text,p_expected_plan text,p_requests_limit integer,p_conversations_limit integer,p_operation_id uuid)
returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare job public.receptionist_jobs%rowtype; v_status text; v_now timestamptz; v_actor uuid;
begin
  select * into job from public.receptionist_jobs where id=p_job_id and job_type='agent_execution';
  if not found then return 'lost'; end if;
  perform pg_advisory_xact_lock(public.fleet_lock_key(job.organization_id));
  select * into job from public.receptionist_jobs where id=p_job_id for update;
  v_status:=public.fleet_execution_guard(p_job_id,p_worker_id);
  if v_status<>'allowed' then return v_status; end if;
  if job.fleet_attempt_started_at is not null then return 'lost'; end if;
  select user_id into v_actor from public.organization_members where organization_id=job.organization_id
    and user_id::text=job.recipient and role in ('owner','admin') for share;
  if not found then return 'workspace_changed'; end if;
  v_status:=public.admit_billed_ai_turn(job.organization_id,v_actor,p_expected_plan,p_requests_limit,p_conversations_limit,p_operation_id,true);
  if v_status<>'admitted' then return v_status; end if;
  if public.begin_billed_ai_execution(p_operation_id,job.organization_id,v_actor)<>'started' then raise exception 'Fleet commercial execution admission changed'; end if;
  v_now:=clock_timestamp();
  update public.receptionist_jobs set fleet_started_at=coalesce(fleet_started_at,v_now),fleet_attempt_started_at=v_now,
    fleet_ai_operation_id=p_operation_id,updated_at=v_now where id=p_job_id;
  return 'allowed';
end;
$$;

create or replace function public.fleet_begin_execution(p_job_id uuid,p_worker_id text,p_expected_plan text,p_requests_limit integer,p_conversations_limit integer)
returns text language sql security invoker set search_path=public,pg_temp as $$
  select public.fleet_begin_execution(p_job_id,p_worker_id,p_expected_plan,p_requests_limit,p_conversations_limit,gen_random_uuid());
$$;

create function public.settle_fleet_ai_receipt() returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_actor uuid; v_outcome text; v_result text;
begin
  if old.job_type<>'agent_execution' or old.fleet_ai_operation_id is null or old.fleet_attempt_started_at is null
    or old.status<>'processing' or new.status='processing' then return new; end if;
  select actor_user_id into v_actor from public.ai_credit_reservations where id=old.fleet_ai_operation_id and origin_workspace_id=old.organization_id;
  if not found then raise exception 'Fleet commercial receipt missing'; end if;
  v_outcome:=case when new.fleet_outcome in ('completed','awaiting_approval','cancelled','uncertain') then new.fleet_outcome else 'failed' end;
  v_result:=public.settle_billed_ai_turn(old.fleet_ai_operation_id,old.organization_id,v_actor,v_outcome);
  if v_result not in ('settled','duplicate') then raise exception 'Fleet commercial settlement could not be recorded'; end if;
  return new;
end;
$$;

create trigger settle_fleet_ai_receipt_after_update after update on public.receptionist_jobs
  for each row execute function public.settle_fleet_ai_receipt();

revoke all on function public.fleet_begin_execution(uuid,text,text,integer,integer,uuid),public.settle_fleet_ai_receipt() from public,anon,authenticated;
grant execute on function public.fleet_begin_execution(uuid,text,text,integer,integer,uuid),public.settle_fleet_ai_receipt() to service_role;

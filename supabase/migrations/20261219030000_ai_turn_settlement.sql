-- Settle the existing one-credit admitted-turn contract. The reservation debit
-- participates in the same transaction and account lock as shared admission.
alter table public.ai_credit_reservations
  add column if not exists origin_workspace_id uuid,
  add column if not exists actor_user_id uuid,
  add column if not exists execution_started_at timestamptz,
  add column if not exists execution_outcome text,
  add column if not exists provider_attempts jsonb not null default '[]'::jsonb;

create index if not exists idx_ai_turn_pending_reconciliation
  on public.ai_credit_reservations(created_at,id) where status='reserved' and origin_workspace_id is not null;

alter function public.admit_billed_ai_turn(uuid,uuid,text,integer,integer,uuid,boolean) rename to debit_billed_ai_turn;

create function public.admit_billed_ai_turn(
  p_organization_id uuid, p_actor_id uuid, p_expected_plan text,
  p_requests_limit integer, p_conversations_limit integer,
  p_operation_id uuid, p_staff boolean
) returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare
  v_result text;
  v_key text := encode(sha256(p_operation_id::text::bytea),'hex');
  v_debit public.usage_ledger%rowtype;
begin
  if p_operation_id is null then return 'workspace_changed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ai-operation:' || p_operation_id::text,0));
  if exists(select 1 from public.ai_credit_reservations where id=p_operation_id) then return 'duplicate'; end if;
  v_result := public.debit_billed_ai_turn(p_organization_id,p_actor_id,p_expected_plan,p_requests_limit,p_conversations_limit,p_operation_id,p_staff);
  if v_result <> 'admitted' then return v_result; end if;
  select * into strict v_debit from public.usage_ledger where workspace_id=p_organization_id
    and actor_user_id=p_actor_id and idempotency_key=v_key and resource='ai_credits' and delta=-1;
  insert into public.ai_credit_reservations(id,organization_id,origin_workspace_id,actor_user_id,idempotency_key,model_id,reserved_credits,metadata,created_at)
    values(p_operation_id,v_debit.organization_id,p_organization_id,p_actor_id,v_key,'pending',1,
      jsonb_build_object('admission_source',v_debit.source,'pack_id',v_debit.reference_id,'metering','admitted_turn'),v_debit.created_at);
  return 'admitted';
end;
$$;

create function public.ai_billing_execution_allowed(p_organization_id uuid,p_billing_id uuid)
returns boolean language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare v_plan text; v_subscription record;
begin
  if exists(select 1 from public.organizations where id in (p_organization_id,p_billing_id)
    and nullif(btrim(settings->>'archivedAt'),'') is not null) then return false; end if;
  select plan into v_plan from public.organizations where id=p_billing_id;
  if not found then return false; end if;
  select status, trial_ends_at, grace_period_ends_at, is_reviewer_exempt into v_subscription
    from public.subscriptions where organization_id=p_billing_id order by updated_at desc limit 1;
  if found and not coalesce(v_subscription.is_reviewer_exempt,false) and p_billing_id <> '16d2ff94-4ff4-4909-a93b-25ffcb12df29'::uuid then
    if coalesce(v_subscription.status,'') not in ('active','trialing','past_due','grace_period') or
       (v_subscription.status='trialing' and v_subscription.trial_ends_at<=clock_timestamp()) or
       (v_subscription.status in ('past_due','grace_period') and
         (v_subscription.grace_period_ends_at is null or v_subscription.grace_period_ends_at<=clock_timestamp())) then return false; end if;
  end if;
  return p_organization_id=p_billing_id or lower(btrim(v_plan)) in ('growth','pro') or coalesce(v_subscription.is_reviewer_exempt,false);
end;
$$;

revoke all on function public.ai_billing_execution_allowed(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ai_billing_execution_allowed(uuid,uuid) to service_role;

create function public.begin_billed_ai_execution(p_operation_id uuid,p_organization_id uuid,p_actor_id uuid)
returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare r public.ai_credit_reservations%rowtype;
begin
  select * into r from public.ai_credit_reservations where id=p_operation_id and origin_workspace_id=p_organization_id
    and actor_user_id=p_actor_id for update;
  if not found or r.status<>'reserved' or r.execution_started_at is not null or r.created_at<=clock_timestamp()-interval '15 minutes' then return 'denied'; end if;
  if public.resolve_ai_billing_account(p_organization_id) is distinct from r.organization_id or not exists(
    select 1 from public.organization_members where organization_id=p_organization_id and user_id=p_actor_id and role in ('owner','admin','member')) then return 'denied'; end if;
  if not public.ai_billing_execution_allowed(p_organization_id,r.organization_id) then return 'denied'; end if;
  update public.ai_credit_reservations set execution_started_at=clock_timestamp() where id=p_operation_id;
  return 'started';
end;
$$;

create function public.begin_billed_ai_attempt(p_operation_id uuid,p_organization_id uuid,p_actor_id uuid,p_attempt_id uuid,p_provider text,p_model text)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare r public.ai_credit_reservations%rowtype;
begin
  if p_attempt_id is null or p_provider is null or p_provider not in ('gemini','nvidia') or p_model is null or length(p_model)>200 then return false; end if;
  select * into r from public.ai_credit_reservations where id=p_operation_id and origin_workspace_id=p_organization_id and actor_user_id=p_actor_id for update;
  if not found or r.status<>'reserved' or r.execution_started_at is null or r.created_at<=clock_timestamp()-interval '15 minutes'
    or jsonb_array_length(r.provider_attempts)>=100 or exists(select 1 from jsonb_array_elements(r.provider_attempts) a where a->>'id'=p_attempt_id::text) then return false; end if;
  if public.resolve_ai_billing_account(p_organization_id) is distinct from r.organization_id or not exists(
    select 1 from public.organization_members where organization_id=p_organization_id and user_id=p_actor_id and role in ('owner','admin','member')) then return false; end if;
  if not public.ai_billing_execution_allowed(p_organization_id,r.organization_id) then return false; end if;
  update public.ai_credit_reservations set model_id=p_model,provider_attempts=provider_attempts||jsonb_build_array(
    jsonb_build_object('id',p_attempt_id,'provider',p_provider,'model',p_model,'state','in_flight','started_at',clock_timestamp())) where id=p_operation_id;
  return true;
end;
$$;

create function public.finish_billed_ai_attempt(p_operation_id uuid,p_organization_id uuid,p_actor_id uuid,p_attempt_id uuid,p_state text,p_http_status integer)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare r public.ai_credit_reservations%rowtype; v_attempt jsonb;
begin
  if p_state is null or p_state not in ('response_received','rejected','uncertain') or (p_http_status is not null and p_http_status not between 100 and 599) then return false; end if;
  select * into r from public.ai_credit_reservations where id=p_operation_id and origin_workspace_id=p_organization_id and actor_user_id=p_actor_id for update;
  if not found then return false; end if;
  select a into v_attempt from jsonb_array_elements(r.provider_attempts) a where a->>'id'=p_attempt_id::text;
  if not found then return false; end if;
  if v_attempt->>'state'=p_state then return true; end if;
  if r.status<>'reserved' or v_attempt->>'state'<>'in_flight' then return false; end if;
  update public.ai_credit_reservations set provider_attempts=(select jsonb_agg(case when a->>'id'=p_attempt_id::text then
    a||jsonb_build_object('state',p_state,'http_status',p_http_status,'finished_at',clock_timestamp()) else a end order by ord)
    from jsonb_array_elements(r.provider_attempts) with ordinality e(a,ord)) where id=p_operation_id;
  return true;
end;
$$;

create function public.settle_billed_ai_turn(p_operation_id uuid,p_organization_id uuid,p_actor_id uuid,p_outcome text)
returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare r public.ai_credit_reservations%rowtype; v_outcome text := p_outcome;
begin
  if p_outcome is null or p_outcome not in ('completed','fallback','failed','cancelled','awaiting_approval','uncertain','legacy_admitted') then return 'denied'; end if;
  select * into r from public.ai_credit_reservations where id=p_operation_id and origin_workspace_id=p_organization_id and actor_user_id=p_actor_id for update;
  if not found then return 'denied'; end if;
  if r.status='settled' then return 'duplicate'; end if;
  if r.status<>'reserved' or r.execution_started_at is null then return 'denied'; end if;
  -- A network error or outstanding dispatch cannot establish an unused credit.
  -- Preserve the requested application outcome separately from provider uncertainty.
  if exists(select 1 from jsonb_array_elements(r.provider_attempts) a where a->>'state' in ('in_flight','uncertain')) then v_outcome:='uncertain'; end if;
  update public.ai_credit_reservations set status='settled',settled_credits=reserved_credits,settled_at=clock_timestamp(),execution_outcome=v_outcome,
    metadata=metadata||jsonb_build_object('application_outcome',p_outcome,'provider_reconciliation',case when v_outcome='uncertain' then 'provider_receipt_unavailable' else 'recorded' end),
    provider_attempts=coalesce((select jsonb_agg(case when a->>'state'='in_flight' then a||jsonb_build_object('state','uncertain') else a end order by ord)
      from jsonb_array_elements(r.provider_attempts) with ordinality e(a,ord)),'[]'::jsonb)
    where id=p_operation_id;
  return 'settled';
end;
$$;

create function public.release_unstarted_ai_turn(p_operation_id uuid,p_organization_id uuid,p_actor_id uuid)
returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare r public.ai_credit_reservations%rowtype; v_updated integer;
begin
  select * into r from public.ai_credit_reservations where id=p_operation_id and origin_workspace_id=p_organization_id and actor_user_id=p_actor_id;
  if not found then return 'denied'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ai-turn-quota:'||r.organization_id::text,0));
  select * into r from public.ai_credit_reservations where id=p_operation_id for update;
  if r.status='released' then return 'duplicate'; end if;
  if r.status<>'reserved' or r.execution_started_at is not null or jsonb_array_length(r.provider_attempts)<>0 then return 'denied'; end if;
  update public.usage_records set quantity=0 where organization_id=r.origin_workspace_id and billing_organization_id=r.organization_id and user_id=r.actor_user_id
    and idempotency_key=r.idempotency_key and metric_type in ('ai_requests','ai_conversations') and quantity=1;
  get diagnostics v_updated=row_count;
  if v_updated<>2 then raise exception 'Original AI usage debit cannot be restored'; end if;
  if r.metadata->>'admission_source'='addon_pack' then
    update public.subscription_addons set remaining_quantity=remaining_quantity+1,
      status=case when status='exhausted' and (expires_at is null or expires_at>clock_timestamp()) then 'active' else status end,
      updated_at=clock_timestamp() where id=(r.metadata->>'pack_id')::uuid and organization_id=r.organization_id and remaining_quantity<initial_quantity;
    if not found then raise exception 'Original AI credit pack cannot be restored'; end if;
  end if;
  insert into public.usage_ledger(organization_id,workspace_id,actor_user_id,resource,delta,source,idempotency_key,reference_id)
    values(r.organization_id,r.origin_workspace_id,r.actor_user_id,'ai_credits',1,'release',r.idempotency_key||':release',r.metadata->>'pack_id');
  update public.ai_credit_reservations set status='released',settled_credits=0,settled_at=clock_timestamp(),execution_outcome='unstarted' where id=p_operation_id;
  return 'released';
end;
$$;

create function public.reconcile_stale_ai_turns(p_limit integer default 50)
returns integer language plpgsql security invoker set search_path=public,pg_temp as $$
declare r public.ai_credit_reservations%rowtype; v_count integer:=0; v_result text;
begin
  for r in select * from public.ai_credit_reservations where origin_workspace_id is not null and status='reserved'
    and created_at<=clock_timestamp()-interval '15 minutes' order by created_at,id limit greatest(1,least(coalesce(p_limit,50),100))
  loop
    if r.execution_started_at is null then v_result:=public.release_unstarted_ai_turn(r.id,r.origin_workspace_id,r.actor_user_id);
    else v_result:=public.settle_billed_ai_turn(r.id,r.origin_workspace_id,r.actor_user_id,'uncertain'); end if;
    if v_result in ('released','settled') then v_count:=v_count+1; end if;
  end loop;
  return v_count;
end;
$$;

create function public.get_billed_ai_reservation_totals(p_billing_id uuid,p_start timestamptz,p_end timestamptz)
returns table(reserved_total bigint,reserved_included bigint,legacy_unmetered bigint)
language sql stable security invoker set search_path=public,pg_temp as $$
  select coalesce(sum(reserved_credits),0),
    coalesce(sum(reserved_credits) filter (where metadata->>'admission_source'='included'),0),
    coalesce(sum(reserved_credits) filter (where origin_workspace_id is null),0)
  from public.ai_credit_reservations where organization_id=p_billing_id and status='reserved' and created_at>=p_start and created_at<p_end;
$$;

-- Existing releases can continue using their admitted-turn RPC while a staged
-- application candidate is being verified. These older callers have no receipt.
create or replace function public.admit_workspace_ai_turn(p_organization_id uuid,p_owner_id uuid,p_expected_plan text,p_requests_limit integer,p_conversations_limit integer)
returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_operation uuid:=gen_random_uuid(); v_result text;
begin
  v_result:=public.admit_billed_ai_turn(p_organization_id,p_owner_id,p_expected_plan,p_requests_limit,p_conversations_limit,v_operation,false);
  if v_result='admitted' then
    if public.begin_billed_ai_execution(v_operation,p_organization_id,p_owner_id)<>'started' then raise exception 'AI execution admission changed'; end if;
    perform public.settle_billed_ai_turn(v_operation,p_organization_id,p_owner_id,'legacy_admitted');
  end if;
  return v_result;
end;
$$;

-- Only the server can create or settle commercial operations.
revoke all on function public.debit_billed_ai_turn(uuid,uuid,text,integer,integer,uuid,boolean),public.admit_billed_ai_turn(uuid,uuid,text,integer,integer,uuid,boolean),
  public.begin_billed_ai_execution(uuid,uuid,uuid),public.begin_billed_ai_attempt(uuid,uuid,uuid,uuid,text,text),
  public.finish_billed_ai_attempt(uuid,uuid,uuid,uuid,text,integer),public.settle_billed_ai_turn(uuid,uuid,uuid,text),
  public.release_unstarted_ai_turn(uuid,uuid,uuid),public.reconcile_stale_ai_turns(integer) from public,anon,authenticated;
grant execute on function public.debit_billed_ai_turn(uuid,uuid,text,integer,integer,uuid,boolean),public.admit_billed_ai_turn(uuid,uuid,text,integer,integer,uuid,boolean),
  public.begin_billed_ai_execution(uuid,uuid,uuid),public.begin_billed_ai_attempt(uuid,uuid,uuid,uuid,text,text),
  public.finish_billed_ai_attempt(uuid,uuid,uuid,uuid,text,integer),public.settle_billed_ai_turn(uuid,uuid,uuid,text),
  public.release_unstarted_ai_turn(uuid,uuid,uuid),public.reconcile_stale_ai_turns(integer) to service_role;
revoke all on function public.get_billed_ai_reservation_totals(uuid,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.get_billed_ai_reservation_totals(uuid,timestamptz,timestamptz) to service_role;

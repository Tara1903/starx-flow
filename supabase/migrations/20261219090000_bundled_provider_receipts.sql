-- Existing standalone CRM enrichment and WhatsApp voice notes retain their
-- established charging treatment. Fence and settle provider execution without
-- debiting the shared AI-credit wallet a second time.
alter table public.ai_credit_reservations drop constraint ai_credit_reservations_meter_resource_check;
alter table public.ai_credit_reservations add constraint ai_credit_reservations_meter_resource_check
  check(meter_resource in ('ai_credits','lead_finder_searches','knowledge_embeddings','crm_enrichment','whatsapp_voice_notes'));

create function public.admit_bundled_ai_operation(p_operation_id uuid,p_organization_id uuid,p_actor_id uuid,p_resource text)
returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_billing uuid; v_voice_key text; v_event_id text;
begin
  if p_operation_id is null or p_resource is null or p_resource not in ('crm_enrichment','whatsapp_voice_notes') then return 'denied'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ai-operation:'||p_operation_id::text,0));
  if exists(select 1 from public.ai_credit_reservations where id=p_operation_id) then return 'duplicate'; end if;
  perform 1 from public.organization_members where organization_id=p_organization_id and user_id=p_actor_id
    and role in ('owner','admin','member') for share;
  if not found then return 'denied'; end if;
  v_billing:=public.resolve_ai_billing_account(p_organization_id);
  if v_billing is null or not public.ai_billing_execution_allowed(p_organization_id,v_billing) then return 'denied'; end if;
  if p_resource='whatsapp_voice_notes' then
    select event_id into v_event_id from public.provider_webhook_events where id=p_operation_id
      and organization_id=p_organization_id and provider='whatsapp' and event_type='voice_note' and status='received' for share;
    if not found then return 'denied'; end if;
    v_voice_key:=encode(sha256(convert_to('wa-voice:'||v_event_id,'UTF8')),'hex');
    -- A pre-migration successful transcript must not be dispatched again.
    if exists(select 1 from public.usage_records where organization_id=p_organization_id and metric_type='voice_minutes' and idempotency_key=v_voice_key) then return 'duplicate'; end if;
  end if;
  insert into public.ai_credit_reservations(id,organization_id,origin_workspace_id,actor_user_id,idempotency_key,model_id,reserved_credits,meter_resource,metadata)
    values(p_operation_id,v_billing,p_organization_id,p_actor_id,encode(sha256(p_operation_id::text::bytea),'hex'),'pending',1,p_resource,
      jsonb_strip_nulls(jsonb_build_object('metering','bundled_operation','voice_usage_key',v_voice_key)));
  if public.begin_billed_ai_execution(p_operation_id,p_organization_id,p_actor_id)<>'started' then raise exception 'Bundled AI admission changed'; end if;
  return 'admitted';
end;
$$;
revoke all on function public.admit_bundled_ai_operation(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.admit_bundled_ai_operation(uuid,uuid,uuid,text) to service_role;

create or replace function public.settle_billed_ai_turn(p_operation_id uuid,p_organization_id uuid,p_actor_id uuid,p_outcome text)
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
  -- Preserve the existing single voice usage record on a completed transcript.
  -- The provider receipt and this usage write commit together.
  if r.meter_resource='whatsapp_voice_notes' and p_outcome='completed' then
    insert into public.usage_records(user_id,organization_id,billing_organization_id,metric_type,quantity,idempotency_key)
      values(r.actor_user_id,r.origin_workspace_id,r.organization_id,'voice_minutes',1,r.metadata->>'voice_usage_key')
      on conflict do nothing;
  end if;
  update public.ai_credit_reservations set status='settled',settled_credits=reserved_credits,settled_at=clock_timestamp(),execution_outcome=v_outcome,
    metadata=metadata||jsonb_build_object('application_outcome',p_outcome,'provider_reconciliation',case when v_outcome='uncertain' then 'provider_receipt_unavailable' else 'recorded' end),
    provider_attempts=coalesce((select jsonb_agg(case when a->>'state'='in_flight' then a||jsonb_build_object('state','uncertain') else a end order by ord)
      from jsonb_array_elements(r.provider_attempts) with ordinality e(a,ord)),'[]'::jsonb)
    where id=p_operation_id;
  return 'settled';
end;
$$;

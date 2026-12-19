-- Knowledge embeddings are bundled with existing knowledge ingestion/retrieval.
-- Keep provider intent and outcome durable without consuming additional AI credits.
alter table public.ai_credit_reservations drop constraint ai_credit_reservations_meter_resource_check;
alter table public.ai_credit_reservations add constraint ai_credit_reservations_meter_resource_check
  check(meter_resource in ('ai_credits','lead_finder_searches','knowledge_embeddings'));

create function public.admit_knowledge_embedding(p_operation_id uuid,p_organization_id uuid,p_actor_id uuid,p_purpose text)
returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_billing uuid;
begin
  if p_operation_id is null or p_purpose is null or p_purpose not in ('index','query') then return 'denied'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ai-operation:'||p_operation_id::text,0));
  if exists(select 1 from public.ai_credit_reservations where id=p_operation_id) then return 'duplicate'; end if;
  perform 1 from public.organization_members where organization_id=p_organization_id and user_id=p_actor_id
    and (role in ('owner','admin') or (role='member' and p_purpose='query')) for share;
  if not found then return 'denied'; end if;
  v_billing:=public.resolve_ai_billing_account(p_organization_id);
  if v_billing is null or not public.ai_billing_execution_allowed(p_organization_id,v_billing) then return 'denied'; end if;
  insert into public.ai_credit_reservations(id,organization_id,origin_workspace_id,actor_user_id,idempotency_key,model_id,reserved_credits,meter_resource,metadata)
    values(p_operation_id,v_billing,p_organization_id,p_actor_id,encode(sha256(p_operation_id::text::bytea),'hex'),'pending',1,'knowledge_embeddings',
      jsonb_build_object('metering','bundled_knowledge','purpose',p_purpose));
  if public.begin_billed_ai_execution(p_operation_id,p_organization_id,p_actor_id)<>'started' then raise exception 'Knowledge embedding admission changed'; end if;
  return 'admitted';
end;
$$;
revoke all on function public.admit_knowledge_embedding(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.admit_knowledge_embedding(uuid,uuid,uuid,text) to service_role;

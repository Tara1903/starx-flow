-- Apply deal changes, lead projection, sequence stop and audit event together.
create or replace function public.update_crm_deal_atomic(
  p_organization_id uuid, p_actor_id uuid, p_deal_id uuid, p_patch jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_old public.crm_deals%rowtype;
  v_new public.crm_deals%rowtype;
  v_stage public.crm_stages%rowtype;
  v_lead_status text;
  v_now timestamptz := clock_timestamp();
begin
  select * into v_old from public.crm_deals
    where id = p_deal_id and organization_id = p_organization_id for update;
  if not found then return jsonb_build_object('code', 'NOT_FOUND'); end if;

  if p_patch ? 'stage_id' then
    select * into v_stage from public.crm_stages
      where id = (p_patch->>'stage_id')::uuid and organization_id = p_organization_id;
    if not found or (p_patch ? 'pipeline_id' and
      (p_patch->>'pipeline_id')::uuid is distinct from v_stage.pipeline_id) then
      return jsonb_build_object('code', 'INVALID_STAGE');
    end if;
    v_lead_status := case
      when v_stage.is_won then 'converted'
      when v_stage.is_lost then 'lost'
      when v_stage.slug = 'new' then 'new'
      when v_stage.slug = 'contacted' then 'contacted'
      else 'qualified'
    end;
  elsif p_patch ? 'pipeline_id' then
    return jsonb_build_object('code', 'INVALID_STAGE');
  end if;

  if p_patch ? 'owner_id' and p_patch->>'owner_id' is not null
    and (p_patch->>'owner_id')::uuid <> p_actor_id
    and not exists (select 1 from public.organization_members
      where organization_id = p_organization_id
        and user_id = (p_patch->>'owner_id')::uuid) then
    return jsonb_build_object('code', 'INVALID_OWNER');
  end if;

  update public.crm_deals set
    title = case when p_patch ? 'title' then p_patch->>'title' else title end,
    owner_id = case when p_patch ? 'owner_id' then (p_patch->>'owner_id')::uuid else owner_id end,
    value = case when p_patch ? 'value' then (p_patch->>'value')::numeric else value end,
    currency = case when p_patch ? 'currency' then p_patch->>'currency' else currency end,
    expected_close_at = case when p_patch ? 'expected_close_at'
      then (p_patch->>'expected_close_at')::timestamptz else expected_close_at end,
    lost_reason = case when p_patch ? 'lost_reason' then p_patch->>'lost_reason' else lost_reason end,
    stage_id = case when v_stage.id is not null then v_stage.id else stage_id end,
    pipeline_id = case when v_stage.id is not null then v_stage.pipeline_id else pipeline_id end,
    probability = case when p_patch ? 'probability' then (p_patch->>'probability')::integer
      when v_stage.id is not null then v_stage.probability else probability end,
    status = case when p_patch ? 'status' then p_patch->>'status'
      when v_stage.id is not null then case when v_stage.is_won then 'won'
        when v_stage.is_lost then 'lost' else 'open' end else status end,
    updated_at = v_now
  where id = p_deal_id and organization_id = p_organization_id
  returning * into v_new;

  if v_stage.id is not null or p_patch ? 'status' or p_patch ? 'owner_id' or p_patch ? 'value' then
    update public.leads set
      pipeline_id = case when v_stage.id is not null then v_stage.pipeline_id else pipeline_id end,
      stage_id = case when v_stage.id is not null then v_stage.id else stage_id end,
      status = case when v_stage.id is not null then v_lead_status
        when v_new.status = 'won' and p_patch ? 'status' then 'converted'
        when v_new.status = 'lost' and p_patch ? 'status' then 'lost'
        else status end,
      owner_id = case when p_patch ? 'owner_id' then v_new.owner_id else owner_id end,
      deal_value = case when p_patch ? 'value' then v_new.value else deal_value end,
      updated_at = v_now
    where id = v_new.lead_id and organization_id = p_organization_id;
    if not found then raise exception 'CRM_LINKED_LEAD_MISSING'; end if;
  end if;

  if v_new.status in ('won', 'lost') then
    update public.crm_sequence_enrollments set status = 'stopped', next_run_at = null,
      updated_at = v_now
    where organization_id = p_organization_id and lead_id = v_new.lead_id and status = 'active';
  end if;

  if v_new.stage_id is distinct from v_old.stage_id then
    insert into public.crm_activities (
      organization_id, lead_id, deal_id, actor_id, activity_type, title, body, metadata
    ) values (
      p_organization_id, v_new.lead_id, v_new.id, p_actor_id, 'stage_change',
      'Deal "' || v_new.title || '" moved to ' || v_stage.name,
      case when v_new.lost_reason is not null then 'Reason: ' || v_new.lost_reason else null end,
      jsonb_build_object('fromStageId', v_old.stage_id, 'toStageId', v_new.stage_id,
        'stageName', v_stage.name, 'value', v_new.value)
    );
  end if;
  return jsonb_build_object('code', 'UPDATED', 'deal', to_jsonb(v_new));
end;
$$;

revoke all on function public.update_crm_deal_atomic(uuid, uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.update_crm_deal_atomic(uuid, uuid, uuid, jsonb)
  to service_role;

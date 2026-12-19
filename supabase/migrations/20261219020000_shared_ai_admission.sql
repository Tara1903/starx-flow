-- One commercial quota across a verified billing parent and its workspaces.
-- Keep originating organization_id for tenant attribution. New AI usage records
-- pin the billing account at admission, even if workspace ownership changes later.
alter table public.usage_records add column if not exists billing_organization_id uuid;
create index if not exists idx_ai_usage_billing_period
  on public.usage_records(billing_organization_id, recorded_at)
  where billing_organization_id is not null and metric_type in ('ai_requests','ai_conversations');

create function public.resolve_ai_billing_account(p_organization_id uuid)
returns uuid language plpgsql stable security invoker set search_path = public, pg_temp as $$
declare
  v_settings jsonb;
  v_parent uuid;
begin
  select settings into v_settings from public.organizations where id=p_organization_id;
  if not found then return null; end if;
  if nullif(btrim(v_settings->>'billingOrganizationId'),'') is null then return p_organization_id; end if;
  begin
    v_parent := (v_settings->>'billingOrganizationId')::uuid;
  exception when invalid_text_representation then return null;
  end;
  if v_parent = p_organization_id then return p_organization_id; end if;
  if exists (select 1 from public.organizations where id=v_parent) and exists (
    select 1 from public.organization_members child
    join public.organization_members parent on parent.user_id=child.user_id and parent.role='owner'
    where child.organization_id=p_organization_id and child.role='owner' and parent.organization_id=v_parent
  ) then return v_parent; end if;
  -- A configured inheritance link with no verified common owner cannot silently
  -- become a fresh independent allowance.
  return null;
end;
$$;

create function public.get_billed_ai_period_totals(p_billing_id uuid, p_start timestamptz, p_end timestamptz)
returns table(metric_type text, total bigint) language sql stable security invoker set search_path = public, pg_temp as $$
  select u.metric_type, coalesce(sum(u.quantity),0)::bigint
  from public.usage_records u
  where u.metric_type in ('ai_requests','ai_conversations') and u.recorded_at>=p_start and u.recorded_at<p_end
    and (u.billing_organization_id=p_billing_id or (u.billing_organization_id is null and u.organization_id in (
      select id from public.organizations where id=p_billing_id or
        (lower(btrim(settings->>'billingOrganizationId'))=p_billing_id::text and public.resolve_ai_billing_account(id)=p_billing_id))))
  group by u.metric_type;
$$;

create function public.admit_billed_ai_turn(
  p_organization_id uuid, p_actor_id uuid, p_expected_plan text,
  p_requests_limit integer, p_conversations_limit integer,
  p_operation_id uuid, p_staff boolean
) returns text language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_billing uuid;
  v_plan text;
  v_now timestamptz;
  v_month timestamp;
  v_requests bigint;
  v_conversations bigint;
  v_key text;
  v_subscription record;
  v_override record;
  v_request_limit integer := p_requests_limit;
  v_conversation_limit integer := p_conversations_limit;
  v_pack_id uuid;
  v_source text := 'included';
begin
  if p_organization_id is null or p_actor_id is null or p_operation_id is null or p_staff is null or
      p_requests_limit is null or p_requests_limit < -1 or p_conversations_limit is null or p_conversations_limit < -1 then
    raise exception 'Invalid AI admission';
  end if;
  -- Lock the originating membership and organization while resolving inheritance.
  perform 1 from public.organization_members where organization_id=p_organization_id and user_id=p_actor_id
    and (role='owner' or (p_staff and role in ('admin','member'))) for share;
  if not found then return 'workspace_changed'; end if;
  perform 1 from public.organizations where id=p_organization_id for share;
  if not found then return 'workspace_changed'; end if;
  v_billing := public.resolve_ai_billing_account(p_organization_id);
  if v_billing is null then return 'workspace_changed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ai-turn-quota:' || v_billing::text, 0));
  select plan into v_plan from public.organizations where id=v_billing for share;
  perform 1 from public.organization_members where organization_id in (p_organization_id,v_billing) and role='owner' for share;
  if not found or v_plan is distinct from p_expected_plan or public.resolve_ai_billing_account(p_organization_id) is distinct from v_billing then
    return 'workspace_changed';
  end if;
  if exists (select 1 from public.organizations where id in (p_organization_id,v_billing)
    and nullif(btrim(settings->>'archivedAt'),'') is not null) then return 'workspace_changed'; end if;
  v_now := clock_timestamp();
  select status, trial_ends_at, grace_period_ends_at, is_reviewer_exempt into v_subscription
    from public.subscriptions where organization_id=v_billing order by updated_at desc limit 1 for share;
  if found and not coalesce(v_subscription.is_reviewer_exempt,false) and v_billing <> '16d2ff94-4ff4-4909-a93b-25ffcb12df29'::uuid then
    if coalesce(v_subscription.status,'') not in ('active','trialing','past_due','grace_period') or
       (v_subscription.status='trialing' and v_subscription.trial_ends_at<=v_now) or
       (v_subscription.status in ('past_due','grace_period') and
        (v_subscription.grace_period_ends_at is null or v_subscription.grace_period_ends_at<=v_now)) then
      return 'workspace_changed';
    end if;
  end if;
  if v_billing <> p_organization_id and lower(btrim(v_plan)) not in ('growth','pro')
    and not coalesce(v_subscription.is_reviewer_exempt,false) then return 'workspace_changed'; end if;
  -- Active audited overrides are authoritative for the included allowance.
  for v_override in select resource, override_value from (select distinct on (resource) resource, override_value
    from public.entitlement_overrides where organization_id=v_billing and revoked_at is null
      and (expires_at is null or expires_at>v_now) and resource in ('ai_credits_per_month','ai_requests','ai_conversations')
      and jsonb_typeof(override_value)='number' and override_value::text ~ '^-?[0-9]{1,9}$'
    order by resource, created_at desc, id desc) latest order by case when resource='ai_credits_per_month' then 0 else 1 end, resource
  loop
    if v_override.override_value::text::integer < -1 then return 'workspace_changed'; end if;
    if v_override.resource in ('ai_credits_per_month','ai_requests') then v_request_limit := v_override.override_value::text::integer; end if;
    if v_override.resource in ('ai_credits_per_month','ai_conversations') then v_conversation_limit := v_override.override_value::text::integer; end if;
  end loop;
  v_key := encode(sha256(p_operation_id::text::bytea),'hex');
  if exists (select 1 from public.usage_records where organization_id=p_organization_id and metric_type='ai_requests' and idempotency_key=v_key) then
    return 'duplicate';
  end if;
  v_month := date_trunc('month', v_now at time zone 'UTC');
  select coalesce(sum(total) filter (where metric_type='ai_requests'),0),
         coalesce(sum(total) filter (where metric_type='ai_conversations'),0)
  into v_requests,v_conversations from public.get_billed_ai_period_totals(v_billing,
    v_month at time zone 'UTC', (v_month + interval '1 month') at time zone 'UTC');
  if (v_request_limit>=0 and v_requests>=v_request_limit) or (v_conversation_limit>=0 and v_conversations>=v_conversation_limit) then
    -- Previously purchased credits remain usable independently of checkout availability.
    if lower(btrim(v_plan)) not in ('single_platform','single-platform','single','starter','growth','pro') then return 'limit_reached'; end if;
    select id into v_pack_id from public.subscription_addons where organization_id=v_billing
      and kind='consumption_pack' and resource='ai_credits' and status='active' and remaining_quantity>0
      and (expires_at is null or expires_at>v_now)
      order by expires_at asc nulls last, created_at, id limit 1 for update;
    if not found then return 'limit_reached'; end if;
    update public.subscription_addons set remaining_quantity=remaining_quantity-1,
      status=case when remaining_quantity=1 then 'exhausted' else status end, updated_at=v_now where id=v_pack_id;
    v_source := 'addon_pack';
  end if;
  -- Existing contract counts admitted turns even when provider execution later fails.
  insert into public.usage_records(user_id,organization_id,billing_organization_id,metric_type,quantity,recorded_at,idempotency_key)
  values (p_actor_id,p_organization_id,v_billing,'ai_requests',1,v_now,v_key),
         (p_actor_id,p_organization_id,v_billing,'ai_conversations',1,v_now,v_key);
  insert into public.usage_ledger(organization_id,workspace_id,actor_user_id,resource,delta,source,idempotency_key,reference_id)
    values(v_billing,p_organization_id,p_actor_id,'ai_credits',-1,v_source,v_key,v_pack_id::text);
  return 'admitted';
end;
$$;

-- Existing customer and Fleet callers share the same account lock and ledger.
create or replace function public.admit_workspace_ai_turn(
  p_organization_id uuid, p_owner_id uuid, p_expected_plan text,
  p_requests_limit integer, p_conversations_limit integer
) returns text language sql security invoker set search_path = public, pg_temp as $$
  select public.admit_billed_ai_turn(p_organization_id,p_owner_id,p_expected_plan,p_requests_limit,p_conversations_limit,gen_random_uuid(),false);
$$;
revoke all on function public.resolve_ai_billing_account(uuid) from public, anon, authenticated;
grant execute on function public.resolve_ai_billing_account(uuid) to service_role;
revoke all on function public.get_billed_ai_period_totals(uuid,timestamptz,timestamptz) from public, anon, authenticated;
grant execute on function public.get_billed_ai_period_totals(uuid,timestamptz,timestamptz) to service_role;
revoke all on function public.admit_billed_ai_turn(uuid,uuid,text,integer,integer,uuid,boolean) from public, anon, authenticated;
grant execute on function public.admit_billed_ai_turn(uuid,uuid,text,integer,integer,uuid,boolean) to service_role;
revoke all on function public.admit_workspace_ai_turn(uuid,uuid,text,integer,integer) from public, anon, authenticated;
grant execute on function public.admit_workspace_ai_turn(uuid,uuid,text,integer,integer) to service_role;

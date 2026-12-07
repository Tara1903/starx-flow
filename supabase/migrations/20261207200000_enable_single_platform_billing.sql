-- Forward-only additive migration: enable verified Single Platform ($19/mo, $190/yr)
-- billing activation, workspace plan synchronization, and channel-bound checkout reservations.

alter table public.creem_workspace_checkouts
  add column if not exists selected_platform text
  check (selected_platform in ('whatsapp', 'instagram', 'messenger', 'email', 'web_chat'));

drop function if exists public.reserve_creem_workspace_checkout(uuid, uuid, text, text, text);

create or replace function public.reserve_creem_workspace_checkout(
  p_organization_id uuid,
  p_user_id uuid,
  p_mode text,
  p_product_id text,
  p_discount_code text,
  p_selected_platform text default null
)
returns public.creem_workspace_checkouts
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_checkout public.creem_workspace_checkouts;
begin
  perform 1 from public.organizations where id = p_organization_id for update;
  if not found or not exists (
    select 1 from public.organization_members where organization_id = p_organization_id
      and user_id = p_user_id and role = 'owner'
  ) then return null; end if;

  if exists (
    select 1 from public.subscriptions where organization_id = p_organization_id
      and billing_provider = 'creem' and provider_subscription_id is not null
      and status in ('active', 'trialing', 'past_due', 'unpaid', 'paused', 'incomplete')
  ) then return null; end if;

  insert into public.creem_workspace_checkouts (
    organization_id, mode, user_id, product_id, discount_code, selected_platform
  )
  values (
    p_organization_id, p_mode, p_user_id, p_product_id, p_discount_code, p_selected_platform
  )
  on conflict (organization_id, mode) do nothing;

  select * into v_checkout from public.creem_workspace_checkouts
  where organization_id = p_organization_id and mode = p_mode;
  return v_checkout;
end;
$$;

revoke all on function public.reserve_creem_workspace_checkout(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.reserve_creem_workspace_checkout(uuid, uuid, text, text, text, text) to service_role;

create or replace function public.apply_verified_billing_subscription(
  p_provider text,
  p_provider_subscription_id text,
  p_organization_id uuid,
  p_user_id uuid,
  p_provider_customer_id text,
  p_provider_product_id text,
  p_plan_id text,
  p_billing_cycle text,
  p_status text,
  p_amount_minor bigint,
  p_period_start timestamptz,
  p_period_end timestamptz,
  p_cancel_at timestamptz,
  p_cancel_at_period_end boolean,
  p_event_at timestamptz
)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_existing public.subscriptions%rowtype;
  v_org_id uuid;
  v_owner_id uuid;
  v_clean_status text;
  v_clean_cycle text;
begin
  v_clean_status := case lower(coalesce(p_status, ''))
    when 'canceled' then 'cancelled'
    else lower(coalesce(p_status, ''))
  end;
  v_clean_cycle := case lower(coalesce(p_billing_cycle, 'monthly'))
    when 'annual' then 'annual'
    else 'monthly'
  end;

  if p_provider is distinct from 'creem'
     or (p_plan_id is not null and p_plan_id not in ('single_platform', 'starter', 'growth', 'pro'))
     or (p_period_end is not null and p_period_start is not null and p_period_end < p_period_start)
     or p_provider_subscription_id is null or length(trim(p_provider_subscription_id)) = 0
     or p_event_at is null
     or v_clean_status not in ('active', 'trialing', 'past_due', 'paused', 'cancelled', 'expired', 'unpaid', 'revoked', 'incomplete') then
    return 'invalid';
  end if;

  -- Serialize writes to the same workspace, including separate checkout subscriptions.
  select coalesce(p_organization_id, (
    select organization_id from public.subscriptions
    where billing_provider = 'creem' and provider_subscription_id = p_provider_subscription_id
  )) into v_org_id;
  perform 1 from public.organizations where id = v_org_id for update;

  perform pg_advisory_xact_lock(hashtextextended('billing-sub:' || p_provider || ':' || p_provider_subscription_id, 0));

  select * into v_existing
  from public.subscriptions
  where billing_provider = p_provider
    and provider_subscription_id = p_provider_subscription_id
  for update;

  if found then
    if (p_organization_id is not null and p_organization_id is distinct from v_existing.organization_id)
       or (p_user_id is not null and p_user_id is distinct from v_existing.user_id)
       or v_existing.organization_id is null then
      return 'ownership_mismatch';
    end if;
    if v_existing.provider_event_at is not null and p_event_at <= v_existing.provider_event_at then
      return 'stale';
    end if;
    v_org_id := v_existing.organization_id;
    v_owner_id := v_existing.user_id;
  else
    if p_organization_id is null or p_user_id is null
       or p_plan_id not in ('single_platform', 'starter', 'growth', 'pro')
       or (p_amount_minor is not null and p_amount_minor < 0)
       or p_period_start is null or p_period_end is null
       or p_period_end < p_period_start then
      return 'invalid';
    end if;
    v_org_id := p_organization_id;
    v_owner_id := p_user_id;
  end if;

  if not exists (
    select 1 from public.organization_members
    where organization_id = v_org_id and user_id = v_owner_id and role = 'owner'
  ) then
    return 'ownership_mismatch';
  end if;

  if v_clean_status in ('active', 'trialing') and exists (
    select 1 from public.subscriptions
    where organization_id = v_org_id and billing_provider = 'creem'
      and provider_subscription_id is distinct from p_provider_subscription_id
      and status in ('active', 'trialing', 'past_due', 'paused', 'unpaid', 'incomplete')
  ) then
    return 'subscription_conflict';
  end if;

  if v_existing.id is null then
    -- Retain historical rows while retiring replaced manual entitlements.
    if v_clean_status in ('active', 'trialing') then
      update public.subscriptions
      set status = 'cancelled',
          cancelled_at = p_event_at,
          updated_at = clock_timestamp()
      where organization_id = v_org_id
        and (
          billing_provider <> p_provider
          or provider_subscription_id is distinct from p_provider_subscription_id
        )
        and status in ('active', 'trialing');
    end if;

    insert into public.subscriptions (
      user_id, organization_id, billing_provider,
      provider_customer_id, provider_subscription_id, provider_product_id,
      plan_id, billing_cycle, status, amount, currency,
      current_period_start, current_period_end, trial_end, cancel_at, cancel_at_period_end,
      provider_event_at, updated_at
    ) values (
      v_owner_id, v_org_id, p_provider,
      p_provider_customer_id, p_provider_subscription_id, p_provider_product_id,
      p_plan_id, v_clean_cycle, v_clean_status,
      coalesce(p_amount_minor::numeric / 100, 0), 'USD',
      p_period_start, p_period_end, case when v_clean_status = 'trialing' then p_period_end end,
      p_cancel_at, coalesce(p_cancel_at_period_end, false),
      p_event_at, clock_timestamp()
    );
  else
    update public.subscriptions
    set provider_customer_id = coalesce(p_provider_customer_id, provider_customer_id),
        provider_product_id = coalesce(p_provider_product_id, provider_product_id),
        plan_id = coalesce(nullif(p_plan_id, 'free'), plan_id),
        billing_cycle = coalesce(v_clean_cycle, billing_cycle),
        status = v_clean_status,
        amount = coalesce(p_amount_minor::numeric / 100, amount),
        current_period_start = coalesce(p_period_start, current_period_start),
        current_period_end = coalesce(p_period_end, current_period_end),
        trial_end = case when v_clean_status = 'trialing' then coalesce(p_period_end, trial_end) else trial_end end,
        cancel_at = p_cancel_at,
        cancel_at_period_end = coalesce(p_cancel_at_period_end, false),
        cancelled_at = case when v_clean_status in ('cancelled', 'expired', 'revoked') then p_event_at else null end,
        provider_event_at = p_event_at,
        updated_at = clock_timestamp()
    where id = v_existing.id;
  end if;

  update public.organizations
  set plan = coalesce((
    select plan_id from public.subscriptions
    where organization_id = v_org_id
      and billing_provider in ('creem', 'legacy_manual', 'polar')
      and status in ('active', 'trialing')
      and plan_id in ('single_platform', 'starter', 'growth', 'pro')
    order by case billing_provider when 'creem' then 1 when 'legacy_manual' then 2 else 3 end,
             coalesce(provider_event_at, updated_at) desc
    limit 1
  ), 'free'),
  updated_at = clock_timestamp()
  where id = v_org_id;

  return 'applied';
end;
$$;

revoke all on function public.apply_verified_billing_subscription(
  text, text, uuid, uuid, text, text, text, text, text, bigint,
  timestamptz, timestamptz, timestamptz, boolean, timestamptz
) from public, anon, authenticated;
grant execute on function public.apply_verified_billing_subscription(
  text, text, uuid, uuid, text, text, text, text, text, bigint,
  timestamptz, timestamptz, timestamptz, boolean, timestamptz
) to service_role;

begin;

-- Recover abandoned webhook deliveries and fence completion against a reclaimed lease.
alter table public.billing_webhook_events add column if not exists claim_token uuid;

create or replace function public.claim_creem_webhook_event(p_event_id text, p_event_type text)
returns table (claim_token uuid, current_status text)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_token uuid := gen_random_uuid();
begin
  insert into public.billing_webhook_events as event (event_id, provider, event_type, claim_token)
  values (p_event_id, 'creem', p_event_type, v_token)
  on conflict (event_id) do update
    set status = 'processing', claim_token = v_token, received_at = clock_timestamp(),
        processed_at = null, error_message = null
    where event.provider = 'creem' and event.event_type = p_event_type
      and (event.status = 'failed'
        or (event.status = 'processing' and event.received_at < clock_timestamp() - interval '2 minutes'))
  returning event.claim_token, event.status
    into claim_token, current_status;
  if not found then
    select event.status into current_status from public.billing_webhook_events event
    where event.event_id = p_event_id and event.provider = 'creem' and event.event_type = p_event_type;
  end if;
  return next;
end;
$$;

create or replace function public.finish_creem_webhook_event(
  p_event_id text, p_claim_token uuid, p_error text
)
returns boolean
language sql
security invoker
set search_path = public, pg_temp
as $$
  with finished as (
    update public.billing_webhook_events
    set status = case when p_error is null then 'processed' else 'failed' end,
        processed_at = case when p_error is null then clock_timestamp() end,
        error_message = left(p_error, 500),
        claim_token = null
    where event_id = p_event_id and provider = 'creem' and status = 'processing'
      and claim_token = p_claim_token
    returning 1
  )
  select exists (select 1 from finished);
$$;

-- Use both Creem's order and transaction references to reconcile historical invoices.
create or replace function public.reconcile_creem_invoice_status(
  p_order_id text, p_transaction_id text, p_subscription_id text, p_status text, p_refund_minor bigint
)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_invoice public.invoices%rowtype;
begin
  if p_status not in ('refunded', 'partially_refunded', 'disputed') then return 'invalid'; end if;

  select * into v_invoice from public.invoices
  where billing_provider = 'creem'
    and (provider_order_id = p_order_id or provider_order_id = p_transaction_id or provider_invoice_id = p_transaction_id)
    and (p_subscription_id is null or provider_subscription_id = p_subscription_id)
  order by (provider_order_id = p_order_id) desc nulls last, created_at, id
  limit 1 for update;

  if not found then return 'missing'; end if;
  if p_status = 'refunded' and p_refund_minor < v_invoice.amount * 100 then
    p_status := 'partially_refunded';
  end if;
  if v_invoice.status = 'disputed' or (v_invoice.status = 'refunded' and p_status = 'partially_refunded') then
    return 'applied';
  end if;
  update public.invoices set status = p_status where id = v_invoice.id;
  return 'applied';
end;
$$;

revoke all on function public.claim_creem_webhook_event(text, text) from public, anon, authenticated;
grant execute on function public.claim_creem_webhook_event(text, text) to service_role;
revoke all on function public.finish_creem_webhook_event(text, uuid, text) from public, anon, authenticated;
grant execute on function public.finish_creem_webhook_event(text, uuid, text) to service_role;
revoke all on function public.reconcile_creem_invoice_status(text, text, text, text, bigint) from public, anon, authenticated;
grant execute on function public.reconcile_creem_invoice_status(text, text, text, text, bigint) to service_role;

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
     or (p_plan_id is not null and p_plan_id not in ('starter', 'growth', 'pro'))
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
       or p_plan_id not in ('starter', 'growth', 'pro')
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
      and plan_id in ('starter', 'growth', 'pro')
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
  text, text, uuid, uuid, text, text, text, text, text, bigint, timestamptz, timestamptz, timestamptz, boolean, timestamptz
) from public, anon, authenticated;
grant execute on function public.apply_verified_billing_subscription(
  text, text, uuid, uuid, text, text, text, text, text, bigint, timestamptz, timestamptz, timestamptz, boolean, timestamptz
) to service_role;


-- Platform administrators can manage existing manual entitlements for one owned workspace.
create or replace function public.set_manual_workspace_billing(
  p_organization_id uuid, p_owner_id uuid, p_plan text, p_status text
)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_plan text;
  v_status text;
begin
  select plan into v_plan from public.organizations where id = p_organization_id for update;
  if not found or not exists (
    select 1 from public.organization_members where organization_id = p_organization_id
      and user_id = p_owner_id and role = 'owner'
  ) then return 'not_found'; end if;

  if exists (
    select 1 from public.subscriptions where organization_id = p_organization_id
      and billing_provider = 'creem' and provider_subscription_id is not null
      and status in ('active', 'trialing', 'past_due', 'unpaid', 'paused', 'incomplete')
  ) then return 'provider_managed'; end if;

  if p_plan is not null and p_plan not in ('free', 'starter', 'growth', 'pro') then return 'invalid'; end if;
  if p_status is not null and p_status not in ('active', 'trial', 'paused', 'cancelled') then return 'invalid'; end if;

  select coalesce(p_plan, s.plan_id), coalesce(p_status, s.status)
  into v_plan, v_status
  from public.subscriptions s
  where s.organization_id = p_organization_id and s.billing_provider in ('legacy_manual', 'none')
  order by s.updated_at desc nulls last, s.id
  limit 1;
  v_plan := coalesce(v_plan, p_plan, 'free');
  v_status := coalesce(v_status, p_status, case when v_plan = 'free' then 'trial' else 'active' end);

  update public.subscriptions set status = 'cancelled', cancelled_at = clock_timestamp(), updated_at = clock_timestamp()
  where organization_id = p_organization_id
    and billing_provider in ('legacy_manual', 'none') and status in ('active', 'trial', 'trialing');
  insert into public.subscriptions (user_id, organization_id, billing_provider, plan_id, status)
  values (p_owner_id, p_organization_id, 'legacy_manual', v_plan, v_status);
  update public.organizations
  set plan = case when v_status in ('active', 'trialing') then v_plan else 'free' end, updated_at = clock_timestamp()
  where id = p_organization_id;

  return 'applied';
end;
$$;
revoke all on function public.set_manual_workspace_billing(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.set_manual_workspace_billing(uuid, uuid, text, text) to service_role;

-- One provider checkout at a time per workspace and environment.
create table if not exists public.creem_workspace_checkouts (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  mode text not null check (mode in ('live', 'test')),
  request_id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  product_id text not null,
  discount_code text,
  checkout_id text,
  primary key (organization_id, mode)
);
alter table public.creem_workspace_checkouts enable row level security;
revoke all on table public.creem_workspace_checkouts from public, anon, authenticated;
grant select, insert, update, delete on table public.creem_workspace_checkouts to service_role;

create or replace function public.reserve_creem_workspace_checkout(
  p_organization_id uuid, p_user_id uuid, p_mode text, p_product_id text, p_discount_code text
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

  insert into public.creem_workspace_checkouts (organization_id, mode, user_id, product_id, discount_code)
  values (p_organization_id, p_mode, p_user_id, p_product_id, p_discount_code)
  on conflict (organization_id, mode) do nothing;
  select * into v_checkout from public.creem_workspace_checkouts
  where organization_id = p_organization_id and mode = p_mode;
  return v_checkout;
end;
$$;
revoke all on function public.reserve_creem_workspace_checkout(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.reserve_creem_workspace_checkout(uuid, uuid, text, text, text) to service_role;

commit;

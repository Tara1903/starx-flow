-- Forward-only migration: Permanently retire active Polar billing execution paths
-- Preserves all historical financial records, polar_* audit columns/tables, and legacy_manual entitlements.

-- 1. Set non-Polar defaults on subscriptions & invoices
alter table public.subscriptions alter column billing_provider set default 'none';
alter table public.invoices alter column billing_provider set default 'creem';

-- Safely re-tag any remaining unbound free/trial rows that still carry the legacy 'polar' default
update public.subscriptions
set billing_provider = 'none',
    updated_at = clock_timestamp()
where billing_provider = 'polar'
  and polar_subscription_id is null
  and provider_subscription_id is null
  and plan_id = 'free'
  and status in ('trial', 'cancelled', 'expired');

-- 2. Revoke execution privileges on any legacy Polar webhook/mutation RPCs (additive & conditional)
do $retire_polar_rpcs$
begin
  if to_regprocedure('public.claim_polar_webhook_event(text,text,integer)') is not null then
    revoke all on function public.claim_polar_webhook_event(text, text, integer)
      from public, anon, authenticated, service_role;
  end if;

  if to_regprocedure('public.record_verified_polar_paid_order(text,uuid,uuid,uuid,bigint,text,timestamptz)') is not null then
    revoke all on function public.record_verified_polar_paid_order(text, uuid, uuid, uuid, bigint, text, timestamptz)
      from public, anon, authenticated, service_role;
  end if;

  if to_regprocedure('public.apply_verified_polar_subscription(uuid,uuid,uuid,text,text,text,text,bigint,timestamptz,timestamptz,timestamptz,timestamptz)') is not null then
    revoke all on function public.apply_verified_polar_subscription(uuid, uuid, uuid, text, text, text, text, bigint, timestamptz, timestamptz, timestamptz, timestamptz)
      from public, anon, authenticated, service_role;
  end if;

  if to_regprocedure('public.record_verified_polar_workspace_order(text,uuid,uuid,uuid,uuid,bigint,text,timestamptz)') is not null then
    revoke all on function public.record_verified_polar_workspace_order(text, uuid, uuid, uuid, uuid, bigint, text, timestamptz)
      from public, anon, authenticated, service_role;
  end if;
end;
$retire_polar_rpcs$;

-- 3. Restrict active webhook mutation RPCs exclusively to Creem (reject new 'polar' writes fail-closed)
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

  if p_provider is null or p_provider <> 'creem'
     or p_provider_subscription_id is null or length(trim(p_provider_subscription_id)) = 0
     or p_event_at is null
     or v_clean_status not in ('active', 'trialing', 'past_due', 'paused', 'cancelled', 'expired', 'unpaid', 'revoked', 'incomplete') then
    return 'invalid';
  end if;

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

  if v_existing.id is null then
    -- Retire any previous active/trialing subscription on this workspace (legacy_manual, historical polar, or prior creem sub) cleanly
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
      current_period_start, current_period_end, cancel_at, cancel_at_period_end,
      provider_event_at, updated_at
    ) values (
      v_owner_id, v_org_id, p_provider,
      p_provider_customer_id, p_provider_subscription_id, p_provider_product_id,
      p_plan_id, v_clean_cycle, v_clean_status,
      coalesce(p_amount_minor::numeric / 100, 0), 'USD',
      p_period_start, p_period_end, p_cancel_at, coalesce(p_cancel_at_period_end, false),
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

create or replace function public.record_verified_billing_order(
  p_provider text,
  p_order_id text,
  p_invoice_id text,
  p_user_id uuid,
  p_organization_id uuid,
  p_provider_subscription_id text,
  p_total_minor bigint,
  p_currency text,
  p_paid_at timestamptz,
  p_receipt_url text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_invoice public.invoices;
  v_subscription_id uuid;
begin
  if p_provider is null or p_provider <> 'creem'
     or p_order_id is null or length(trim(p_order_id)) = 0
     or p_user_id is null or p_organization_id is null
     or p_total_minor is null or p_total_minor < 0
     or upper(coalesce(p_currency, '')) <> 'USD'
     or p_paid_at is null then
    return jsonb_build_object('status', 'invalid');
  end if;

  if not exists (
    select 1 from public.organization_members
    where organization_id = p_organization_id and user_id = p_user_id and role = 'owner'
  ) then
    return jsonb_build_object('status', 'ownership_mismatch');
  end if;

  if p_provider_subscription_id is not null then
    select id into v_subscription_id
    from public.subscriptions
    where organization_id = p_organization_id
      and billing_provider = p_provider
      and provider_subscription_id = p_provider_subscription_id
    limit 1;

    if not found and exists (
      select 1 from public.subscriptions
      where billing_provider = p_provider
        and provider_subscription_id = p_provider_subscription_id
        and organization_id is distinct from p_organization_id
    ) then
      return jsonb_build_object('status', 'ownership_mismatch');
    end if;
  end if;

  insert into public.invoices (
    user_id, organization_id, subscription_id,
    billing_provider, provider_subscription_id, provider_order_id, provider_invoice_id,
    amount, currency, status, paid_at, receipt_url
  ) values (
    p_user_id, p_organization_id, v_subscription_id,
    p_provider, p_provider_subscription_id, trim(p_order_id), coalesce(nullif(trim(p_invoice_id), ''), trim(p_order_id)),
    p_total_minor::numeric / 100, upper(p_currency), 'paid', p_paid_at, p_receipt_url
  )
  on conflict (billing_provider, provider_order_id) where provider_order_id is not null do nothing
  returning * into v_invoice;

  if found then
    return jsonb_build_object('status', 'recorded', 'invoiceId', v_invoice.id);
  end if;

  select * into v_invoice
  from public.invoices
  where billing_provider = p_provider and provider_order_id = trim(p_order_id);

  if v_invoice.organization_id is distinct from p_organization_id
     or v_invoice.amount is distinct from (p_total_minor::numeric / 100) then
    raise exception 'Existing billing invoice conflicts with verified workspace or amount';
  end if;

  return jsonb_build_object('status', 'duplicate', 'invoiceId', v_invoice.id);
end;
$$;

revoke all on function public.record_verified_billing_order(
  text, text, text, uuid, uuid, text, bigint, text, timestamptz, text
) from public, anon, authenticated;
grant execute on function public.record_verified_billing_order(
  text, text, text, uuid, uuid, text, bigint, text, timestamptz, text
) to service_role;

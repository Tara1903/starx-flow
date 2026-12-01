-- Forward-only migration: Provider-agnostic billing architecture with Creem Merchant of Record
-- Preserves all historical financial records and resolves unbound legacy paid entitlements safely.

-- 1. Extend subscriptions with provider-agnostic billing columns (preserving historical polar_* / stripe_* columns)
alter table public.subscriptions add column if not exists organization_id uuid references public.organizations(id);
alter table public.subscriptions add column if not exists provider_customer_id text;
alter table public.subscriptions add column if not exists provider_subscription_id text;
alter table public.subscriptions add column if not exists provider_product_id text;
alter table public.subscriptions add column if not exists provider_price_id text;
alter table public.subscriptions add column if not exists provider_event_at timestamptz;
alter table public.subscriptions add column if not exists cancel_at_period_end boolean not null default false;

alter table public.subscriptions drop constraint if exists subscriptions_user_id_key;
alter table public.subscriptions drop constraint if exists subscriptions_billing_provider_check;
alter table public.subscriptions drop constraint if exists subscriptions_status_check;

-- Backfill provider-agnostic identifiers from existing historical Polar records without fabricating missing IDs
update public.subscriptions
set
  provider_customer_id = coalesce(provider_customer_id, polar_customer_id),
  provider_subscription_id = coalesce(provider_subscription_id, polar_subscription_id),
  provider_product_id = coalesce(provider_product_id, polar_product_id),
  provider_price_id = coalesce(provider_price_id, polar_price_id)
where billing_provider = 'polar'
  and (
    polar_customer_id is not null
    or polar_subscription_id is not null
    or polar_product_id is not null
    or polar_price_id is not null
  );

-- Resolve unbound legacy active/trialing paid rows (no external provider IDs) cleanly:
-- Only bind when the row user is an owner of an existing organization on that matching paid plan.
-- Never fabricate Creem/Polar IDs and never delete existing active owner entitlements.
do $reconcile_legacy$
declare
  v_row record;
  v_matching_org_id uuid;
  v_match_count integer;
begin
  for v_row in
    select s.id, s.user_id, s.plan_id, s.status, s.organization_id
    from public.subscriptions s
    where s.status in ('active', 'trialing')
      and s.polar_subscription_id is null
      and s.provider_subscription_id is null
      and coalesce(s.stripe_subscription_id, '') = ''
      and s.billing_provider in ('polar', 'stripe')
  loop
    if v_row.organization_id is not null then
      update public.subscriptions
      set billing_provider = 'legacy_manual',
          updated_at = clock_timestamp()
      where id = v_row.id;
    else
      select count(*), min(o.id)
      into v_match_count, v_matching_org_id
      from public.organization_members m
      join public.organizations o on o.id = m.organization_id
      where m.user_id = v_row.user_id
        and m.role = 'owner'
        and o.plan = v_row.plan_id;

      if v_match_count = 1 and v_matching_org_id is not null then
        update public.subscriptions
        set organization_id = v_matching_org_id,
            billing_provider = 'legacy_manual',
            updated_at = clock_timestamp()
        where id = v_row.id;
      elsif v_row.plan_id = 'free' then
        update public.subscriptions
        set billing_provider = 'none',
            updated_at = clock_timestamp()
        where id = v_row.id;
      end if;
    end if;
  end loop;

  -- Cleanly mark free trial rows that previously defaulted to billing_provider = 'polar' with no provider ID
  update public.subscriptions
  set billing_provider = 'none',
      updated_at = clock_timestamp()
  where billing_provider = 'polar'
    and polar_subscription_id is null
    and provider_subscription_id is null
    and status = 'trial'
    and plan_id = 'free';
end;
$reconcile_legacy$;

-- Re-synchronize organizations.plan projection for workspaces with verified active/legacy entitlements
update public.organizations o
set plan = sub.plan_id,
    updated_at = clock_timestamp()
from (
  select distinct on (s.organization_id)
    s.organization_id,
    s.plan_id
  from public.subscriptions s
  where s.organization_id is not null
    and s.billing_provider in ('creem', 'legacy_manual', 'polar')
    and s.status in ('active', 'trialing')
    and s.plan_id in ('starter', 'growth', 'pro')
  order by s.organization_id,
    case s.billing_provider when 'creem' then 1 when 'polar' then 2 else 3 end,
    coalesce(s.provider_event_at, s.updated_at, now()) desc
) sub
where o.id = sub.organization_id
  and o.plan is distinct from sub.plan_id;

create unique index if not exists subscriptions_creem_workspace_unique
  on public.subscriptions (organization_id)
  where organization_id is not null and billing_provider = 'creem' and status in ('active', 'trialing');

create unique index if not exists subscriptions_provider_sub_uidx
  on public.subscriptions (billing_provider, provider_subscription_id)
  where provider_subscription_id is not null;

-- 2. Extend invoices with provider-agnostic columns & receipt link
alter table public.invoices add column if not exists organization_id uuid references public.organizations(id);
alter table public.invoices add column if not exists provider_order_id text;
alter table public.invoices add column if not exists provider_invoice_id text;
alter table public.invoices add column if not exists provider_subscription_id text;
alter table public.invoices add column if not exists receipt_url text;

alter table public.invoices drop constraint if exists invoices_billing_provider_check;
alter table public.invoices drop constraint if exists invoices_status_check;

update public.invoices
set
  provider_order_id = coalesce(provider_order_id, polar_order_id),
  provider_invoice_id = coalesce(provider_invoice_id, polar_invoice_id),
  provider_subscription_id = coalesce(provider_subscription_id, polar_subscription_id)
where billing_provider = 'polar'
  and (
    polar_order_id is not null
    or polar_invoice_id is not null
    or polar_subscription_id is not null
  );

create unique index if not exists invoices_provider_order_uidx
  on public.invoices (billing_provider, provider_order_id)
  where provider_order_id is not null;

create index if not exists invoices_workspace_created_idx
  on public.invoices (organization_id, created_at desc);

-- 3. Provider-agnostic webhook event ledger (service_role only)
create table if not exists public.billing_webhook_events (
  id uuid default gen_random_uuid() primary key,
  event_id text not null unique,
  provider text not null default 'creem',
  event_type text not null,
  status text not null default 'processing',
  received_at timestamptz not null default clock_timestamp(),
  processed_at timestamptz,
  error_message text
);

alter table public.billing_webhook_events enable row level security;

drop policy if exists "Service role full access to billing webhook events" on public.billing_webhook_events;
create policy "Service role full access to billing webhook events"
  on public.billing_webhook_events for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

revoke all on table public.billing_webhook_events from public, anon, authenticated;

-- 4. Atomic claim helper for idempotent webhook processing
create or replace function public.claim_billing_webhook_event(
  p_event_id text,
  p_provider text,
  p_event_type text
)
returns table (claimed boolean, current_status text)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_existing public.billing_webhook_events%rowtype;
begin
  if p_event_id is null or length(trim(p_event_id)) = 0 then
    return query select false, 'invalid'::text;
    return;
  end if;

  insert into public.billing_webhook_events (event_id, provider, event_type, status, received_at)
  values (trim(p_event_id), coalesce(nullif(trim(p_provider), ''), 'creem'), p_event_type, 'processing', clock_timestamp())
  on conflict (event_id) do nothing;

  if found then
    return query select true, 'processing'::text;
    return;
  end if;

  select * into v_existing
  from public.billing_webhook_events
  where event_id = trim(p_event_id)
  for update;

  if v_existing.status = 'failed' then
    update public.billing_webhook_events
    set status = 'processing',
        event_type = p_event_type,
        error_message = null,
        received_at = clock_timestamp()
    where id = v_existing.id;
    return query select true, 'retrying'::text;
    return;
  end if;

  return query select false, coalesce(v_existing.status, 'processed');
end;
$$;

revoke all on function public.claim_billing_webhook_event(text, text, text) from public, anon, authenticated;
grant execute on function public.claim_billing_webhook_event(text, text, text) to service_role;

-- 5. Workspace plan mutation protection trigger
create or replace function public.reject_client_workspace_plan_change()
returns trigger language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if new.plan is distinct from old.plan and current_user not in ('service_role', 'postgres') then
    raise exception 'Workspace plan is managed by billing';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_workspace_plan on public.organizations;
create trigger protect_workspace_plan
before update on public.organizations
for each row execute function public.reject_client_workspace_plan_change();

-- 6. Atomic verified subscription state processor (provider-agnostic, owner-verified, stale-safe)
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

  if p_provider is null or p_provider not in ('creem', 'polar')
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
    -- Retire any previous active/trialing subscription on this workspace (legacy_manual, polar, or prior creem sub) cleanly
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
    order by case billing_provider when 'creem' then 1 when 'polar' then 2 else 3 end,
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

-- 7. Atomic verified invoice/order receipt writer (idempotent, tenant-validated)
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
  if p_provider is null or p_provider not in ('creem', 'polar')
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

create or replace function public.link_billing_workspace_invoices()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if new.organization_id is not null and new.provider_subscription_id is not null then
    update public.invoices
    set subscription_id = new.id
    where organization_id = new.organization_id
      and billing_provider = new.billing_provider
      and provider_subscription_id = new.provider_subscription_id
      and subscription_id is null;
  end if;
  return new;
end;
$$;

drop trigger if exists link_billing_workspace_invoices on public.subscriptions;
create trigger link_billing_workspace_invoices
after insert or update of organization_id, provider_subscription_id
on public.subscriptions
for each row execute function public.link_billing_workspace_invoices();

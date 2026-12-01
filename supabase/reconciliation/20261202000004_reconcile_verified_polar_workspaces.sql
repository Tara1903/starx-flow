-- Private draft. Apply only through the reviewed reconciliation procedure.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';
set local search_path = public, extensions, pg_catalog, pg_temp;
lock table public.organizations,public.subscriptions,public.invoices in share row exclusive mode;
do $preflight$
begin
  if to_regclass('public.organizations') is null then raise exception 'Missing prerequisite public.organizations'; end if;
  if to_regclass('public.organization_members') is null then raise exception 'Missing prerequisite public.organization_members'; end if;
  if to_regclass('public.subscriptions') is null then raise exception 'Missing prerequisite public.subscriptions'; end if;
  if to_regclass('public.invoices') is null then raise exception 'Missing prerequisite public.invoices'; end if;
  if to_regclass('public.polar_webhook_events') is null then raise exception 'Missing prerequisite public.polar_webhook_events'; end if;
  if to_regprocedure('public.record_verified_polar_workspace_order(text,uuid,uuid,uuid,uuid,bigint,text,timestamptz)') is not null then raise exception 'Unexpected existing function record_verified_polar_workspace_order(text,uuid,uuid,uuid,uuid,bigint,text,timestamptz)'; end if;
  if exists(select 1 from public.invoices where billing_provider='polar' and polar_order_id is not null) then raise exception 'Existing paid Polar invoices require provider ownership review'; end if;
  if exists(select 1 from public.subscriptions where polar_subscription_id is not null group by polar_subscription_id having count(*)>1) then raise exception 'Duplicate Polar subscription ids require owner review'; end if;
  if not exists(select 1 from pg_index where indrelid='public.invoices'::regclass and indisunique and pg_get_indexdef(indexrelid) ilike '%(polar_order_id)%WHERE (polar_order_id IS NOT NULL)%') then raise exception 'Missing Polar invoice replay index'; end if;
end;
$preflight$;

-- Historical personal subscriptions remain unbound and never grant a workspace plan.
alter table public.subscriptions add column if not exists organization_id uuid references public.organizations(id);
alter table public.subscriptions add column if not exists provider_event_at timestamptz;

-- Populate only from the owner-reviewed provider-to-workspace evidence.
-- Empty by default. An incomplete or inconsistent map aborts the transaction.
create temporary table reviewed_polar_bindings (
  polar_subscription_id text primary key,
  organization_id uuid not null,
  user_id uuid not null,
  plan_id text not null check (plan_id in ('starter', 'growth', 'pro')),
  provider_event_at timestamptz not null
) on commit drop;
-- OWNER_REVIEWED_POLAR_BINDINGS

do $verify_bindings$
begin
  if exists (
    select 1
    from pg_temp.reviewed_polar_bindings m
    where not exists (
      select 1 from public.subscriptions s
      join public.organization_members o
        on o.organization_id=m.organization_id and o.user_id=m.user_id and o.role='owner'
      where s.polar_subscription_id=m.polar_subscription_id and s.user_id=m.user_id
        and s.billing_provider='polar' and s.status in ('active','trialing')
        and s.plan_id=m.plan_id and (s.organization_id is null or s.organization_id=m.organization_id)
    )
  ) then
    raise exception 'Provider-verified migration has an invalid subscription, plan or owner mapping';
  end if;

  if exists (
    select 1 from public.subscriptions s
    where s.billing_provider='polar' and s.status in ('active','trialing')
      and s.polar_subscription_id is not null
      and not exists (select 1 from pg_temp.reviewed_polar_bindings m where m.polar_subscription_id=s.polar_subscription_id)
  ) or exists (
    select 1 from public.subscriptions s
    where s.billing_provider='polar' and s.status in ('active','trialing')
      and s.polar_subscription_id is null
      and not exists (
        select 1 from public.organization_members om
        join public.organizations o on o.id=om.organization_id
        where om.user_id=s.user_id and om.role='owner' and o.plan=s.plan_id
      )
  ) or exists (
    select 1 from public.organizations o where o.plan is distinct from 'free'
      and not exists (select 1 from pg_temp.reviewed_polar_bindings m where m.organization_id=o.id and m.plan_id=o.plan)
      and not exists (
        select 1 from public.subscriptions s
        join public.organization_members om on om.user_id=s.user_id and om.role='owner' and om.organization_id=o.id
        where s.status in ('active','trialing') and s.plan_id=o.plan
      )
  ) then
    raise exception 'Provider-verified migration requires complete paid subscription and workspace plan mappings';
  end if;

  if exists (select 1 from pg_temp.reviewed_polar_bindings group by organization_id having count(*)>1) then
    raise exception 'Provider-verified migration maps more than one active Polar subscription to a workspace';
  end if;
end;
$verify_bindings$;

-- Safeguard unbound legacy entitlements without fabricating provider identifiers:
-- bind matching owner-level active paid rows cleanly as 'legacy_manual' and mark free trial rows 'none'.
update public.subscriptions s
set organization_id = matched.organization_id,
    billing_provider = 'legacy_manual',
    updated_at = clock_timestamp()
from (
  select distinct on (s2.id) s2.id as sub_id, o.id as organization_id
  from public.subscriptions s2
  join public.organization_members om on om.user_id = s2.user_id and om.role = 'owner'
  join public.organizations o on o.id = om.organization_id and o.plan = s2.plan_id
  where s2.billing_provider = 'polar'
    and s2.polar_subscription_id is null
    and s2.status in ('active', 'trialing')
    and s2.plan_id in ('starter', 'growth', 'pro')
  order by s2.id, o.updated_at desc nulls last
) matched
where s.id = matched.sub_id;

update public.subscriptions
set billing_provider = 'none',
    updated_at = clock_timestamp()
where billing_provider = 'polar'
  and polar_subscription_id is null
  and status = 'trial'
  and plan_id = 'free';

update public.subscriptions s
set organization_id=m.organization_id,
    provider_event_at=greatest(s.provider_event_at,m.provider_event_at)
from pg_temp.reviewed_polar_bindings m
where s.polar_subscription_id=m.polar_subscription_id and s.user_id=m.user_id;
alter table public.subscriptions drop constraint if exists subscriptions_user_id_key;
create unique index if not exists subscriptions_polar_workspace_unique
  on public.subscriptions (organization_id)
  where organization_id is not null and billing_provider = 'polar' and status in ('active', 'trialing');
create unique index if not exists subscriptions_polar_id_unique
  on public.subscriptions (polar_subscription_id) where polar_subscription_id is not null;
alter table public.organizations alter column plan set default 'free';
-- Existing unbound purchases require explicit owner reconciliation before granting workspace quota.
-- Existing plan projections are preserved. Abort before any DDL on unmapped paid state.

-- Plan columns are server-maintained compatibility projections for existing readers.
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
create trigger protect_workspace_plan before update on public.organizations
for each row execute function public.reject_client_workspace_plan_change();

create or replace function public.apply_verified_polar_subscription(
  p_subscription_id uuid, p_organization_id uuid, p_user_id uuid,
  p_customer_id text, p_product_id text, p_plan_id text, p_status text,
  p_amount_minor bigint, p_period_start timestamptz, p_period_end timestamptz,
  p_cancel_at timestamptz, p_event_at timestamptz
)
returns text language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_existing public.subscriptions%rowtype;
  v_org_id uuid;
  v_owner_id uuid;
begin
  if p_subscription_id is null or p_event_at is null or
     p_status not in ('active', 'trialing', 'past_due', 'paused', 'cancelled', 'revoked', 'incomplete') then
    return 'invalid';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('polar-sub:' || p_subscription_id::text, 0));
  select * into v_existing from public.subscriptions
    where polar_subscription_id = p_subscription_id::text for update;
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
    if p_organization_id is null or p_user_id is null or p_customer_id is null or
       p_product_id is null or p_plan_id not in ('starter', 'growth', 'pro') or
       p_amount_minor is null or p_amount_minor < 0 or p_period_start is null or p_period_end is null or
       p_period_end <= p_period_start then return 'invalid'; end if;
    v_org_id := p_organization_id;
    v_owner_id := p_user_id;
  end if;
  if not exists (select 1 from public.organization_members
      where organization_id = v_org_id and user_id = v_owner_id and role = 'owner') then
    return 'ownership_mismatch';
  end if;
  if p_status not in ('cancelled', 'revoked') and
     (p_customer_id is null or p_product_id is null or p_plan_id not in ('starter', 'growth', 'pro') or
      p_amount_minor is null or p_amount_minor < 0 or p_period_start is null or p_period_end is null or
      p_period_end <= p_period_start) then return 'invalid'; end if;

  if v_existing.id is null then
    insert into public.subscriptions(user_id, organization_id, billing_provider, polar_customer_id,
      polar_subscription_id, polar_product_id, plan_id, status, amount, currency,
      current_period_start, current_period_end, cancel_at, provider_event_at, updated_at)
    values (v_owner_id, v_org_id, 'polar', p_customer_id, p_subscription_id::text,
      p_product_id, p_plan_id, p_status, p_amount_minor::numeric / 100, 'USD',
      p_period_start, p_period_end, p_cancel_at, p_event_at, clock_timestamp());
  else
    update public.subscriptions set
      polar_customer_id = coalesce(p_customer_id, polar_customer_id),
      polar_product_id = coalesce(p_product_id, polar_product_id),
      plan_id = coalesce(p_plan_id, plan_id), status = p_status,
      amount = coalesce(p_amount_minor::numeric / 100, amount),
      current_period_start = coalesce(p_period_start, current_period_start),
      current_period_end = coalesce(p_period_end, current_period_end),
      cancel_at = p_cancel_at,
      cancelled_at = case when p_status in ('cancelled', 'revoked') then p_event_at else null end,
      provider_event_at = p_event_at, updated_at = clock_timestamp()
    where id = v_existing.id;
  end if;
  update public.organizations set plan = coalesce((
    select plan_id from public.subscriptions
    where organization_id = v_org_id and billing_provider = 'polar' and status in ('active', 'trialing')
    order by provider_event_at desc limit 1
  ), 'free'), updated_at = clock_timestamp()
  where id = v_org_id;
  return 'applied';
end;
$$;
revoke all on function public.apply_verified_polar_subscription(uuid, uuid, uuid, text, text, text, text, bigint, timestamptz, timestamptz, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_verified_polar_subscription(uuid, uuid, uuid, text, text, text, text, bigint, timestamptz, timestamptz, timestamptz, timestamptz) to service_role;

alter table public.invoices add column if not exists organization_id uuid references public.organizations(id);
alter table public.invoices add column if not exists polar_subscription_id text;
create index if not exists invoices_workspace_created_idx on public.invoices(organization_id, created_at desc);
do $legacy$
begin
  if to_regprocedure('public.record_verified_polar_paid_order(text,uuid,uuid,uuid,bigint,text,timestamptz)') is not null then
    revoke execute on function public.record_verified_polar_paid_order(text, uuid, uuid, uuid, bigint, text, timestamptz) from service_role;
  end if;
end;
$legacy$;

create function public.record_verified_polar_workspace_order(
  p_event_id text, p_order_id uuid, p_user_id uuid, p_organization_id uuid,
  p_subscription_id uuid, p_total_minor bigint, p_currency text, p_paid_at timestamptz
)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_event_id uuid;
  v_invoice public.invoices;
  v_subscription_id uuid;
begin
  if p_event_id is null or length(p_event_id) not between 1 and 255 or
    p_order_id is null or p_user_id is null or p_organization_id is null or p_subscription_id is null or
    p_total_minor is null or p_total_minor < 0 or p_currency is distinct from 'USD' or p_paid_at is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  if not exists(select 1 from public.organization_members
    where organization_id = p_organization_id and user_id = p_user_id and role = 'owner') then
    return jsonb_build_object('status', 'ownership_mismatch');
  end if;
  select id into v_subscription_id from public.subscriptions
  where organization_id = p_organization_id and user_id = p_user_id
    and polar_subscription_id = p_subscription_id::text;
  if not found and exists(select 1 from public.subscriptions
    where polar_subscription_id = p_subscription_id::text) then
    return jsonb_build_object('status', 'ownership_mismatch');
  end if;

  insert into public.polar_webhook_events(event_id, event_type, status, received_at, processed_at)
  values (p_event_id, 'order.paid', 'processed', clock_timestamp(), clock_timestamp())
  on conflict(event_id) do update set status = 'processed', processed_at = excluded.processed_at, error_message = null
  where polar_webhook_events.status <> 'processed' and polar_webhook_events.event_type = 'order.paid'
  returning id into v_event_id;
  if v_event_id is null then return jsonb_build_object('status', 'duplicate'); end if;

  insert into public.invoices(user_id, organization_id, subscription_id, polar_subscription_id,
    billing_provider, polar_order_id, amount, currency, status, paid_at)
  values (p_user_id, p_organization_id, v_subscription_id, p_subscription_id::text,
    'polar', p_order_id::text, p_total_minor::numeric / 100, p_currency, 'paid', p_paid_at)
  on conflict(polar_order_id) where polar_order_id is not null do nothing returning * into v_invoice;
  if found then return jsonb_build_object('status', 'recorded'); end if;
  select * into v_invoice from public.invoices where polar_order_id = p_order_id::text;
  if v_invoice.user_id is distinct from p_user_id or v_invoice.organization_id is distinct from p_organization_id or
    v_invoice.polar_subscription_id is distinct from p_subscription_id::text or
    v_invoice.amount is distinct from (p_total_minor::numeric / 100) or
    upper(v_invoice.currency) is distinct from p_currency or v_invoice.billing_provider is distinct from 'polar' then
    raise exception 'Existing Polar invoice requires reconciliation';
  end if;
  return jsonb_build_object('status', 'duplicate');
end;
$$;
revoke all on function public.record_verified_polar_workspace_order(text, uuid, uuid, uuid, uuid, bigint, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.record_verified_polar_workspace_order(text, uuid, uuid, uuid, uuid, bigint, text, timestamptz)
  to service_role;

create function public.link_polar_workspace_invoices()
returns trigger language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if new.organization_id is not null and new.polar_subscription_id is not null then
    update public.invoices set subscription_id = new.id
    where organization_id = new.organization_id and user_id = new.user_id
      and polar_subscription_id = new.polar_subscription_id and subscription_id is null;
  end if;
  return new;
end;
$$;
create trigger link_polar_workspace_invoices after insert or update of organization_id, polar_subscription_id
on public.subscriptions for each row execute function public.link_polar_workspace_invoices();

commit;

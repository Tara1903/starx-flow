-- Historical personal subscriptions remain unbound and never grant a workspace plan.
alter table public.subscriptions add column if not exists organization_id uuid references public.organizations(id);
alter table public.subscriptions add column if not exists provider_event_at timestamptz;
alter table public.subscriptions drop constraint if exists subscriptions_user_id_key;
create unique index if not exists subscriptions_polar_workspace_unique
  on public.subscriptions (organization_id)
  where organization_id is not null and billing_provider = 'polar' and status in ('active', 'trialing');
create unique index if not exists subscriptions_polar_id_unique
  on public.subscriptions (polar_subscription_id) where polar_subscription_id is not null;
alter table public.organizations alter column plan set default 'free';
-- Existing unbound purchases require explicit owner reconciliation before granting workspace quota.
update public.organizations set plan = 'free', updated_at = clock_timestamp()
where plan is distinct from 'free';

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

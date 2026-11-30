create function public.record_verified_polar_paid_order(
  p_event_id text, p_order_id uuid, p_user_id uuid, p_subscription_id uuid,
  p_total_minor bigint, p_currency text, p_paid_at timestamptz
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_event_id uuid;
  v_invoice public.invoices;
  v_subscription_id uuid;
begin
  if p_event_id is null or length(p_event_id) not between 1 and 255 or
    p_order_id is null or p_user_id is null or p_subscription_id is null or
    p_total_minor is null or p_total_minor < 0 or p_currency is distinct from 'USD' or p_paid_at is null then
    return jsonb_build_object('status', 'invalid');
  end if;

  insert into public.polar_webhook_events (event_id, event_type, status, received_at, processed_at)
  values (p_event_id, 'order.paid', 'processed', clock_timestamp(), clock_timestamp())
  on conflict (event_id) do update
  set status = 'processed', processed_at = excluded.processed_at, error_message = null
  where polar_webhook_events.status <> 'processed' and polar_webhook_events.event_type = 'order.paid'
  returning id into v_event_id;
  if v_event_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;

  select id into v_subscription_id from public.subscriptions
    where user_id = p_user_id and polar_subscription_id = p_subscription_id::text;
  insert into public.invoices (
    user_id, subscription_id, billing_provider, polar_order_id, amount, currency, status, paid_at
  ) values (
    p_user_id, v_subscription_id, 'polar', p_order_id::text, p_total_minor::numeric / 100,
    p_currency, 'paid', p_paid_at
  ) on conflict (polar_order_id) where polar_order_id is not null do nothing
  returning * into v_invoice;
  if found then
    return jsonb_build_object('status', 'recorded');
  end if;

  select * into v_invoice from public.invoices where polar_order_id = p_order_id::text;
  if v_invoice.user_id is distinct from p_user_id or v_invoice.amount is distinct from (p_total_minor::numeric / 100)
    or upper(v_invoice.currency) is distinct from p_currency or v_invoice.billing_provider is distinct from 'polar' then
    raise exception 'Existing Polar invoice requires reconciliation';
  end if;
  return jsonb_build_object('status', 'duplicate');
end;
$$;

revoke all on function public.record_verified_polar_paid_order(text, uuid, uuid, uuid, bigint, text, timestamptz)
from public, anon, authenticated;
grant execute on function public.record_verified_polar_paid_order(text, uuid, uuid, uuid, bigint, text, timestamptz) to service_role;

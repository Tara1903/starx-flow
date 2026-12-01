-- Private draft. Apply only through the reviewed reconciliation procedure.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';
set local search_path = public, extensions, pg_catalog, pg_temp;
lock table public.appointments in share row exclusive mode;
do $preflight$
begin
  if to_regprocedure('public.book_appointment_atomic(uuid,uuid,uuid,text,text,text,text,timestamptz,timestamptz,text,text,text,text,text)') is not null then raise exception 'Unexpected existing function book_appointment_atomic(uuid,uuid,uuid,text,text,text,text,timestamptz,timestamptz,text,text,text,text,text)'; end if;
  if exists(select 1 from public.appointments where organization_id is not null and status in ('scheduled','confirmed') and (start_time is null or end_time is null or end_time <= start_time)) then raise exception 'Invalid active booking ranges require owner review'; end if;
  if exists(
    select 1 from (
      select start_time,max(end_time) over(partition by organization_id order by start_time,end_time
        rows between unbounded preceding and 1 preceding) previous_end
      from public.appointments where organization_id is not null and status in ('scheduled','confirmed')
    ) slots where previous_end > start_time
  ) then raise exception 'Overlapping active bookings require owner review'; end if;
end;
$preflight$;

-- All booking surfaces share a workspace calendar. Fail the migration if existing
-- active rows already overlap so conflicts are resolved before enforcing the invariant.
create extension if not exists btree_gist;

alter table public.appointments
  add constraint no_overlapping_workspace_appointments
  exclude using gist (
    organization_id with =,
    tstzrange(start_time, end_time, '[)') with &&
  ) where (organization_id is not null and status in ('scheduled', 'confirmed'));

alter table public.appointments
  add column booking_request_key text,
  add column booking_request_hash text;

create unique index appointments_workspace_request_key
  on public.appointments (organization_id, booking_request_key) where booking_request_key is not null;

create function public.book_appointment_atomic(
  p_user_id uuid,
  p_org_id uuid,
  p_lead_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_service_name text,
  p_start_time timestamptz,
  p_end_time timestamptz,
  p_timezone text,
  p_notes text,
  p_status text,
  p_request_key text default null,
  p_request_hash text default null
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_appointment public.appointments;
begin
  if p_user_id is null or p_org_id is null or p_start_time is null or p_end_time is null
    or p_start_time >= p_end_time or p_status is null or p_status not in ('scheduled', 'confirmed')
    or ((p_request_key is null) <> (p_request_hash is null)) then
    return jsonb_build_object('success', false, 'error', 'INVALID_RESERVATION');
  end if;

  if not exists (
    select 1 from public.organization_members
    where organization_id = p_org_id and user_id = p_user_id
  ) then
    return jsonb_build_object('success', false, 'error', 'MEMBERSHIP_REQUIRED');
  end if;

  if p_lead_id is not null and not exists (
    select 1 from public.leads where id = p_lead_id and organization_id = p_org_id
  ) then
    return jsonb_build_object('success', false, 'error', 'INVALID_LEAD');
  end if;

  if p_request_key is not null then
    -- Concurrent retries for the same key return the committed row after the
    -- first transaction finishes, including on a different application worker.
    perform pg_advisory_xact_lock(hashtextextended(p_org_id::text || ':' || p_request_key, 0));
    select * into v_appointment from public.appointments
      where organization_id = p_org_id and booking_request_key = p_request_key;
    if found then
      if v_appointment.booking_request_hash is distinct from p_request_hash then
        return jsonb_build_object('success', false, 'error', 'IDEMPOTENCY_KEY_REUSED');
      end if;
      return jsonb_build_object(
        'success', true, 'deduplicated', true,
        'appointment', to_jsonb(v_appointment) - 'booking_request_key' - 'booking_request_hash'
      );
    end if;
  end if;

  -- The exclusion constraints serialize overlapping inserts. They also protect
  -- updates and direct callers, including older clients using the original RPC.
  insert into public.appointments (
    user_id, organization_id, lead_id, customer_name, customer_phone, customer_email,
    service_name, start_time, end_time, timezone, status, notes, booking_request_key, booking_request_hash
  ) values (
    p_user_id, p_org_id, p_lead_id, p_customer_name, p_customer_phone, p_customer_email,
    p_service_name, p_start_time, p_end_time, p_timezone, p_status, p_notes, p_request_key, p_request_hash
  ) returning * into v_appointment;

  return jsonb_build_object(
    'success', true, 'deduplicated', false,
    'appointment', to_jsonb(v_appointment) - 'booking_request_key' - 'booking_request_hash'
  );
exception when exclusion_violation then
  return jsonb_build_object('success', false, 'error', 'SLOT_CONFLICT');
end;
$$;

revoke all on function public.book_appointment_atomic(uuid, uuid, uuid, text, text, text, text, timestamptz, timestamptz, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.book_appointment_atomic(uuid, uuid, uuid, text, text, text, text, timestamptz, timestamptz, text, text, text, text, text)
  to service_role;

commit;

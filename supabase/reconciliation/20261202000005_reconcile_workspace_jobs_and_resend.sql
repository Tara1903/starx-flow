-- Private draft. Apply only through the reviewed reconciliation procedure.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';
set local search_path = public, extensions, pg_catalog, pg_temp;

do $preflight$
begin
  if to_regclass('public.receptionist_jobs') is null then raise exception 'Missing prerequisite public.receptionist_jobs'; end if;
  if to_regclass('public.connected_accounts') is null then raise exception 'Missing prerequisite public.connected_accounts'; end if;
  if to_regclass('public.organization_members') is null then raise exception 'Missing prerequisite public.organization_members'; end if;
  if to_regclass('public.provider_webhook_events') is null then raise exception 'Missing prerequisite public.provider_webhook_events'; end if;
  if to_regclass('public.conversations') is null then raise exception 'Missing prerequisite public.conversations'; end if;
  if to_regclass('public.messages') is null then raise exception 'Missing prerequisite public.messages'; end if;
  if to_regprocedure('public.auth_user_org_ids()') is null then raise exception 'Missing prerequisite auth_user_org_ids()'; end if;
  if to_regprocedure('public.claim_receptionist_jobs(text,integer,integer)') is null then raise exception 'Missing prerequisite claim_receptionist_jobs(text,integer,integer)'; end if;
  if to_regprocedure('public.claim_receptionist_jobs(text,integer,integer,uuid)') is not null then raise exception 'Unexpected existing function claim_receptionist_jobs(text,integer,integer,uuid)'; end if;
  if to_regprocedure('public.receive_resend_email_for_staff(uuid,text,text[],text,text)') is not null then raise exception 'Unexpected existing function receive_resend_email_for_staff(uuid,text,text[],text,text)'; end if;
end;
$preflight$;

-- The application validates staff membership before invoking the scoped worker.
-- Queue writes and worker functions belong to the server role.
DROP POLICY IF EXISTS receptionist_jobs_org_policy ON public.receptionist_jobs;

REVOKE ALL ON public.receptionist_jobs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.receptionist_jobs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.receptionist_jobs TO service_role;

CREATE POLICY receptionist_jobs_staff_read ON public.receptionist_jobs
    FOR SELECT TO authenticated
    USING (organization_id IN (SELECT public.auth_user_org_ids()));

CREATE POLICY receptionist_jobs_service_access ON public.receptionist_jobs
    FOR ALL TO service_role
    USING (true)
    WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_receptionist_jobs_tenant_polling
    ON public.receptionist_jobs (organization_id, scheduled_for, id)
    WHERE status IN ('pending', 'processing');

CREATE FUNCTION public.claim_receptionist_jobs(
    p_worker_id TEXT,
    p_batch_size INTEGER,
    p_lease_seconds INTEGER,
    p_organization_id UUID
)
RETURNS SETOF public.receptionist_jobs
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    WITH available_jobs AS (
        SELECT id
        FROM public.receptionist_jobs
        WHERE (p_organization_id IS NULL OR organization_id = p_organization_id)
          AND (
            (status = 'pending' AND scheduled_for <= clock_timestamp())
            OR (status = 'processing' AND claim_expires_at < clock_timestamp() AND attempts < max_attempts)
          )
        ORDER BY scheduled_for, id
        LIMIT p_batch_size
        FOR UPDATE SKIP LOCKED
    )
    UPDATE public.receptionist_jobs rj
    SET status = 'processing',
        worker_id = p_worker_id,
        attempts = rj.attempts + 1,
        claim_expires_at = clock_timestamp() + (p_lease_seconds * INTERVAL '1 second'),
        updated_at = clock_timestamp()
    FROM available_jobs aj
    WHERE rj.id = aj.id
    RETURNING rj.*;
$$;

-- Preserve the existing scheduler contract for infrastructure workers.
CREATE OR REPLACE FUNCTION public.claim_receptionist_jobs(
    p_worker_id TEXT,
    p_batch_size INTEGER DEFAULT 1,
    p_lease_seconds INTEGER DEFAULT 60
)
RETURNS SETOF public.receptionist_jobs
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT *
    FROM public.claim_receptionist_jobs(p_worker_id, p_batch_size, p_lease_seconds, NULL::uuid);
$$;

REVOKE ALL ON FUNCTION public.claim_receptionist_jobs(TEXT, INTEGER, INTEGER, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_receptionist_jobs(TEXT, INTEGER, INTEGER, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.claim_receptionist_jobs(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_receptionist_jobs(TEXT, INTEGER, INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.complete_receptionist_job(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fail_receptionist_job(UUID, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_receptionist_job(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_receptionist_job(UUID, TEXT, TEXT, INTEGER) TO service_role;

-- Resolve the recipient and persist receipt, conversation and message together.
create function public.receive_resend_email_for_staff(
  p_email_id uuid,
  p_payload_hash text,
  p_recipients text[],
  p_sender_email text,
  p_content text
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_orgs uuid[];
  v_org_id uuid;
  v_owner_id uuid;
  v_event_id uuid;
  v_conversation_id uuid;
begin
  if p_email_id is null or p_payload_hash is null or p_payload_hash !~ '^[a-f0-9]{64}$'
    or p_sender_email is null or length(p_sender_email) not between 3 and 254
    or p_content is null or length(p_content) not between 1 and 16000 then
    return jsonb_build_object('status', 'quarantined');
  end if;

  select array_agg(distinct organization_id) into v_orgs
  from public.connected_accounts where provider = 'resend_email' and status = 'connected'
    and lower(account_identifier) = any(p_recipients);
  if cardinality(v_orgs) is distinct from 1 then
    return jsonb_build_object('status', 'quarantined');
  end if;
  v_org_id := v_orgs[1];

  select user_id into v_owner_id from public.organization_members
  where organization_id = v_org_id and role = 'owner'
  order by created_at, user_id limit 1;
  if not found then
    return jsonb_build_object('status', 'quarantined');
  end if;

  insert into public.provider_webhook_events (provider, event_id, event_type, payload_hash, organization_id, status)
  values ('resend', 'received:' || p_email_id::text, 'email.received', p_payload_hash, v_org_id, 'processed')
  on conflict (provider, event_id) do nothing returning id into v_event_id;
  if v_event_id is null then
    return jsonb_build_object('status', 'duplicate_ignored');
  end if;

  insert into public.conversations (
    user_id, organization_id, customer_name, customer_email, channel, status,
    control_mode, handoff_reason, unread_count, last_message, last_message_at
  ) values (
    v_owner_id, v_org_id, p_sender_email, p_sender_email, 'Email', 'needs_attention',
    'human', 'Incoming email for staff review', 1, p_content, now()
  ) returning id into v_conversation_id;

  insert into public.messages (conversation_id, direction, role, content, status)
  values (v_conversation_id, 'inbound', 'user', p_content, 'delivered');
  return jsonb_build_object('status', 'processed');
end;
$$;

revoke all on function public.receive_resend_email_for_staff(uuid, text, text[], text, text) from public, anon, authenticated;
grant execute on function public.receive_resend_email_for_staff(uuid, text, text[], text, text) to service_role;

create or replace function public.complete_receptionist_job(p_job_id uuid, p_worker_id text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.receptionist_jobs set status = 'completed', completed_at = clock_timestamp(),
    claim_expires_at = null, updated_at = clock_timestamp()
  where id = p_job_id and status = 'processing' and worker_id = p_worker_id
    and claim_expires_at > clock_timestamp();
  return found;
end;
$$;

create or replace function public.fail_receptionist_job(
  p_job_id uuid, p_worker_id text, p_error text, p_retry_delay_seconds integer default 300
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.receptionist_jobs
  set status = case when attempts >= max_attempts then 'failed' else 'pending' end,
    last_error = p_error, claim_expires_at = null, updated_at = clock_timestamp(),
    scheduled_for = case when attempts < max_attempts
      then clock_timestamp() + make_interval(secs => greatest(0, p_retry_delay_seconds)) else scheduled_for end
  where id = p_job_id and status = 'processing' and worker_id = p_worker_id
    and claim_expires_at > clock_timestamp();
  return found;
end;
$$;

create function public.release_unstarted_receptionist_jobs(p_worker_id text, p_job_ids uuid[])
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_released integer;
begin
  update public.receptionist_jobs
  set status = 'pending', worker_id = null, claim_expires_at = null,
    attempts = greatest(0, attempts - 1), updated_at = clock_timestamp()
  where id = any(p_job_ids) and status = 'processing' and worker_id = p_worker_id
    and claim_expires_at > clock_timestamp();
  get diagnostics v_released = row_count;
  return v_released;
end;
$$;

revoke all on function public.release_unstarted_receptionist_jobs(text, uuid[]) from public, anon, authenticated;
grant execute on function public.release_unstarted_receptionist_jobs(text, uuid[]) to service_role;

create or replace function public.claim_receptionist_jobs(
  p_worker_id text, p_batch_size integer, p_lease_seconds integer, p_organization_id uuid
)
returns setof public.receptionist_jobs
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  with expired as (
    select id from public.receptionist_jobs
    where (p_organization_id is null or organization_id = p_organization_id)
      and status = 'processing' and claim_expires_at <= v_now and attempts >= max_attempts
    order by claim_expires_at, id limit p_batch_size for update skip locked
  )
  update public.receptionist_jobs job
  set status = 'failed', claim_expires_at = null, updated_at = clock_timestamp(),
    last_error = 'Final claim expired before completion was recorded. Check provider receipts before retrying.'
  from expired where job.id = expired.id;

  return query
  with available as (
    select id from public.receptionist_jobs
    where (p_organization_id is null or organization_id = p_organization_id)
      and attempts < max_attempts
      and ((status = 'pending' and scheduled_for <= v_now)
        or (status = 'processing' and claim_expires_at <= v_now))
    order by scheduled_for, id limit p_batch_size for update skip locked
  )
  update public.receptionist_jobs job
  set status = 'processing', worker_id = p_worker_id, attempts = job.attempts + 1,
    claim_expires_at = clock_timestamp() + make_interval(secs => p_lease_seconds),
    updated_at = clock_timestamp()
  from available where job.id = available.id returning job.*;
end;
$$;

-- The received email RPC inserts a human-controlled conversation with the
-- subject as the first line of last_message. Keep that subject when staff
-- replies update last_message so subsequent replies retain the same thread.
create function public.preserve_inbound_email_subject()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if new.channel = 'Email' and new.metadata ->> 'emailSubject' is null then
    new.metadata := coalesce(new.metadata, '{}'::jsonb) || jsonb_build_object(
      'emailSubject', left(split_part(coalesce(new.last_message, ''), E'\n', 1), 500)
    );
  end if;
  return new;
end;
$$;

create trigger preserve_inbound_email_subject_before_insert
before insert on public.conversations
for each row execute function public.preserve_inbound_email_subject();

revoke all on function public.preserve_inbound_email_subject() from public, anon, authenticated;

commit;

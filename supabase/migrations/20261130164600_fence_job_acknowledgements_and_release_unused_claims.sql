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

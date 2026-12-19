-- Keep Fleet approval holds outside queue claims and expired-lease cleanup.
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
      and (job_type <> 'agent_execution' or fleet_approval_status is distinct from 'pending')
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
      and (job_type <> 'agent_execution' or fleet_approval_status is distinct from 'pending')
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

revoke all on function public.claim_receptionist_jobs(text, integer, integer, uuid) from public, anon, authenticated;
grant execute on function public.claim_receptionist_jobs(text, integer, integer, uuid) to service_role;

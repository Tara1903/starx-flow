create or replace function public.purge_expired_intake_submissions(p_limit integer default 100)
returns integer
language sql
security invoker
set search_path = ''
as $function$
  with candidates as (
    select s.id
    from public.intake_submissions s
    join public.intake_requests r on r.id = s.request_id and r.organization_id = s.organization_id
    where s.erased_at is null and s.retain_until <= statement_timestamp()
    order by s.retain_until, s.id
    limit least(greatest(coalesce(p_limit, 100), 1), 500)
    for update of s, r skip locked
  ),
  erased as (
    update public.intake_submissions s
    set encrypted_responses = '[ERASED]',
        signature_value = '[ERASED]',
        consent_text_snapshot = '[ERASED]',
        appointment_id = null,
        lead_id = null,
        erased_at = statement_timestamp()
    from candidates
    where s.id = candidates.id
    returning s.id, s.request_id, s.organization_id
  ),
  deidentified as (
    update public.intake_requests r
    set customer_name = 'Erased',
        customer_email = null,
        customer_phone = null,
        appointment_id = null,
        lead_id = null,
        status = 'revoked'
    from erased e
    where r.id = e.request_id and r.organization_id = e.organization_id
    returning r.id, e.id as submission_id, r.organization_id
  ),
  audited as (
    insert into public.intake_audit_logs
      (organization_id, request_id, submission_id, actor_type, action)
    select organization_id, id, submission_id, 'system', 'retention_purged'
    from deidentified
    returning id
  )
  select count(*)::integer from audited;
$function$;

revoke execute on function public.purge_expired_intake_submissions(integer) from public, anon, authenticated;
grant execute on function public.purge_expired_intake_submissions(integer) to service_role;

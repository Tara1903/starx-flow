-- Prioritize due durable work ahead of routine workspace scans. Retain cyclic
-- ordering for idle workspaces and for equally due workloads.
create or replace function public.select_sxie_background_workspaces(p_limit integer,p_slot bigint)
returns table(id uuid) language sql stable security invoker set search_path=public,pg_temp as $$
  with ranked as (
    select o.id, row_number() over(order by o.id)-1 as position, count(*) over() as total
    from public.organizations o
  ), due as (
    select e.organization_id, min(case when e.status='pending' then e.next_attempt_at else e.lease_expires_at end) as due_at
    from public.workspace_event_outbox e
    where e.event_type in ('workflow.step','insight.scan','learning.evaluate','memory.cleanup')
      and ((e.status='pending' and e.attempts < e.max_attempts and e.next_attempt_at <= now())
        or (e.status='processing' and e.lease_expires_at <= now()))
    group by e.organization_id
  )
  select r.id from ranked r
  left join due d on d.organization_id=r.id
  order by d.due_at nulls last,
    mod(r.position - mod(coalesce(p_slot,0), r.total) + r.total, r.total)
  limit greatest(1,least(coalesce(p_limit,10),25));
$$;
revoke all on function public.select_sxie_background_workspaces(integer,bigint) from public,anon,authenticated;
grant execute on function public.select_sxie_background_workspaces(integer,bigint) to service_role;

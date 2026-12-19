-- Correlate existing scheduler transport with authenticated durable execution.
-- This is an operational receipt, not a replacement job queue.
create table public.scheduler_dispatch_receipts (
  id uuid primary key,
  source text not null,
  dispatched_at timestamptz not null default clock_timestamp(),
  pg_net_request_id bigint unique,
  invocation_id uuid,
  accepted_at timestamptz,
  completed_at timestamptz,
  outcome text not null default 'dispatched' check(outcome in ('dispatched','accepted','completed','failed')),
  worker_id text,
  processed integer,
  failed integer
);
alter table public.scheduler_dispatch_receipts enable row level security;
revoke all on table public.scheduler_dispatch_receipts from public,anon,authenticated;
grant select,insert,update,delete on table public.scheduler_dispatch_receipts to service_role;
create index idx_scheduler_dispatch_created on public.scheduler_dispatch_receipts(dispatched_at);

create function public.accept_scheduler_dispatch(p_dispatch_id uuid,p_invocation_id uuid,p_source text)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if p_dispatch_id is null or p_invocation_id is null or p_source is null or length(p_source)>120 then return false; end if;
  insert into public.scheduler_dispatch_receipts(id,source) values(p_dispatch_id,p_source) on conflict(id) do nothing;
  update public.scheduler_dispatch_receipts set invocation_id=p_invocation_id,accepted_at=clock_timestamp(),outcome='accepted'
    where id=p_dispatch_id and source=p_source and outcome='dispatched';
  return found;
end;
$$;

create function public.complete_scheduler_dispatch(p_dispatch_id uuid,p_invocation_id uuid,p_success boolean,p_worker_id text,p_processed integer,p_failed integer)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if p_success is null or (p_processed is not null and p_processed<0) or (p_failed is not null and p_failed<0) then return false; end if;
  update public.scheduler_dispatch_receipts set completed_at=clock_timestamp(),outcome=case when p_success then 'completed' else 'failed' end,
    worker_id=left(p_worker_id,150),processed=p_processed,failed=p_failed
    where id=p_dispatch_id and invocation_id=p_invocation_id and outcome='accepted';
  return found;
end;
$$;

-- Select a stable rotating window across all workspaces. Advancing one position
-- per minute prevents starvation even if an invocation can process only a
-- fraction of the selected window before its budget expires.
create function public.select_sxie_background_workspaces(p_limit integer,p_slot bigint)
returns table(id uuid) language sql stable security invoker set search_path=public,pg_temp as $$
  select o.id from public.organizations o order by o.id
    offset (select coalesce(p_slot % nullif(count(*),0),0) from public.organizations)
    limit greatest(1,least(coalesce(p_limit,10),25));
$$;
revoke all on function public.select_sxie_background_workspaces(integer,bigint) from public,anon,authenticated;
grant execute on function public.select_sxie_background_workspaces(integer,bigint) to service_role;

-- Verified existing minute trigger, using the same stored endpoint, secret,
-- request deadline and infrastructure. pg_net request ID and the authenticated
-- request's dispatch UUID are committed together.
create or replace function public.invoke_starx_receptionist_worker()
returns bigint language plpgsql security definer set search_path=public,vault,net,extensions,pg_temp as $$
declare v_url text; v_secret text; v_request_id bigint; v_dispatch_id uuid:=gen_random_uuid();
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name='starx_cron_url' order by created_at desc limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name='starx_cron_secret' order by created_at desc limit 1;
  if v_url is null or length(trim(v_url))=0 or v_secret is null or length(trim(v_secret))=0 then
    raise warning 'StarX pg_cron: scheduler configuration unavailable'; return null;
  end if;
  select net.http_post(url:=v_url,headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||v_secret,
    'x-starx-service-id','supabase-pg-cron'),body:=jsonb_build_object('source','supabase_pg_cron','triggered_at',clock_timestamp(),'dispatchId',v_dispatch_id),
    timeout_milliseconds:=30000) into v_request_id;
  insert into public.scheduler_dispatch_receipts(id,source,pg_net_request_id) values(v_dispatch_id,'supabase-pg-cron',v_request_id);
  return v_request_id;
end;
$$;

revoke all on function public.accept_scheduler_dispatch(uuid,uuid,text), public.complete_scheduler_dispatch(uuid,uuid,boolean,text,integer,integer), public.invoke_starx_receptionist_worker() from public,anon,authenticated;
grant execute on function public.accept_scheduler_dispatch(uuid,uuid,text),public.complete_scheduler_dispatch(uuid,uuid,boolean,text,integer,integer) to service_role;
grant execute on function public.invoke_starx_receptionist_worker() to postgres,service_role;

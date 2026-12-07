-- Forward-only additive migration: ensure every newly registered user automatically
-- receives a dedicated personal workspace, owner membership, and explicit 7-day trial entitlement
-- so setup, usage metering, and standard Creem checkout work out-of-the-box without manual intervention.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_business_name text;
  v_owner_name text;
  v_business_type text;
  v_slug text;
  v_org_id uuid;
  v_now timestamptz := clock_timestamp();
begin
  v_business_name := coalesce(nullif(trim(new.raw_user_meta_data->>'business_name'), ''), 'My Business');
  v_owner_name := coalesce(nullif(trim(new.raw_user_meta_data->>'owner_name'), ''), 'Owner');
  v_business_type := nullif(trim(new.raw_user_meta_data->>'business_type'), '');

  insert into public.profiles (id, business_name, business_type, owner_name, email)
  values (new.id, v_business_name, v_business_type, v_owner_name, new.email)
  on conflict (id) do update
    set email = coalesce(public.profiles.email, excluded.email);

  if not exists (
    select 1 from public.organization_members m where m.user_id = new.id
  ) then
    v_slug := 'ws-' || substr(new.id::text, 1, 8);

    select id into v_org_id
    from public.organizations
    where slug = v_slug
    limit 1;

    if v_org_id is null then
      insert into public.organizations (name, slug, plan, settings, created_at, updated_at)
      values (
        v_business_name,
        v_slug,
        'free',
        '{"currency": "USD", "timezone": "UTC", "locale": "en"}'::jsonb,
        v_now,
        v_now
      )
      on conflict (slug) do nothing
      returning id into v_org_id;

      if v_org_id is null then
        select id into v_org_id
        from public.organizations
        where slug = v_slug
        limit 1;
      end if;
    end if;

    if v_org_id is not null then
      insert into public.organization_members (organization_id, user_id, role)
      values (v_org_id, new.id, 'owner')
      on conflict (organization_id, user_id) do nothing;

      if not exists (
        select 1 from public.subscriptions s where s.organization_id = v_org_id
      ) then
        insert into public.subscriptions (
          user_id,
          organization_id,
          billing_provider,
          plan_id,
          billing_cycle,
          status,
          amount,
          currency,
          trial_started_at,
          trial_ends_at,
          trial_end,
          created_at
        )
        values (
          new.id,
          v_org_id,
          'none',
          'trial',
          'monthly',
          'trialing',
          0,
          'USD',
          v_now,
          v_now + interval '7 days',
          v_now + interval '7 days',
          v_now
        );
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon;
grant execute on function public.handle_new_user() to postgres, supabase_auth_admin, service_role;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

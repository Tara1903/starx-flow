-- Additive email conversation threading and CRM sequence archival.
-- Existing conversations, jobs, and enrollment rows remain intact.

alter table public.crm_sequences
  add column if not exists archived_at timestamptz;

alter table public.crm_sequence_enrollments
  add column if not exists schedule_generation integer not null default 0;

alter table public.messages drop constraint if exists messages_status_check;
alter table public.messages add constraint messages_status_check
  check (status in ('sending', 'sent', 'delayed', 'delivered', 'bounced', 'read', 'failed'));

create table if not exists public.crm_sequence_email_deliveries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  job_id uuid not null references public.receptionist_jobs(id) on delete cascade,
  enrollment_id uuid not null references public.crm_sequence_enrollments(id) on delete cascade,
  sequence_id uuid not null references public.crm_sequences(id) on delete cascade,
  step_index integer not null check (step_index >= 0),
  recipient_email text not null,
  provider_message_id text,
  rfc_message_id text,
  status text not null default 'sent' check (status in ('sent', 'delayed', 'delivered', 'bounced', 'failed')),
  sent_at timestamptz not null default now(),
  status_updated_at timestamptz not null default now(),
  unique (organization_id, job_id),
  unique (provider_message_id)
);

alter table public.crm_sequence_email_deliveries enable row level security;
revoke all on public.crm_sequence_email_deliveries from public, anon, authenticated;
grant select, insert, update, delete on public.crm_sequence_email_deliveries to service_role;
create index if not exists idx_crm_sequence_email_deliveries_org_sequence
  on public.crm_sequence_email_deliveries(organization_id, sequence_id, sent_at desc);
create index if not exists idx_crm_sequence_email_deliveries_provider
  on public.crm_sequence_email_deliveries(provider_message_id);

create index if not exists idx_crm_sequences_active_org
  on public.crm_sequences(organization_id, is_active, created_at desc)
  where archived_at is null;

create or replace function public.receive_resend_email_for_staff_v2(
  p_email_id uuid,
  p_payload_hash text,
  p_recipients text[],
  p_sender_email text,
  p_content text,
  p_subject text,
  p_message_id text,
  p_in_reply_to text,
  p_references text[]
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
  v_lead_id uuid;
  v_thread_count integer;
begin
  if p_email_id is null or p_payload_hash is null or p_payload_hash !~ '^[a-f0-9]{64}$'
    or p_sender_email is null or length(p_sender_email) not between 3 and 254
    or p_content is null or length(p_content) not between 1 and 16000
    or p_subject is null or length(p_subject) > 500
    or p_message_id is null or length(p_message_id) > 255
    or (p_in_reply_to is not null and length(p_in_reply_to) > 255)
    or coalesce(cardinality(p_references), 0) > 20 then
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
  if not found then return jsonb_build_object('status', 'quarantined'); end if;

  insert into public.provider_webhook_events (provider, event_id, event_type, payload_hash, organization_id, status)
  values ('resend', 'received:' || p_email_id::text, 'email.received', p_payload_hash, v_org_id, 'processed')
  on conflict (provider, event_id) do nothing returning id into v_event_id;
  if v_event_id is null then return jsonb_build_object('status', 'duplicate_ignored'); end if;

  -- Resolve only a same-workspace thread whose customer sender matches this inbound sender.
  select (array_agg(distinct t.conversation_id))[1], count(distinct t.conversation_id)
    into v_conversation_id, v_thread_count
  from public.email_threads t
  join public.conversations c on c.id = t.conversation_id
  where t.organization_id = v_org_id
    and c.organization_id = v_org_id
    and lower(c.customer_email) = lower(p_sender_email)
    and (t.message_id = p_in_reply_to or t.message_id = any(coalesce(p_references, '{}'::text[])));
  if v_thread_count > 1 then
    update public.provider_webhook_events set status = 'ignored', error_message = 'Inbound email thread identity was ambiguous.'
      where id = v_event_id;
    return jsonb_build_object('status', 'quarantined');
  end if;
  if v_thread_count = 0 then
    -- A supplied thread reference that fails authorization must never create a new thread.
    if p_in_reply_to is not null or coalesce(cardinality(p_references), 0) > 0 then
      update public.provider_webhook_events set status = 'ignored', error_message = 'Inbound email thread reference could not be authorized.'
        where id = v_event_id;
      return jsonb_build_object('status', 'quarantined');
    end if;
    insert into public.conversations (
      user_id, organization_id, customer_name, customer_email, channel, status,
      control_mode, handoff_reason, unread_count, last_message, last_message_at, lead_id, metadata
    ) values (
      v_owner_id, v_org_id, p_sender_email, p_sender_email, 'Email', 'needs_attention',
      'human', 'Incoming email for staff review', 1,
      case when p_subject = '' then p_content else p_subject || E'\n' || p_content end,
      now(), null, jsonb_build_object('emailSubject', p_subject)
    ) returning id into v_conversation_id;
  else
    select lead_id into v_lead_id from public.conversations
      where id = v_conversation_id and organization_id = v_org_id;
    update public.conversations set
      status = 'needs_attention', control_mode = 'human',
      handoff_reason = 'Customer replied by email', unread_count = coalesce(unread_count, 0) + 1,
      last_message = case when p_subject = '' then p_content else p_subject || E'\n' || p_content end,
      last_message_at = now(), updated_at = now()
    where id = v_conversation_id and organization_id = v_org_id;
  end if;

  insert into public.messages (conversation_id, direction, role, content, status, external_message_id, email_message_id, in_reply_to)
  values (v_conversation_id, 'inbound', 'user', p_content, 'delivered', p_email_id::text, p_message_id, p_in_reply_to);

  insert into public.email_threads (
    organization_id, conversation_id, lead_id, message_id, in_reply_to,
    references_headers, subject, sender_email, recipient_email
  ) values (
    v_org_id, v_conversation_id, v_lead_id, p_message_id, p_in_reply_to,
    coalesce(p_references, '{}'::text[]), p_subject, p_sender_email, p_recipients[1]
  );

  if v_lead_id is not null then
    update public.crm_sequence_enrollments set status = 'replied', next_run_at = null, updated_at = now()
    where organization_id = v_org_id and lead_id = v_lead_id and status in ('active', 'paused');
  end if;
  return jsonb_build_object('status', 'processed', 'conversation_id', v_conversation_id);
end;
$$;

revoke all on function public.receive_resend_email_for_staff_v2(uuid, text, text[], text, text, text, text, text, text[]) from public, anon, authenticated;
grant execute on function public.receive_resend_email_for_staff_v2(uuid, text, text[], text, text, text, text, text, text[]) to service_role;

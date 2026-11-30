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

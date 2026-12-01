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

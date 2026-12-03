-- ==============================================================================
-- Allow Facebook Messenger across conversations, channel_identities, and leads
-- ==============================================================================

DO $$
DECLARE
  v_con TEXT;
BEGIN
  -- 1. Expand public.conversations.channel check constraint to include 'Messenger'
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
    WHERE c.conrelid = 'public.conversations'::regclass
      AND c.contype = 'c'
      AND a.attname = 'channel'
  LOOP
    EXECUTE format('ALTER TABLE public.conversations DROP CONSTRAINT IF EXISTS %I', v_con);
  END LOOP;

  ALTER TABLE public.conversations
    ADD CONSTRAINT conversations_channel_check
    CHECK (channel IN ('WhatsApp', 'Instagram', 'Messenger', 'SMS', 'Web', 'Email'));

  -- 2. Expand public.channel_identities.channel check constraint to include 'messenger'
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
    WHERE c.conrelid = 'public.channel_identities'::regclass
      AND c.contype = 'c'
      AND a.attname = 'channel'
  LOOP
    EXECUTE format('ALTER TABLE public.channel_identities DROP CONSTRAINT IF EXISTS %I', v_con);
  END LOOP;

  ALTER TABLE public.channel_identities
    ADD CONSTRAINT channel_identities_channel_check
    CHECK (channel IN ('whatsapp', 'web', 'email', 'instagram', 'messenger', 'phone', 'sms'));

  -- 3. Expand public.leads.source check constraint to include 'messenger'
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
    WHERE c.conrelid = 'public.leads'::regclass
      AND c.contype = 'c'
      AND a.attname = 'source'
  LOOP
    EXECUTE format('ALTER TABLE public.leads DROP CONSTRAINT IF EXISTS %I', v_con);
  END LOOP;

  ALTER TABLE public.leads
    ADD CONSTRAINT leads_source_check
    CHECK (source IN (
      'whatsapp',
      'instagram',
      'messenger',
      'sms',
      'web_chat',
      'manual',
      'csv_import',
      'outbound_finder',
      'email',
      'demo_request'
    ));
END $$;

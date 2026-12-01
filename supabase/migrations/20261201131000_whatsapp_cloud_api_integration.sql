-- ==============================================================================
-- STARX-FLOW — WHATSAPP CLOUD API PRODUCTION INTEGRATION (ADDITIVE MIGRATION)
-- Adds delivery receipt tracking, Meta wamid external IDs, contextual replies,
-- error telemetry on public.messages, and fast lookup indexes.
-- ==============================================================================

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS external_message_id TEXT,
  ADD COLUMN IF NOT EXISTS reply_to_external_id TEXT,
  ADD COLUMN IF NOT EXISTS status_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS error_code TEXT,
  ADD COLUMN IF NOT EXISTS error_message TEXT,
  ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

-- Allow 'sending' alongside 'sent', 'delivered', 'read', 'failed' on public.messages.status
DO $$
DECLARE
  v_conname TEXT;
BEGIN
  SELECT c.conname INTO v_conname
  FROM pg_constraint c
  JOIN pg_class t ON c.conrelid = t.oid
  JOIN pg_namespace n ON t.relnamespace = n.oid
  WHERE n.nspname = 'public'
    AND t.relname = 'messages'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) ILIKE '%status%'
    AND pg_get_constraintdef(c.oid) ILIKE '%delivered%'
  LIMIT 1;

  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.messages DROP CONSTRAINT %I', v_conname);
  END IF;

  ALTER TABLE public.messages
    ADD CONSTRAINT messages_status_check
    CHECK (status IN ('sending', 'sent', 'delivered', 'read', 'failed'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_messages_external_id
  ON public.messages(external_message_id)
  WHERE external_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_messages_conversation_external_id
  ON public.messages(conversation_id, external_message_id)
  WHERE external_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_connected_accounts_provider_identifier
  ON public.connected_accounts(provider, account_identifier)
  WHERE status = 'connected';

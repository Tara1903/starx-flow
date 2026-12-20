-- StarX Command 2.0 — Phase 5: Secure Credential Vault (Division 03)
-- Tier 1 encrypted runtime provider credentials ONLY (AI/email).
-- Tier 2 root infrastructure secrets (DATABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
-- ENCRYPTION_KEY, VERCEL_TOKEN, GH secrets) NEVER reside in this table.
-- Category A: service_role only, strict RLS enabled.

CREATE TABLE IF NOT EXISTS public.platform_provider_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_key TEXT NOT NULL CHECK (provider_key IN ('nvidia_ai', 'google_gemini', 'resend_email', 'creem_test')),
  tier TEXT NOT NULL DEFAULT 'tier1_runtime' CHECK (tier = 'tier1_runtime'),
  slot_label TEXT NOT NULL DEFAULT 'primary',
  version INT NOT NULL DEFAULT 1,
  key_version TEXT NOT NULL DEFAULT 'v1',
  encrypted_secret TEXT NOT NULL CHECK (encrypted_secret LIKE 'enc:v1:%' OR encrypted_secret LIKE 'enc:v2:%'),
  secret_fingerprint TEXT NOT NULL,
  last4 TEXT NOT NULL CHECK (char_length(last4) <= 6),
  status TEXT NOT NULL DEFAULT 'pending_probe' CHECK (status IN ('pending_probe', 'active', 'grace', 'revoked', 'failed_probe')),
  probe_status TEXT,
  probe_latency_ms INT,
  last_probed_at TIMESTAMPTZ,
  activated_at TIMESTAMPTZ,
  grace_expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  rotation_note TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_provider_creds_active_slot
  ON public.platform_provider_credentials (provider_key, slot_label)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_provider_creds_lookup
  ON public.platform_provider_credentials (provider_key, status, version DESC);

ALTER TABLE public.platform_provider_credentials ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.platform_provider_credentials FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.platform_provider_credentials TO service_role;

-- Atomic activation RPC: swaps current active credential to 'grace' (7d rollback window)
-- and promotes the verified candidate to 'active' inside a single transaction.
CREATE OR REPLACE FUNCTION public.activate_provider_credential(
  p_credential_id UUID,
  p_grace_hours INT DEFAULT 168
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.platform_provider_credentials%ROWTYPE;
BEGIN
  SELECT * INTO v_row
  FROM public.platform_provider_credentials
  WHERE id = p_credential_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;

  IF v_row.status = 'revoked' THEN
    RETURN 'revoked';
  END IF;

  -- Lock & demote any currently active credential in the same slot into grace rollback
  UPDATE public.platform_provider_credentials
  SET status = 'grace',
      grace_expires_at = now() + make_interval(hours => GREATEST(1, LEAST(p_grace_hours, 720))),
      updated_at = now()
  WHERE provider_key = v_row.provider_key
    AND slot_label = v_row.slot_label
    AND status = 'active'
    AND id <> p_credential_id;

  UPDATE public.platform_provider_credentials
  SET status = 'active',
      activated_at = now(),
      grace_expires_at = NULL,
      updated_at = now()
  WHERE id = p_credential_id;

  RETURN 'activated';
END;
$$;

REVOKE ALL ON FUNCTION public.activate_provider_credential(UUID, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_provider_credential(UUID, INT) TO service_role;

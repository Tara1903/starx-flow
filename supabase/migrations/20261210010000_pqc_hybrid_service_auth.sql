-- StarX Flow Post-Quantum Hybrid Service Authentication & Key Lifecycle Registry
-- Complies with docs/development/SECURITY-MIGRATION-STANDARD.md:
--   * Strict Category A backend-only tables (RLS enabled, zero client policies, REVOKE ALL from PUBLIC/anon/authenticated)
--   * Public keys & SHA-256 SPKI fingerprints ONLY (constraint blocks private key material)
--   * Atomic nonce consumption & cleanup via SECURITY INVOKER functions with empty search_path

CREATE TABLE IF NOT EXISTS public.service_signing_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id TEXT NOT NULL CHECK (char_length(service_id) BETWEEN 3 AND 120),
  key_id TEXT NOT NULL UNIQUE CHECK (char_length(key_id) BETWEEN 6 AND 120),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  algorithm_suite TEXT NOT NULL CHECK (algorithm_suite IN ('ed25519+ml-dsa-65')),
  ed25519_public_key_pem TEXT NOT NULL CHECK (
    ed25519_public_key_pem LIKE '%BEGIN PUBLIC KEY%'
    AND ed25519_public_key_pem NOT LIKE '%PRIVATE KEY%'
  ),
  ml_dsa_65_public_key_pem TEXT NOT NULL CHECK (
    ml_dsa_65_public_key_pem LIKE '%BEGIN PUBLIC KEY%'
    AND ml_dsa_65_public_key_pem NOT LIKE '%PRIVATE KEY%'
  ),
  ed25519_fingerprint TEXT NOT NULL CHECK (char_length(ed25519_fingerprint) BETWEEN 16 AND 128),
  ml_dsa_65_fingerprint TEXT NOT NULL CHECK (char_length(ml_dsa_65_fingerprint) BETWEEN 16 AND 128),
  status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'rotated', 'revoked', 'compromised', 'expired')),
  activated_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revocation_reason TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_signing_keys_lookup
  ON public.service_signing_keys (service_id, key_id, status);

CREATE TABLE IF NOT EXISTS public.service_auth_nonces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id TEXT NOT NULL CHECK (char_length(service_id) BETWEEN 3 AND 120),
  key_id TEXT NOT NULL CHECK (char_length(key_id) BETWEEN 6 AND 120),
  nonce TEXT NOT NULL CHECK (char_length(nonce) BETWEEN 16 AND 128),
  audience TEXT NOT NULL CHECK (char_length(audience) BETWEEN 3 AND 120),
  operation TEXT NOT NULL CHECK (char_length(operation) BETWEEN 2 AND 120),
  request_digest TEXT NOT NULL CHECK (char_length(request_digest) = 64),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (service_id, key_id, nonce)
);

CREATE INDEX IF NOT EXISTS idx_service_auth_nonces_expires_at
  ON public.service_auth_nonces (expires_at);

CREATE TABLE IF NOT EXISTS public.service_key_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id TEXT NOT NULL,
  key_id TEXT,
  event_type TEXT NOT NULL,
  actor_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_key_audit_logs_service_created
  ON public.service_key_audit_logs (service_id, created_at DESC);

-- Harden all three internal security-state tables cleanly (Category A: server/service_role only)
ALTER TABLE public.service_signing_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_auth_nonces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_key_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.service_signing_keys FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.service_auth_nonces FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.service_key_audit_logs FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.service_signing_keys TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.service_auth_nonces TO service_role;
GRANT SELECT, INSERT ON TABLE public.service_key_audit_logs TO service_role;

COMMENT ON TABLE public.service_signing_keys IS 'Intentional Category A backend-only table: RLS enabled default-deny with zero client policies; server access only via service_role. Stores public keys only.';
COMMENT ON TABLE public.service_auth_nonces IS 'Intentional Category A backend-only table: RLS enabled default-deny with zero client policies; atomic replay protection consumed only via service_role.';
COMMENT ON TABLE public.service_key_audit_logs IS 'Intentional Category A backend-only table: RLS enabled default-deny with zero client policies; audit trail accessed only via service_role.';

-- Atomic challenge/nonce consumption (prevents concurrent race replays)
CREATE OR REPLACE FUNCTION public.consume_service_auth_nonce(
  p_service_id TEXT,
  p_key_id TEXT,
  p_nonce TEXT,
  p_audience TEXT,
  p_operation TEXT,
  p_request_digest TEXT,
  p_expires_at TIMESTAMPTZ
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_inserted UUID;
BEGIN
  IF p_service_id IS NULL OR p_key_id IS NULL OR p_nonce IS NULL OR p_expires_at IS NULL THEN
    RETURN FALSE;
  END IF;

  IF p_expires_at <= pg_catalog.clock_timestamp() THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.service_auth_nonces (
    service_id,
    key_id,
    nonce,
    audience,
    operation,
    request_digest,
    expires_at
  )
  VALUES (
    p_service_id,
    p_key_id,
    p_nonce,
    p_audience,
    p_operation,
    p_request_digest,
    p_expires_at
  )
  ON CONFLICT (service_id, key_id, nonce) DO NOTHING
  RETURNING id INTO v_inserted;

  RETURN v_inserted IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_service_auth_nonce(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_service_auth_nonce(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ) TO postgres, service_role;

CREATE OR REPLACE FUNCTION public.purge_expired_service_auth_nonces(p_limit INTEGER DEFAULT 500)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_deleted INTEGER := 0;
  v_safe_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 500), 1), 5000);
BEGIN
  WITH doomed AS (
    SELECT id
    FROM public.service_auth_nonces
    WHERE expires_at <= pg_catalog.clock_timestamp()
    ORDER BY expires_at ASC
    LIMIT v_safe_limit
  )
  DELETE FROM public.service_auth_nonces n
  USING doomed d
  WHERE n.id = d.id;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_expired_service_auth_nonces(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_expired_service_auth_nonces(INTEGER) TO postgres, service_role;

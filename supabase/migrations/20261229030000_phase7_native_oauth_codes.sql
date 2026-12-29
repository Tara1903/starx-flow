-- StarX Flow Phase 7 — Unified First-Party Native Authorization Codes (RFC 8252 + PKCE S256)
-- LOCAL-ONLY until explicit owner production release authorization.
-- Strictly additive & backward-compatible. Zero destructive DDL.
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.native_auth_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash TEXT NOT NULL UNIQUE CHECK (char_length(code_hash) = 64),
  client_id TEXT NOT NULL CHECK (
    client_id IN (
      'starx-windows',
      'starx-linux',
      'starx-macos',
      'starx-chromeos',
      'starx-android',
      'starx-ios'
    )
  ),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  redirect_uri TEXT NOT NULL CHECK (char_length(redirect_uri) BETWEEN 10 AND 512),
  code_challenge TEXT NOT NULL CHECK (char_length(code_challenge) BETWEEN 43 AND 128),
  code_challenge_method TEXT NOT NULL CHECK (code_challenge_method = 'S256'),
  state_hash TEXT NOT NULL CHECK (char_length(state_hash) = 64),
  device_id TEXT CHECK (device_id IS NULL OR char_length(device_id) BETWEEN 8 AND 128),
  device_label TEXT CHECK (device_label IS NULL OR char_length(device_label) <= 120),
  platform TEXT CHECK (
    platform IS NULL OR platform IN (
      'android_phone',
      'android_tablet',
      'android_foldable',
      'chromeos',
      'windows',
      'linux',
      'macos',
      'ios_phone',
      'ios_tablet'
    )
  ),
  app_version TEXT CHECK (app_version IS NULL OR char_length(app_version) <= 40),
  provider_used TEXT NOT NULL DEFAULT 'starx' CHECK (provider_used IN ('starx', 'google')),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_native_auth_codes_expires_at
  ON public.native_auth_codes (expires_at);

CREATE INDEX IF NOT EXISTS idx_native_auth_codes_user_active
  ON public.native_auth_codes (user_id, expires_at)
  WHERE consumed_at IS NULL;

ALTER TABLE public.native_auth_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.native_auth_codes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.native_auth_codes TO service_role;

-- Atomic single-use PKCE S256 authorization-code consumption.
-- Locks the row, verifies expiry, client_id, exact redirect_uri, and computed S256 challenge,
-- and burns the code on mismatch to prevent brute-force guessing against stolen codes.
CREATE OR REPLACE FUNCTION public.consume_native_auth_code(
  p_code_hash TEXT,
  p_client_id TEXT,
  p_redirect_uri TEXT,
  p_computed_challenge TEXT,
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, clock_timestamp());
  v_row public.native_auth_codes%ROWTYPE;
BEGIN
  IF p_code_hash IS NULL OR char_length(p_code_hash) <> 64
     OR p_client_id IS NULL OR p_redirect_uri IS NULL OR p_computed_challenge IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_request');
  END IF;

  SELECT * INTO v_row
  FROM public.native_auth_codes
  WHERE code_hash = p_code_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  IF v_row.consumed_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_consumed');
  END IF;

  IF v_row.expires_at <= v_now THEN
    UPDATE public.native_auth_codes SET consumed_at = v_now WHERE id = v_row.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'expired');
  END IF;

  IF v_row.client_id <> p_client_id THEN
    UPDATE public.native_auth_codes SET consumed_at = v_now WHERE id = v_row.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'client_mismatch');
  END IF;

  IF v_row.redirect_uri <> p_redirect_uri THEN
    UPDATE public.native_auth_codes SET consumed_at = v_now WHERE id = v_row.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'redirect_mismatch');
  END IF;

  IF v_row.code_challenge <> p_computed_challenge THEN
    UPDATE public.native_auth_codes SET consumed_at = v_now WHERE id = v_row.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'pkce_mismatch');
  END IF;

  UPDATE public.native_auth_codes
  SET consumed_at = v_now
  WHERE id = v_row.id;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'userId', v_row.user_id,
    'organizationId', v_row.organization_id,
    'deviceId', v_row.device_id,
    'deviceLabel', v_row.device_label,
    'platform', v_row.platform,
    'appVersion', v_row.app_version,
    'providerUsed', v_row.provider_used
  );
END;
$$;

-- Extend scheduled pruning cleanly (preserves all 6 previous return keys!)
CREATE OR REPLACE FUNCTION public.prune_expired_native_phase7_records(
  p_grace_seconds INT DEFAULT 3600,
  p_limit INT DEFAULT 1000,
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, clock_timestamp());
  v_grace INT := GREATEST(300, LEAST(86400, COALESCE(p_grace_seconds, 3600)));
  v_limit INT := GREATEST(1, LEAST(5000, COALESCE(p_limit, 1000)));
  v_rl_deleted INT := 0;
  v_nrl_deleted INT := 0;
  v_pair_deleted INT := 0;
  v_watch_deleted INT := 0;
  v_otp_deleted INT := 0;
  v_bind_deleted INT := 0;
  v_auth_codes_deleted INT := 0;
BEGIN
  WITH doomed AS (
    SELECT scope, key_hash
    FROM public.auth_otp_rate_limits
    WHERE updated_at < v_now - INTERVAL '2 hours'
    ORDER BY updated_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  )
  DELETE FROM public.auth_otp_rate_limits t
  USING doomed d
  WHERE t.scope = d.scope AND t.key_hash = d.key_hash;
  GET DIAGNOSTICS v_rl_deleted = ROW_COUNT;

  WITH doomed AS (
    SELECT bucket, key_hash
    FROM public.native_endpoint_rate_limits
    WHERE updated_at < v_now - INTERVAL '2 hours'
    ORDER BY updated_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  )
  DELETE FROM public.native_endpoint_rate_limits t
  USING doomed d
  WHERE t.bucket = d.bucket AND t.key_hash = d.key_hash;
  GET DIAGNOSTICS v_nrl_deleted = ROW_COUNT;

  WITH doomed AS (
    SELECT id
    FROM public.native_pairing_codes
    WHERE (status <> 'exchanged' AND expires_at < v_now - make_interval(secs => v_grace))
       OR (revoked_at IS NOT NULL AND revoked_at < v_now - INTERVAL '24 hours')
       OR (exchanged_at IS NOT NULL AND exchanged_at < v_now - INTERVAL '31 days')
    ORDER BY expires_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  )
  DELETE FROM public.native_pairing_codes t
  USING doomed d
  WHERE t.id = d.id;
  GET DIAGNOSTICS v_pair_deleted = ROW_COUNT;

  WITH doomed AS (
    SELECT id
    FROM public.watch_approval_nonces
    WHERE expires_at < v_now - make_interval(secs => v_grace)
    ORDER BY expires_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  )
  DELETE FROM public.watch_approval_nonces t
  USING doomed d
  WHERE t.id = d.id;
  GET DIAGNOSTICS v_watch_deleted = ROW_COUNT;

  WITH doomed AS (
    SELECT id
    FROM public.auth_otps
    WHERE expires_at < v_now - make_interval(secs => v_grace)
    ORDER BY expires_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  )
  DELETE FROM public.auth_otps t
  USING doomed d
  WHERE t.id = d.id;
  GET DIAGNOSTICS v_otp_deleted = ROW_COUNT;

  WITH doomed AS (
    SELECT session_key_hash
    FROM public.native_session_device_bindings
    WHERE expires_at < v_now - make_interval(secs => v_grace)
      AND revoked_at IS NULL
    ORDER BY expires_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  )
  DELETE FROM public.native_session_device_bindings t
  USING doomed d
  WHERE t.session_key_hash = d.session_key_hash;
  GET DIAGNOSTICS v_bind_deleted = ROW_COUNT;

  WITH doomed AS (
    SELECT id
    FROM public.native_auth_codes
    WHERE expires_at < v_now - make_interval(secs => v_grace)
       OR (consumed_at IS NOT NULL AND consumed_at < v_now - make_interval(secs => v_grace))
    ORDER BY expires_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  )
  DELETE FROM public.native_auth_codes t
  USING doomed d
  WHERE t.id = d.id;
  GET DIAGNOSTICS v_auth_codes_deleted = ROW_COUNT;

  RETURN jsonb_build_object(
    'ok', true,
    'rateLimitsDeleted', v_rl_deleted,
    'endpointRateLimitsDeleted', v_nrl_deleted,
    'pairingsDeleted', v_pair_deleted,
    'watchNoncesDeleted', v_watch_deleted,
    'otpsDeleted', v_otp_deleted,
    'sessionBindingsDeleted', v_bind_deleted,
    'nativeAuthCodesDeleted', v_auth_codes_deleted
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_native_auth_code(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prune_expired_native_phase7_records(INT, INT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.consume_native_auth_code(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.prune_expired_native_phase7_records(INT, INT, TIMESTAMPTZ) TO service_role;

NOTIFY pgrst, 'reload schema';

-- StarX Flow Phase 7 — Durable Pairing/Verify Rate Limits & Server-Side Session-Device Binding
-- LOCAL-ONLY until explicit owner production release authorization.
-- Strictly additive & backward-compatible. Zero destructive DDL.
SET LOCAL lock_timeout = '5s';

-- 1. Durable sliding-window rate-limit table (replaces per-instance Map buckets in pairing & otp/verify)
CREATE TABLE IF NOT EXISTS public.native_endpoint_rate_limits (
  bucket TEXT NOT NULL CHECK (char_length(bucket) BETWEEN 2 AND 48),
  key_hash TEXT NOT NULL CHECK (char_length(key_hash) BETWEEN 16 AND 128),
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  request_count INT NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (bucket, key_hash)
);

CREATE INDEX IF NOT EXISTS idx_native_endpoint_rate_limits_updated_at
  ON public.native_endpoint_rate_limits (updated_at);

ALTER TABLE public.native_endpoint_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.native_endpoint_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.native_endpoint_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.check_and_record_native_rate_limit(
  p_bucket TEXT,
  p_key_hash TEXT,
  p_max_requests INT,
  p_window_s INT DEFAULT 300,
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, clock_timestamp());
  v_window_s INT := GREATEST(10, LEAST(86400, COALESCE(p_window_s, 300)));
  v_max INT := GREATEST(1, LEAST(1000, COALESCE(p_max_requests, 10)));
  v_row public.native_endpoint_rate_limits%ROWTYPE;
  v_count INT := 0;
  v_window TIMESTAMPTZ := v_now;
  v_retry INT := 0;
BEGIN
  IF p_bucket IS NULL OR char_length(p_bucket) NOT BETWEEN 2 AND 48
     OR p_key_hash IS NULL OR char_length(p_key_hash) NOT BETWEEN 16 AND 128 THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'invalid_key', 'retryAfterSeconds', 0, 'count', 0);
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('starx_nrl:' || p_bucket || ':' || p_key_hash, 0));

  SELECT * INTO v_row
  FROM public.native_endpoint_rate_limits
  WHERE bucket = p_bucket AND key_hash = p_key_hash;

  IF FOUND AND v_row.window_started_at > v_now - make_interval(secs => v_window_s) THEN
    v_count := v_row.request_count;
    v_window := v_row.window_started_at;
    IF v_count >= v_max THEN
      v_retry := GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_row.window_started_at + make_interval(secs => v_window_s)) - v_now)))::INT);
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'rate_limited',
        'retryAfterSeconds', v_retry,
        'count', v_count
      );
    END IF;
  END IF;

  v_count := v_count + 1;
  INSERT INTO public.native_endpoint_rate_limits(bucket, key_hash, window_started_at, request_count, updated_at)
  VALUES (p_bucket, p_key_hash, v_window, v_count, v_now)
  ON CONFLICT (bucket, key_hash) DO UPDATE
    SET window_started_at = EXCLUDED.window_started_at,
        request_count = EXCLUDED.request_count,
        updated_at = EXCLUDED.updated_at;

  RETURN jsonb_build_object(
    'allowed', true,
    'reason', 'ok',
    'retryAfterSeconds', 0,
    'count', v_count
  );
END;
$$;

-- 2. Server-enforced session <-> device binding (prevents header omission/spoofing revocation bypass)
CREATE TABLE IF NOT EXISTS public.native_session_device_bindings (
  session_key_hash TEXT PRIMARY KEY CHECK (char_length(session_key_hash) = 64),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL CHECK (char_length(device_id) BETWEEN 8 AND 128),
  bound_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_native_session_device_bindings_user_device
  ON public.native_session_device_bindings (user_id, device_id)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_native_session_device_bindings_expires_at
  ON public.native_session_device_bindings (expires_at);

ALTER TABLE public.native_session_device_bindings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.native_session_device_bindings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.native_session_device_bindings TO service_role;

CREATE OR REPLACE FUNCTION public.bind_native_session_device(
  p_session_key_hash TEXT,
  p_user_id UUID,
  p_organization_id UUID,
  p_device_id TEXT,
  p_ttl_s INT DEFAULT 86400,
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, clock_timestamp());
  v_existing public.native_session_device_bindings%ROWTYPE;
  v_dev_revoked TIMESTAMPTZ;
BEGIN
  IF p_session_key_hash IS NULL OR char_length(p_session_key_hash) <> 64
     OR p_user_id IS NULL OR p_device_id IS NULL OR char_length(p_device_id) NOT BETWEEN 8 AND 128 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_binding');
  END IF;

  SELECT d.revoked_at INTO v_dev_revoked
  FROM public.native_device_sessions d
  WHERE d.user_id = p_user_id
    AND d.device_id = p_device_id
    AND ((p_organization_id IS NULL AND d.organization_id IS NULL) OR d.organization_id = p_organization_id);

  IF v_dev_revoked IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'device_revoked');
  END IF;

  SELECT * INTO v_existing
  FROM public.native_session_device_bindings
  WHERE session_key_hash = p_session_key_hash
  FOR UPDATE;

  IF FOUND THEN
    IF v_existing.revoked_at IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'session_revoked');
    END IF;
    IF v_existing.user_id <> p_user_id OR v_existing.device_id <> p_device_id THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'session_device_mismatch');
    END IF;
    UPDATE public.native_session_device_bindings
    SET expires_at = v_now + make_interval(secs => GREATEST(300, LEAST(2592000, COALESCE(p_ttl_s, 86400))))
    WHERE session_key_hash = p_session_key_hash;
    RETURN jsonb_build_object('ok', true, 'rebound', true);
  END IF;

  INSERT INTO public.native_session_device_bindings(session_key_hash, user_id, organization_id, device_id, bound_at, expires_at)
  VALUES (
    p_session_key_hash,
    p_user_id,
    p_organization_id,
    p_device_id,
    v_now,
    v_now + make_interval(secs => GREATEST(300, LEAST(2592000, COALESCE(p_ttl_s, 86400))))
  );

  RETURN jsonb_build_object('ok', true, 'rebound', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.check_native_session_device_status(
  p_session_key_hash TEXT,
  p_user_id UUID,
  p_organization_id UUID,
  p_claimed_device_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_binding public.native_session_device_bindings%ROWTYPE;
  v_device_id TEXT;
  v_revoked BOOLEAN := false;
BEGIN
  IF p_session_key_hash IS NOT NULL AND char_length(p_session_key_hash) = 64 THEN
    SELECT * INTO v_binding
    FROM public.native_session_device_bindings
    WHERE session_key_hash = p_session_key_hash;

    IF FOUND THEN
      IF v_binding.user_id <> p_user_id THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'session_user_mismatch');
      END IF;
      IF v_binding.revoked_at IS NOT NULL THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'session_revoked', 'deviceId', v_binding.device_id);
      END IF;
      IF p_claimed_device_id IS NOT NULL AND p_claimed_device_id <> v_binding.device_id THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'device_mismatch', 'deviceId', v_binding.device_id);
      END IF;
      v_device_id := v_binding.device_id;
    END IF;
  END IF;

  IF v_device_id IS NULL THEN
    v_device_id := p_claimed_device_id;
  END IF;

  IF v_device_id IS NOT NULL AND char_length(v_device_id) BETWEEN 8 AND 128 THEN
    -- Match any revoked session for (user_id, device_id) so switching x-organization-id cannot bypass revocation
    SELECT EXISTS (
      SELECT 1 FROM public.native_device_sessions d
      WHERE d.user_id = p_user_id
        AND d.device_id = v_device_id
        AND d.revoked_at IS NOT NULL
    ) INTO v_revoked;

    IF v_revoked THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'device_revoked', 'deviceId', v_device_id);
    END IF;
  END IF;

  RETURN jsonb_build_object('ok', true, 'deviceId', v_device_id);
END;
$$;

-- Extend pruning function cleanly (preserves all 4 keys & FOR UPDATE SKIP LOCKED semantics from 20261225060000)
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

  RETURN jsonb_build_object(
    'ok', true,
    'rateLimitsDeleted', v_rl_deleted,
    'endpointRateLimitsDeleted', v_nrl_deleted,
    'pairingsDeleted', v_pair_deleted,
    'watchNoncesDeleted', v_watch_deleted,
    'otpsDeleted', v_otp_deleted,
    'sessionBindingsDeleted', v_bind_deleted
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_and_record_native_rate_limit(TEXT, TEXT, INT, INT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bind_native_session_device(TEXT, UUID, UUID, TEXT, INT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_native_session_device_status(TEXT, UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prune_expired_native_phase7_records(INT, INT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.check_and_record_native_rate_limit(TEXT, TEXT, INT, INT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.bind_native_session_device(TEXT, UUID, UUID, TEXT, INT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.check_native_session_device_status(TEXT, UUID, UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.prune_expired_native_phase7_records(INT, INT, TIMESTAMPTZ) TO service_role;

NOTIFY pgrst, 'reload schema';

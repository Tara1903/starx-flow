-- StarX Flow Phase 7 — Security Closure Migration (M3, M4, M5, M8, L5)
-- Strictly additive & backward-compatible. Leaves 20261225050000 immutable.
-- LOCAL-ONLY until explicit owner production authorization.
SET LOCAL lock_timeout = '5s';

-- 1. Operational expiry indexes for bounded TTL cleanup (M4)
CREATE INDEX IF NOT EXISTS idx_auth_otp_rate_limits_updated
  ON public.auth_otp_rate_limits (updated_at);

CREATE INDEX IF NOT EXISTS idx_native_pairing_codes_expires
  ON public.native_pairing_codes (expires_at)
  WHERE status <> 'exchanged' OR revoked_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_watch_approval_nonces_expires
  ON public.watch_approval_nonces (expires_at);

CREATE INDEX IF NOT EXISTS idx_auth_otps_expires
  ON public.auth_otps (expires_at);

-- 2. Harden native_device_sessions platform <-> scope invariant & initPlan RLS (L5)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'native_device_sessions_platform_scope_chk'
  ) THEN
    ALTER TABLE public.native_device_sessions
      ADD CONSTRAINT native_device_sessions_platform_scope_chk CHECK (
        (platform IN ('android_tv', 'tvos') AND scope = 'tv_display_readonly')
        OR (platform IN ('wear_os', 'watchos') AND scope = 'watch_companion')
        OR (platform IN ('android_phone', 'android_tablet', 'android_foldable', 'chromeos', 'windows', 'linux', 'macos', 'ios_phone', 'ios_tablet') AND scope = 'full_os')
      );
  END IF;
END;
$$;

DROP POLICY IF EXISTS native_device_sessions_self_select ON public.native_device_sessions;
CREATE POLICY native_device_sessions_self_select
  ON public.native_device_sessions
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- 3. Harden check_and_record_otp_send (bigint advisory lock order + strict bounds, L5)
CREATE OR REPLACE FUNCTION public.check_and_record_otp_send(
  p_email_hash TEXT,
  p_ip_hash TEXT DEFAULT NULL,
  p_cooldown_s INT DEFAULT 30,
  p_max_email INT DEFAULT 3,
  p_max_ip INT DEFAULT 15,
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
  v_cooldown INT := GREATEST(0, COALESCE(p_cooldown_s, 30));
  v_window_s INT := GREATEST(60, COALESCE(p_window_s, 300));
  v_max_email INT := GREATEST(1, COALESCE(p_max_email, 3));
  v_max_ip INT := GREATEST(1, COALESCE(p_max_ip, 15));
  v_email_row public.auth_otp_rate_limits%ROWTYPE;
  v_ip_row public.auth_otp_rate_limits%ROWTYPE;
  v_email_count INT := 0;
  v_ip_count INT := 0;
  v_email_window TIMESTAMPTZ := v_now;
  v_ip_window TIMESTAMPTZ := v_now;
  v_retry INT := 0;
  v_lock_email BIGINT;
  v_lock_ip BIGINT;
BEGIN
  IF p_email_hash IS NULL OR char_length(p_email_hash) < 16 OR char_length(p_email_hash) > 128 THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'invalid_email_hash', 'retryAfterSeconds', 0);
  END IF;

  IF p_ip_hash IS NOT NULL AND (char_length(p_ip_hash) < 16 OR char_length(p_ip_hash) > 128) THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'invalid_ip_hash', 'retryAfterSeconds', 0);
  END IF;

  -- Sort locks strictly by 64-bit BIGINT key to guarantee deadlock freedom (L5)
  v_lock_email := hashtextextended('starx_otp:email:' || p_email_hash, 0);
  IF p_ip_hash IS NOT NULL THEN
    v_lock_ip := hashtextextended('starx_otp:ip:' || p_ip_hash, 0);
    IF v_lock_email <= v_lock_ip THEN
      PERFORM pg_advisory_xact_lock(v_lock_email);
      IF v_lock_ip <> v_lock_email THEN
        PERFORM pg_advisory_xact_lock(v_lock_ip);
      END IF;
    ELSE
      PERFORM pg_advisory_xact_lock(v_lock_ip);
      PERFORM pg_advisory_xact_lock(v_lock_email);
    END IF;
  ELSE
    PERFORM pg_advisory_xact_lock(v_lock_email);
  END IF;

  IF p_ip_hash IS NOT NULL THEN
    SELECT * INTO v_ip_row
    FROM public.auth_otp_rate_limits
    WHERE scope = 'ip' AND key_hash = p_ip_hash;

    IF FOUND AND v_ip_row.window_started_at > v_now - make_interval(secs => v_window_s) THEN
      v_ip_count := v_ip_row.request_count;
      v_ip_window := v_ip_row.window_started_at;
      IF v_ip_count >= v_max_ip THEN
        v_retry := GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_ip_row.window_started_at + make_interval(secs => v_window_s)) - v_now)))::INT);
        RETURN jsonb_build_object(
          'allowed', false,
          'reason', 'ip_rate_limited',
          'retryAfterSeconds', v_retry,
          'emailCount', v_email_count,
          'ipCount', v_ip_count
        );
      END IF;
    END IF;
  END IF;

  SELECT * INTO v_email_row
  FROM public.auth_otp_rate_limits
  WHERE scope = 'email' AND key_hash = p_email_hash;

  IF FOUND THEN
    IF v_cooldown > 0
       AND v_email_row.last_sent_at IS NOT NULL
       AND v_email_row.last_sent_at > v_now - make_interval(secs => v_cooldown) THEN
      v_retry := GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_email_row.last_sent_at + make_interval(secs => v_cooldown)) - v_now)))::INT);
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'cooldown_active',
        'retryAfterSeconds', v_retry,
        'emailCount', v_email_row.request_count,
        'ipCount', v_ip_count
      );
    END IF;

    IF v_email_row.window_started_at > v_now - make_interval(secs => v_window_s) THEN
      v_email_count := v_email_row.request_count;
      v_email_window := v_email_row.window_started_at;
      IF v_email_count >= v_max_email THEN
        v_retry := GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_email_row.window_started_at + make_interval(secs => v_window_s)) - v_now)))::INT);
        RETURN jsonb_build_object(
          'allowed', false,
          'reason', 'email_rate_limited',
          'retryAfterSeconds', v_retry,
          'emailCount', v_email_count,
          'ipCount', v_ip_count
        );
      END IF;
    END IF;
  END IF;

  v_email_count := v_email_count + 1;
  INSERT INTO public.auth_otp_rate_limits(scope, key_hash, window_started_at, request_count, last_sent_at, updated_at)
  VALUES ('email', p_email_hash, v_email_window, v_email_count, v_now, v_now)
  ON CONFLICT (scope, key_hash) DO UPDATE
    SET window_started_at = EXCLUDED.window_started_at,
        request_count = EXCLUDED.request_count,
        last_sent_at = EXCLUDED.last_sent_at,
        updated_at = EXCLUDED.updated_at;

  IF p_ip_hash IS NOT NULL THEN
    v_ip_count := v_ip_count + 1;
    INSERT INTO public.auth_otp_rate_limits(scope, key_hash, window_started_at, request_count, last_sent_at, updated_at)
    VALUES ('ip', p_ip_hash, v_ip_window, v_ip_count, v_now, v_now)
    ON CONFLICT (scope, key_hash) DO UPDATE
      SET window_started_at = EXCLUDED.window_started_at,
          request_count = EXCLUDED.request_count,
          last_sent_at = EXCLUDED.last_sent_at,
          updated_at = EXCLUDED.updated_at;
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'reason', 'ok',
    'retryAfterSeconds', 0,
    'emailCount', v_email_count,
    'ipCount', v_ip_count
  );
END;
$$;

-- 4. Atomic OTP verification, attempt increment & replay-proof consumption (M3)
CREATE OR REPLACE FUNCTION public.verify_and_consume_otp(
  p_email TEXT,
  p_otp_hash TEXT,
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, clock_timestamp());
  v_email TEXT := lower(btrim(COALESCE(p_email, '')));
  v_row public.auth_otps%ROWTYPE;
  v_diff INT := 0;
  v_i INT;
  v_a BYTEA;
  v_b BYTEA;
  v_next_attempts INT;
BEGIN
  IF v_email = '' OR p_otp_hash IS NULL OR char_length(p_otp_hash) <> 64 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_request');
  END IF;

  -- Serialize concurrent verification attempts on the newest active OTP for this email
  SELECT * INTO v_row
  FROM public.auth_otps
  WHERE email = v_email
    AND consumed_at IS NULL
    AND expires_at > v_now
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found_or_expired');
  END IF;

  IF v_row.attempts >= v_row.max_attempts THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'too_many_attempts', 'attemptsRemaining', 0);
  END IF;

  -- Constant-time byte comparison of SHA-256/HMAC-SHA256 hex digests (octet_length safe!)
  v_a := convert_to(lower(v_row.otp_hash), 'UTF8');
  v_b := convert_to(lower(p_otp_hash), 'UTF8');
  IF octet_length(v_a) <> octet_length(v_b) OR octet_length(v_a) <> 64 THEN
    v_diff := 1;
  ELSE
    FOR v_i IN 0..(octet_length(v_a) - 1) LOOP
      v_diff := v_diff | (get_byte(v_a, v_i) # get_byte(v_b, v_i));
    END LOOP;
  END IF;

  IF v_diff = 0 THEN
    UPDATE public.auth_otps
    SET consumed_at = v_now
    WHERE id = v_row.id
      AND consumed_at IS NULL;

    RETURN jsonb_build_object(
      'ok', true,
      'id', v_row.id,
      'metadata', COALESCE(v_row.metadata, '{}'::jsonb)
    );
  END IF;

  v_next_attempts := v_row.attempts + 1;
  UPDATE public.auth_otps
  SET attempts = v_next_attempts
  WHERE id = v_row.id;

  RETURN jsonb_build_object(
    'ok', false,
    'reason', CASE WHEN v_next_attempts >= v_row.max_attempts THEN 'too_many_attempts' ELSE 'invalid_code' END,
    'attemptsRemaining', GREATEST(0, v_row.max_attempts - v_next_attempts)
  );
END;
$$;

-- 5. Verify exchanged TV/Watch pairing token & enforce revocation / expiry (M5)
CREATE OR REPLACE FUNCTION public.verify_native_pairing_token(
  p_token_hash TEXT,
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, clock_timestamp());
  v_row public.native_pairing_codes%ROWTYPE;
  v_device_revoked TIMESTAMPTZ;
BEGIN
  IF p_token_hash IS NULL OR char_length(p_token_hash) <> 64 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_token');
  END IF;

  SELECT * INTO v_row
  FROM public.native_pairing_codes
  WHERE exchange_token_hash = p_token_hash
    AND status = 'exchanged';

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  IF v_row.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'revoked');
  END IF;

  IF v_row.organization_id IS NULL OR v_row.approved_by IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'incomplete_pairing');
  END IF;

  -- Check if the paired device session in this exact workspace has been remotely revoked (H5)
  IF EXISTS (
    SELECT 1 FROM public.native_device_sessions d
    WHERE d.user_id = v_row.approved_by
      AND d.organization_id = v_row.organization_id
      AND d.device_id = v_row.device_id
      AND d.revoked_at IS NOT NULL
  ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'device_revoked');
  END IF;

  -- Fail closed if approver is no longer an active owner/admin of the organization (M7)
  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = v_row.organization_id
      AND m.user_id = v_row.approved_by
      AND m.role IN ('owner', 'admin')
  ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'membership_revoked');
  END IF;

  -- Paired TV/Watch tokens carry a fixed 30-day TTL from exchange (fail-closed if exchanged_at NULL)
  IF v_row.exchanged_at IS NULL OR v_row.exchanged_at <= v_now - INTERVAL '30 days' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'expired');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'pairingId', v_row.id,
    'organizationId', v_row.organization_id,
    'deviceId', v_row.device_id,
    'platform', v_row.platform,
    'pairingScope', v_row.pairing_scope
  );
END;
$$;

-- 6. Bounded TTL cleanup RPC for native Phase 7 operational tables (M4)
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
  v_pair_deleted INT := 0;
  v_watch_deleted INT := 0;
  v_otp_deleted INT := 0;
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

  RETURN jsonb_build_object(
    'rateLimitsDeleted', v_rl_deleted,
    'pairingsDeleted', v_pair_deleted,
    'watchNoncesDeleted', v_watch_deleted,
    'otpsDeleted', v_otp_deleted
  );
END;
$$;

-- 7. Single-trip SQL multi-currency paid revenue aggregation RPC (M8, exact past 1,000 rows)
CREATE OR REPLACE FUNCTION public.get_workspace_paid_revenue_summary(
  p_org_id UUID,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_buckets JSONB := '[]'::jsonb;
  v_count INT := 0;
  v_single_currency TEXT := NULL;
  v_total NUMERIC := 0;
BEGIN
  IF p_org_id IS NULL AND p_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'revenueByCurrency', '[]'::jsonb,
      'revenueCurrency', NULL,
      'totalRevenue', 0
    );
  END IF;

  IF p_org_id IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object('currency', b.curr, 'amount', round(b.amt::numeric, 2)) ORDER BY b.curr), '[]'::jsonb),
           count(*)::int
      INTO v_buckets, v_count
    FROM (
      SELECT upper(COALESCE(NULLIF(btrim(currency), ''), 'EUR')) AS curr,
             COALESCE(sum(total_amount), 0) AS amt
      FROM public.orders
      WHERE organization_id = p_org_id
        AND payment_status = 'paid'
      GROUP BY 1
    ) b;
  ELSE
    SELECT COALESCE(jsonb_agg(jsonb_build_object('currency', b.curr, 'amount', round(b.amt::numeric, 2)) ORDER BY b.curr), '[]'::jsonb),
           count(*)::int
      INTO v_buckets, v_count
    FROM (
      SELECT upper(COALESCE(NULLIF(btrim(currency), ''), 'EUR')) AS curr,
             COALESCE(sum(total_amount), 0) AS amt
      FROM public.orders
      WHERE user_id = p_user_id
        AND organization_id IS NULL
        AND payment_status = 'paid'
      GROUP BY 1
    ) b;
  END IF;

  IF v_count = 1 THEN
    v_single_currency := v_buckets->0->>'currency';
    v_total := COALESCE((v_buckets->0->>'amount')::numeric, 0);
  END IF;

  RETURN jsonb_build_object(
    'revenueByCurrency', v_buckets,
    'revenueCurrency', v_single_currency,
    'totalRevenue', v_total
  );
END;
$$;

-- Least-privilege execution ACLs (service_role only)
REVOKE ALL ON FUNCTION public.check_and_record_otp_send(TEXT, TEXT, INT, INT, INT, INT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.verify_and_consume_otp(TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.verify_native_pairing_token(TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prune_expired_native_phase7_records(INT, INT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_workspace_paid_revenue_summary(UUID, UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.check_and_record_otp_send(TEXT, TEXT, INT, INT, INT, INT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.verify_and_consume_otp(TEXT, TEXT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.verify_native_pairing_token(TEXT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.prune_expired_native_phase7_records(INT, INT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_workspace_paid_revenue_summary(UUID, UUID) TO service_role;

NOTIFY pgrst, 'reload schema';

-- StarX Flow Phase 7 (M01, D-706) — Additive Native Multiplatform Contracts
-- LOCAL-ONLY until explicit owner production release authorization.
-- Strictly additive & backward-compatible. Zero destructive DDL. Zero customer/billing changes.
SET LOCAL lock_timeout = '5s';

-- 1. Durable OTP cooldown & distributed rate limiting (preserves 8-char alphanumeric OTP)
CREATE TABLE IF NOT EXISTS public.auth_otp_rate_limits (
  scope TEXT NOT NULL CHECK (scope IN ('email', 'ip')),
  key_hash TEXT NOT NULL CHECK (char_length(key_hash) BETWEEN 16 AND 128),
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  request_count INT NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  last_sent_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (scope, key_hash)
);

ALTER TABLE public.auth_otp_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.auth_otp_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.auth_otp_rate_limits TO service_role;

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
  v_k1 TEXT;
  v_k2 TEXT;
BEGIN
  IF p_email_hash IS NULL OR char_length(p_email_hash) < 16 THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'invalid_email_hash', 'retryAfterSeconds', 0);
  END IF;

  -- Deterministic lock order prevents deadlocks across concurrent requests
  v_k1 := 'email:' || p_email_hash;
  IF p_ip_hash IS NOT NULL AND char_length(p_ip_hash) >= 16 THEN
    v_k2 := 'ip:' || p_ip_hash;
    IF v_k1 <= v_k2 THEN
      PERFORM pg_advisory_xact_lock(hashtextextended('starx_otp:' || v_k1, 0));
      PERFORM pg_advisory_xact_lock(hashtextextended('starx_otp:' || v_k2, 0));
    ELSE
      PERFORM pg_advisory_xact_lock(hashtextextended('starx_otp:' || v_k2, 0));
      PERFORM pg_advisory_xact_lock(hashtextextended('starx_otp:' || v_k1, 0));
    END IF;
  ELSE
    PERFORM pg_advisory_xact_lock(hashtextextended('starx_otp:' || v_k1, 0));
  END IF;

  -- Check IP window limit without mutating counters on deny
  IF p_ip_hash IS NOT NULL AND char_length(p_ip_hash) >= 16 THEN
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

  -- Check email cooldown and window limit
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

  -- Allowed: record atomic increments
  v_email_count := v_email_count + 1;
  INSERT INTO public.auth_otp_rate_limits(scope, key_hash, window_started_at, request_count, last_sent_at, updated_at)
  VALUES ('email', p_email_hash, v_email_window, v_email_count, v_now, v_now)
  ON CONFLICT (scope, key_hash) DO UPDATE
    SET window_started_at = EXCLUDED.window_started_at,
        request_count = EXCLUDED.request_count,
        last_sent_at = EXCLUDED.last_sent_at,
        updated_at = EXCLUDED.updated_at;

  IF p_ip_hash IS NOT NULL AND char_length(p_ip_hash) >= 16 THEN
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

-- 2. Native device session registry & remote revocation (13 device categories)
CREATE TABLE IF NOT EXISTS public.native_device_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL CHECK (char_length(device_id) BETWEEN 8 AND 128),
  platform TEXT NOT NULL CHECK (platform IN (
    'android_phone', 'android_tablet', 'android_foldable', 'chromeos',
    'windows', 'linux', 'macos',
    'ios_phone', 'ios_tablet',
    'wear_os', 'watchos',
    'android_tv', 'tvos'
  )),
  device_label TEXT CHECK (device_label IS NULL OR char_length(device_label) <= 120),
  app_version TEXT CHECK (app_version IS NULL OR char_length(app_version) <= 40),
  scope TEXT NOT NULL DEFAULT 'full_os' CHECK (scope IN ('full_os', 'watch_companion', 'tv_display_readonly')),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (user_id, device_id)
);

CREATE INDEX IF NOT EXISTS idx_native_device_sessions_user_org
  ON public.native_device_sessions (user_id, organization_id, last_seen_at DESC)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_native_device_sessions_org_active
  ON public.native_device_sessions (organization_id, platform)
  WHERE revoked_at IS NULL AND organization_id IS NOT NULL;

ALTER TABLE public.native_device_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.native_device_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.native_device_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.native_device_sessions TO service_role;

DROP POLICY IF EXISTS native_device_sessions_self_select ON public.native_device_sessions;
CREATE POLICY native_device_sessions_self_select
  ON public.native_device_sessions
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- 3. Short-TTL, single-use, hashed TV QR / Watch companion pairing codes (zero PII)
CREATE TABLE IF NOT EXISTS public.native_pairing_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash TEXT NOT NULL UNIQUE CHECK (char_length(code_hash) = 64),
  user_code_hash TEXT NOT NULL UNIQUE CHECK (char_length(user_code_hash) = 64),
  pairing_scope TEXT NOT NULL CHECK (pairing_scope IN ('tv_display_readonly', 'watch_companion')),
  device_id TEXT NOT NULL CHECK (char_length(device_id) BETWEEN 8 AND 128),
  device_label TEXT CHECK (device_label IS NULL OR char_length(device_label) <= 120),
  platform TEXT NOT NULL CHECK (platform IN ('android_tv', 'tvos', 'wear_os', 'watchos')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'exchanged', 'revoked', 'expired')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  exchange_token_hash TEXT UNIQUE CHECK (exchange_token_hash IS NULL OR char_length(exchange_token_hash) = 64),
  exchanged_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_native_pairing_codes_org_status
  ON public.native_pairing_codes (organization_id, status, expires_at)
  WHERE organization_id IS NOT NULL;

ALTER TABLE public.native_pairing_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.native_pairing_codes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.native_pairing_codes TO service_role;

CREATE OR REPLACE FUNCTION public.approve_native_pairing_code(
  p_user_code_hash TEXT,
  p_organization_id UUID,
  p_approved_by UUID,
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, clock_timestamp());
  v_row public.native_pairing_codes%ROWTYPE;
BEGIN
  IF p_user_code_hash IS NULL OR char_length(p_user_code_hash) <> 64 OR p_organization_id IS NULL OR p_approved_by IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_request');
  END IF;

  SELECT * INTO v_row
  FROM public.native_pairing_codes
  WHERE user_code_hash = p_user_code_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  IF v_row.revoked_at IS NOT NULL OR v_row.status = 'revoked' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'revoked');
  END IF;

  IF v_row.status <> 'pending' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_processed');
  END IF;

  IF v_row.expires_at <= v_now THEN
    UPDATE public.native_pairing_codes SET status = 'expired' WHERE id = v_row.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'expired');
  END IF;

  UPDATE public.native_pairing_codes
  SET status = 'approved',
      organization_id = p_organization_id,
      approved_by = p_approved_by,
      approved_at = v_now
  WHERE id = v_row.id;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'pairingScope', v_row.pairing_scope,
    'deviceId', v_row.device_id,
    'deviceLabel', v_row.device_label,
    'platform', v_row.platform,
    'organizationId', p_organization_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.exchange_native_pairing_code(
  p_code_hash TEXT,
  p_exchange_token_hash TEXT,
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, clock_timestamp());
  v_row public.native_pairing_codes%ROWTYPE;
BEGIN
  IF p_code_hash IS NULL OR char_length(p_code_hash) <> 64 OR p_exchange_token_hash IS NULL OR char_length(p_exchange_token_hash) <> 64 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_request');
  END IF;

  SELECT * INTO v_row
  FROM public.native_pairing_codes
  WHERE code_hash = p_code_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  IF v_row.revoked_at IS NOT NULL OR v_row.status = 'revoked' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'revoked');
  END IF;

  IF v_row.expires_at <= v_now THEN
    IF v_row.status IN ('pending', 'approved') THEN
      UPDATE public.native_pairing_codes SET status = 'expired' WHERE id = v_row.id;
    END IF;
    RETURN jsonb_build_object('ok', false, 'reason', 'expired');
  END IF;

  IF v_row.status = 'pending' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'authorization_pending');
  END IF;

  IF v_row.status <> 'approved' OR v_row.organization_id IS NULL OR v_row.approved_by IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_exchanged');
  END IF;

  UPDATE public.native_pairing_codes
  SET status = 'exchanged',
      exchange_token_hash = p_exchange_token_hash,
      exchanged_at = v_now
  WHERE id = v_row.id;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'pairingScope', v_row.pairing_scope,
    'organizationId', v_row.organization_id,
    'approvedBy', v_row.approved_by,
    'deviceId', v_row.device_id,
    'deviceLabel', v_row.device_label,
    'platform', v_row.platform
  );
END;
$$;

-- 4. Watch approval nonce & replay protection (high/critical force phone handoff)
CREATE TABLE IF NOT EXISTS public.watch_approval_nonces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nonce_hash TEXT NOT NULL UNIQUE CHECK (char_length(nonce_hash) = 64),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL CHECK (char_length(device_id) BETWEEN 8 AND 128),
  action_ref TEXT NOT NULL CHECK (char_length(action_ref) BETWEEN 1 AND 160),
  risk_class TEXT NOT NULL CHECK (risk_class IN ('low', 'medium', 'high', 'critical')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'phone_handoff_required', 'expired')),
  decision_note TEXT CHECK (decision_note IS NULL OR char_length(decision_note) <= 280),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_watch_approval_nonces_scope
  ON public.watch_approval_nonces (user_id, organization_id, status, expires_at);

ALTER TABLE public.watch_approval_nonces ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.watch_approval_nonces FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.watch_approval_nonces TO service_role;

CREATE OR REPLACE FUNCTION public.decide_watch_approval_nonce(
  p_nonce_hash TEXT,
  p_user_id UUID,
  p_organization_id UUID,
  p_device_id TEXT,
  p_decision TEXT,
  p_note TEXT DEFAULT NULL,
  p_now TIMESTAMPTZ DEFAULT clock_timestamp()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, clock_timestamp());
  v_row public.watch_approval_nonces%ROWTYPE;
BEGIN
  IF p_nonce_hash IS NULL OR char_length(p_nonce_hash) <> 64
     OR p_user_id IS NULL OR p_organization_id IS NULL
     OR p_device_id IS NULL OR p_decision NOT IN ('approved', 'rejected') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_request');
  END IF;

  SELECT * INTO v_row
  FROM public.watch_approval_nonces
  WHERE nonce_hash = p_nonce_hash
    AND user_id = p_user_id
    AND organization_id = p_organization_id
    AND device_id = p_device_id
  FOR UPDATE;

  -- Bind strictly to (user, org, device) without leaking foreign nonce existence
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  IF v_row.consumed_at IS NOT NULL OR v_row.status <> 'pending' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'replayed_or_closed');
  END IF;

  IF v_row.expires_at <= v_now THEN
    UPDATE public.watch_approval_nonces
    SET status = 'expired', consumed_at = v_now
    WHERE id = v_row.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'expired');
  END IF;

  IF v_row.risk_class IN ('high', 'critical') AND p_decision = 'approved' THEN
    UPDATE public.watch_approval_nonces
    SET status = 'phone_handoff_required',
        decision_note = 'High-risk approval requires phone or desktop verification.',
        consumed_at = v_now
    WHERE id = v_row.id;
    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'phone_handoff_required',
      'riskClass', v_row.risk_class,
      'actionRef', v_row.action_ref
    );
  END IF;

  UPDATE public.watch_approval_nonces
  SET status = p_decision,
      decision_note = NULLIF(left(btrim(COALESCE(p_note, '')), 280), ''),
      consumed_at = v_now
  WHERE id = v_row.id;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'status', p_decision,
    'actionRef', v_row.action_ref,
    'riskClass', v_row.risk_class
  );
END;
$$;

-- Least-privilege execution ACLs (service_role only)
REVOKE ALL ON FUNCTION public.check_and_record_otp_send(TEXT, TEXT, INT, INT, INT, INT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.approve_native_pairing_code(TEXT, UUID, UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.exchange_native_pairing_code(TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.decide_watch_approval_nonce(TEXT, UUID, UUID, TEXT, TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.check_and_record_otp_send(TEXT, TEXT, INT, INT, INT, INT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.approve_native_pairing_code(TEXT, UUID, UUID, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.exchange_native_pairing_code(TEXT, TEXT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.decide_watch_approval_nonce(TEXT, UUID, UUID, TEXT, TEXT, TEXT, TIMESTAMPTZ) TO service_role;

NOTIFY pgrst, 'reload schema';

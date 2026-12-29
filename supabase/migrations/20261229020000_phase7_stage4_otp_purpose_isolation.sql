-- =============================================================================
-- StarX Flow Phase 7, Stage 4 — Reverse-Purpose OTP Isolation (BUG-S4-01)
-- =============================================================================
-- Ensures normal login/signup OTP verification (`public.verify_and_consume_otp`)
-- can NEVER consume a Class C step-up OTP (`metadata->>'scope' = 'class_c_step_up'`).
-- Complements `verify_and_consume_step_up_otp` (which already rejects login/signup OTPs).
-- Strictly additive/hardening, SET search_path = '', service_role only.

CREATE OR REPLACE FUNCTION public.verify_and_consume_otp(
  p_email TEXT,
  p_otp_hash TEXT,
  p_now TIMESTAMPTZ DEFAULT pg_catalog.clock_timestamp()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, pg_catalog.clock_timestamp());
  v_email TEXT := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_email, '')));
  v_row public.auth_otps%ROWTYPE;
  v_diff INT := 0;
  v_i INT;
  v_a BYTEA;
  v_b BYTEA;
  v_next_attempts INT;
BEGIN
  IF v_email = '' OR p_otp_hash IS NULL OR pg_catalog.char_length(p_otp_hash) <> 64 THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_request');
  END IF;

  -- Serialize concurrent verification attempts on the newest active NON-STEP-UP OTP
  SELECT * INTO v_row
  FROM public.auth_otps
  WHERE email = v_email
    AND consumed_at IS NULL
    AND expires_at > v_now
    AND COALESCE(metadata->>'scope', '') <> 'class_c_step_up'
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_found_or_expired');
  END IF;

  IF v_row.attempts >= v_row.max_attempts THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'reason', 'too_many_attempts', 'attemptsRemaining', 0);
  END IF;

  -- Constant-time byte comparison of SHA-256/HMAC-SHA256 hex digests
  v_a := pg_catalog.convert_to(pg_catalog.lower(v_row.otp_hash), 'UTF8');
  v_b := pg_catalog.convert_to(pg_catalog.lower(p_otp_hash), 'UTF8');
  IF pg_catalog.octet_length(v_a) <> pg_catalog.octet_length(v_b) OR pg_catalog.octet_length(v_a) <> 64 THEN
    v_diff := 1;
  ELSE
    FOR v_i IN 0..(pg_catalog.octet_length(v_a) - 1) LOOP
      v_diff := v_diff | (pg_catalog.get_byte(v_a, v_i) # pg_catalog.get_byte(v_b, v_i));
    END LOOP;
  END IF;

  IF v_diff = 0 THEN
    UPDATE public.auth_otps
    SET consumed_at = v_now
    WHERE id = v_row.id
      AND consumed_at IS NULL;

    IF NOT FOUND THEN
      RETURN pg_catalog.jsonb_build_object('ok', false, 'reason', 'already_consumed');
    END IF;

    RETURN pg_catalog.jsonb_build_object(
      'ok', true,
      'id', v_row.id,
      'metadata', COALESCE(v_row.metadata, '{}'::jsonb)
    );
  END IF;

  v_next_attempts := v_row.attempts + 1;
  UPDATE public.auth_otps
  SET attempts = v_next_attempts
  WHERE id = v_row.id;

  RETURN pg_catalog.jsonb_build_object(
    'ok', false,
    'reason', CASE WHEN v_next_attempts >= v_row.max_attempts THEN 'too_many_attempts' ELSE 'invalid_code' END,
    'attemptsRemaining', GREATEST(0, v_row.max_attempts - v_next_attempts)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_and_consume_otp(TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_and_consume_otp(TEXT, TEXT, TIMESTAMPTZ) TO service_role;

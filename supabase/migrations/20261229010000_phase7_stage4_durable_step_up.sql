-- =============================================================================
-- StarX Flow Phase 7, Stage 4 — Durable Distributed Class C Step-Up Replay Ledger
-- =============================================================================
-- Replaces process-local replay Set with atomic, multi-instance PostgreSQL
-- single-use consumption + purpose/approval/org-bound step-up OTP verification.
-- Strictly additive, RLS ON, service_role only, SET search_path = ''.
-- Production/staging execution requires explicit owner authorization.

CREATE TABLE IF NOT EXISTS public.autopilot_step_up_grants (
  jti UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  session_hash TEXT NOT NULL CHECK (char_length(session_hash) BETWEEN 16 AND 128),
  approval_id UUID NOT NULL REFERENCES public.autopilot_approvals(id) ON DELETE CASCADE,
  risk_class TEXT NOT NULL CHECK (risk_class IN ('class_c_approval', 'high', 'critical')),
  input_digest TEXT NOT NULL CHECK (char_length(input_digest) = 64),
  method TEXT NOT NULL CHECK (method IN ('reauth_otp', 'password_reauth', 'biometric_session', 'hardware_key')),
  proof_source TEXT NOT NULL,
  proof_id TEXT NOT NULL UNIQUE CHECK (char_length(proof_id) BETWEEN 1 AND 128),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_autopilot_step_up_grants_org_exp
  ON public.autopilot_step_up_grants (organization_id, expires_at DESC)
  WHERE consumed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_autopilot_step_up_grants_approval
  ON public.autopilot_step_up_grants (approval_id, user_id);

ALTER TABLE public.autopilot_step_up_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_step_up_grants FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.autopilot_step_up_grants TO service_role;

-- Atomic single-use durable consumption RPC.
-- Fails closed on NULL inputs (IS DISTINCT FROM), replay, expiry, or any binding mismatch.
CREATE OR REPLACE FUNCTION public.consume_autopilot_step_up_receipt(
  p_jti UUID,
  p_user_id UUID,
  p_organization_id UUID,
  p_session_hash TEXT,
  p_approval_id UUID,
  p_risk_class TEXT,
  p_input_digest TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.autopilot_step_up_grants%ROWTYPE;
BEGIN
  IF p_jti IS NULL
     OR p_user_id IS NULL
     OR p_organization_id IS NULL
     OR p_session_hash IS NULL
     OR p_approval_id IS NULL
     OR p_risk_class IS NULL
     OR p_input_digest IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'STEP_UP_INVALID_INPUT', 'reason', 'All step-up binding parameters are required.');
  END IF;

  SELECT * INTO v_row
  FROM public.autopilot_step_up_grants
  WHERE jti = p_jti
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'STEP_UP_UNKNOWN_JTI', 'reason', 'Step-up grant was not issued by the server.');
  END IF;

  IF v_row.consumed_at IS NOT NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'STEP_UP_REPLAYED', 'reason', 'Step-up receipt has already been consumed.');
  END IF;

  IF v_row.expires_at <= pg_catalog.clock_timestamp() THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'STEP_UP_EXPIRED', 'reason', 'Step-up receipt has expired.');
  END IF;

  IF v_row.user_id IS DISTINCT FROM p_user_id THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'STEP_UP_ACTOR_MISMATCH', 'reason', 'Step-up grant actor mismatch.');
  END IF;

  IF v_row.organization_id IS DISTINCT FROM p_organization_id THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'STEP_UP_TENANT_MISMATCH', 'reason', 'Step-up grant workspace mismatch.');
  END IF;

  IF v_row.session_hash IS DISTINCT FROM p_session_hash THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'STEP_UP_SESSION_MISMATCH', 'reason', 'Step-up grant session mismatch.');
  END IF;

  IF v_row.approval_id IS DISTINCT FROM p_approval_id
     OR v_row.risk_class IS DISTINCT FROM p_risk_class
     OR v_row.input_digest IS DISTINCT FROM p_input_digest THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'STEP_UP_BINDING_MISMATCH', 'reason', 'Step-up grant binding mismatch.');
  END IF;

  UPDATE public.autopilot_step_up_grants
  SET consumed_at = pg_catalog.clock_timestamp()
  WHERE jti = p_jti AND consumed_at IS NULL;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'STEP_UP_REPLAYED', 'reason', 'Step-up receipt was consumed concurrently.');
  END IF;

  RETURN pg_catalog.jsonb_build_object('ok', true, 'jti', p_jti, 'method', v_row.method);
END;
$$;

REVOKE ALL ON FUNCTION public.consume_autopilot_step_up_receipt(UUID, UUID, UUID, TEXT, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_autopilot_step_up_receipt(UUID, UUID, UUID, TEXT, UUID, TEXT, TEXT) TO service_role;

-- Dedicated purpose/approval/organization-bound OTP consumer for Class C step-up (H1).
-- Prevents login/signup OTPs or OTPs issued for another approval/org from minting a Class C grant.
CREATE OR REPLACE FUNCTION public.verify_and_consume_step_up_otp(
  p_email TEXT,
  p_otp_hash TEXT,
  p_approval_id UUID,
  p_organization_id UUID,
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
  IF v_email = ''
     OR p_otp_hash IS NULL
     OR pg_catalog.char_length(p_otp_hash) <> 64
     OR p_approval_id IS NULL
     OR p_organization_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_request');
  END IF;

  SELECT * INTO v_row
  FROM public.auth_otps
  WHERE email = v_email
    AND consumed_at IS NULL
    AND expires_at > v_now
    AND COALESCE(metadata->>'scope', '') = 'class_c_step_up'
    AND COALESCE(metadata->>'approval_id', '') = p_approval_id::text
    AND COALESCE(metadata->>'organization_id', '') = p_organization_id::text
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_found_or_expired');
  END IF;

  IF v_row.attempts >= v_row.max_attempts THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'reason', 'too_many_attempts', 'attemptsRemaining', 0);
  END IF;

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

    RETURN pg_catalog.jsonb_build_object('ok', true, 'id', v_row.id);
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

REVOKE ALL ON FUNCTION public.verify_and_consume_step_up_otp(TEXT, TEXT, UUID, UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_and_consume_step_up_otp(TEXT, TEXT, UUID, UUID, TIMESTAMPTZ) TO service_role;

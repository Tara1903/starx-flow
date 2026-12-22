-- StarX Connect V1 (Phase 5) — Migration 1 of 3
-- OAuth 2.1 Clients (preregistered / CIMD / strict DCR), Consent Grants,
-- Single-Use Authorization Codes, Rotating Refresh Token Families, and
-- Append-Only Connect Security Event Ledger.
--
-- Security invariants:
--   * Zero plaintext auth codes, access tokens, refresh tokens, or client secrets stored.
--   * Explicit ALTER TABLE ... ENABLE ROW LEVEL SECURITY on every table.
--   * REVOKE ALL from PUBLIC, anon, authenticated; GRANT to service_role only.
--   * SECURITY DEFINER RPCs pin SET search_path = '' and use gen_random_uuid().

CREATE TABLE IF NOT EXISTS public.connect_oauth_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id TEXT NOT NULL UNIQUE,
  client_kind TEXT NOT NULL CHECK (client_kind IN ('preregistered', 'cimd', 'dcr')),
  client_name TEXT NOT NULL CHECK (length(client_name) BETWEEN 2 AND 120),
  verified_origin TEXT,
  logo_url TEXT,
  redirect_uris TEXT[] NOT NULL CHECK (array_length(redirect_uris, 1) BETWEEN 1 AND 5),
  allowed_scopes TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  token_endpoint_auth_method TEXT NOT NULL DEFAULT 'none'
    CHECK (token_endpoint_auth_method IN ('none', 'client_secret_post')),
  client_secret_hash TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
  trust_tier TEXT NOT NULL DEFAULT 'unverified_dcr'
    CHECK (trust_tier IN ('verified_partner', 'cimd_verified', 'unverified_dcr')),
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  metadata_fetched_at TIMESTAMPTZ,
  created_by_ip_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS public.connect_oauth_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id TEXT NOT NULL REFERENCES public.connect_oauth_clients(client_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  approved_scopes TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  resource_uri TEXT NOT NULL,
  consent_version TEXT NOT NULL DEFAULT 'v1',
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  revoke_reason TEXT,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_connect_oauth_grants_active
  ON public.connect_oauth_grants (client_id, user_id, organization_id)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_connect_oauth_grants_org
  ON public.connect_oauth_grants (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_connect_oauth_grants_user
  ON public.connect_oauth_grants (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.connect_oauth_auth_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash TEXT NOT NULL UNIQUE,
  client_id TEXT NOT NULL REFERENCES public.connect_oauth_clients(client_id) ON DELETE CASCADE,
  grant_id UUID NOT NULL REFERENCES public.connect_oauth_grants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  redirect_uri TEXT NOT NULL,
  resource_uri TEXT NOT NULL,
  approved_scopes TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  code_challenge TEXT NOT NULL CHECK (length(code_challenge) BETWEEN 43 AND 128),
  code_challenge_method TEXT NOT NULL CHECK (code_challenge_method = 'S256'),
  state_hash TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_connect_auth_codes_expires
  ON public.connect_oauth_auth_codes (expires_at)
  WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS public.connect_oauth_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL DEFAULT gen_random_uuid(),
  parent_token_id UUID REFERENCES public.connect_oauth_tokens(id) ON DELETE SET NULL,
  token_kind TEXT NOT NULL CHECK (token_kind IN ('access', 'refresh')),
  token_hash TEXT NOT NULL UNIQUE,
  grant_id UUID NOT NULL REFERENCES public.connect_oauth_grants(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL REFERENCES public.connect_oauth_clients(client_id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  resource_uri TEXT NOT NULL,
  scopes TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  expires_at TIMESTAMPTZ NOT NULL,
  rotated_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  reuse_detected_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_connect_tokens_family
  ON public.connect_oauth_tokens (family_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_connect_tokens_grant_active
  ON public.connect_oauth_tokens (grant_id, token_kind, expires_at)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS public.connect_security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'high', 'critical')),
  client_id TEXT,
  grant_id UUID,
  user_id UUID,
  organization_id UUID,
  request_id TEXT,
  ip_hash TEXT,
  details_redacted_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_connect_sec_events_org_created
  ON public.connect_security_events (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_connect_sec_events_type_created
  ON public.connect_security_events (event_type, created_at DESC);

-- Append-only guard for connect_security_events
CREATE OR REPLACE FUNCTION public.prevent_connect_security_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'connect_security_events is append-only; UPDATE and DELETE are prohibited';
END;
$$;

DROP TRIGGER IF EXISTS trg_connect_security_events_immutable ON public.connect_security_events;
CREATE TRIGGER trg_connect_security_events_immutable
  BEFORE UPDATE OR DELETE ON public.connect_security_events
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_connect_security_event_mutation();

-- Atomic single-use authorization code consumption (prevents concurrent code replay!)
CREATE OR REPLACE FUNCTION public.consume_connect_auth_code(
  p_code_hash TEXT,
  p_client_id TEXT,
  p_redirect_uri TEXT
)
RETURNS TABLE (
  id UUID,
  grant_id UUID,
  user_id UUID,
  organization_id UUID,
  resource_uri TEXT,
  approved_scopes TEXT[],
  code_challenge TEXT,
  code_challenge_method TEXT,
  state_hash TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.connect_oauth_auth_codes c
  SET consumed_at = clock_timestamp()
  WHERE c.code_hash = p_code_hash
    AND c.client_id = p_client_id
    AND c.redirect_uri = p_redirect_uri
    AND c.consumed_at IS NULL
    AND c.expires_at > clock_timestamp()
  RETURNING
    c.id,
    c.grant_id,
    c.user_id,
    c.organization_id,
    c.resource_uri,
    c.approved_scopes,
    c.code_challenge,
    c.code_challenge_method,
    c.state_hash;
END;
$$;

-- Atomic refresh token rotation with concurrent replay & token-family reuse revocation!
CREATE OR REPLACE FUNCTION public.rotate_connect_refresh_token(
  p_refresh_hash TEXT,
  p_client_id TEXT,
  p_expected_resource TEXT,
  p_new_access_hash TEXT,
  p_new_refresh_hash TEXT,
  p_access_expires_at TIMESTAMPTZ,
  p_refresh_expires_at TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tok public.connect_oauth_tokens%ROWTYPE;
  v_grant public.connect_oauth_grants%ROWTYPE;
  v_client_status TEXT;
BEGIN
  SELECT * INTO v_tok
  FROM public.connect_oauth_tokens
  WHERE token_hash = p_refresh_hash
    AND token_kind = 'refresh'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_REFRESH_TOKEN');
  END IF;

  IF v_tok.client_id <> p_client_id THEN
    RETURN jsonb_build_object('ok', false, 'code', 'CLIENT_MISMATCH');
  END IF;

  IF v_tok.resource_uri <> p_expected_resource THEN
    RETURN jsonb_build_object('ok', false, 'code', 'RESOURCE_MISMATCH');
  END IF;

  -- Reuse detection: already rotated token presented again -> revoke ENTIRE token family!
  IF v_tok.rotated_at IS NOT NULL THEN
    UPDATE public.connect_oauth_tokens
    SET revoked_at = COALESCE(revoked_at, clock_timestamp()),
        reuse_detected_at = COALESCE(reuse_detected_at, clock_timestamp())
    WHERE family_id = v_tok.family_id;

    INSERT INTO public.connect_security_events (
      event_type, severity, client_id, grant_id, user_id, organization_id, details_redacted_json
    ) VALUES (
      'refresh_token_reuse_detected', 'critical', v_tok.client_id, v_tok.grant_id,
      v_tok.user_id, v_tok.organization_id,
      jsonb_build_object('family_id', v_tok.family_id, 'revoked_family', true)
    );

    RETURN jsonb_build_object('ok', false, 'code', 'REFRESH_TOKEN_REUSE_DETECTED', 'familyId', v_tok.family_id);
  END IF;

  IF v_tok.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'TOKEN_REVOKED');
  END IF;

  IF v_tok.expires_at <= clock_timestamp() THEN
    RETURN jsonb_build_object('ok', false, 'code', 'TOKEN_EXPIRED');
  END IF;

  SELECT status INTO v_client_status
  FROM public.connect_oauth_clients
  WHERE client_id = v_tok.client_id;

  IF v_client_status IS DISTINCT FROM 'active' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'CLIENT_INACTIVE');
  END IF;

  SELECT * INTO v_grant
  FROM public.connect_oauth_grants
  WHERE id = v_tok.grant_id;

  IF NOT FOUND OR v_grant.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'GRANT_REVOKED');
  END IF;

  UPDATE public.connect_oauth_tokens
  SET rotated_at = clock_timestamp(), last_used_at = clock_timestamp()
  WHERE id = v_tok.id;

  INSERT INTO public.connect_oauth_tokens (
    family_id, parent_token_id, token_kind, token_hash, grant_id, client_id,
    user_id, organization_id, resource_uri, scopes, expires_at
  ) VALUES (
    v_tok.family_id, v_tok.id, 'access', p_new_access_hash, v_tok.grant_id, v_tok.client_id,
    v_tok.user_id, v_tok.organization_id, v_tok.resource_uri, v_tok.scopes, p_access_expires_at
  );

  INSERT INTO public.connect_oauth_tokens (
    family_id, parent_token_id, token_kind, token_hash, grant_id, client_id,
    user_id, organization_id, resource_uri, scopes, expires_at
  ) VALUES (
    v_tok.family_id, v_tok.id, 'refresh', p_new_refresh_hash, v_tok.grant_id, v_tok.client_id,
    v_tok.user_id, v_tok.organization_id, v_tok.resource_uri, v_tok.scopes, p_refresh_expires_at
  );

  UPDATE public.connect_oauth_grants
  SET last_used_at = clock_timestamp(), updated_at = clock_timestamp()
  WHERE id = v_tok.grant_id;

  RETURN jsonb_build_object(
    'ok', true,
    'familyId', v_tok.family_id,
    'grantId', v_tok.grant_id,
    'userId', v_tok.user_id,
    'organizationId', v_tok.organization_id,
    'resourceUri', v_tok.resource_uri,
    'scopes', to_jsonb(v_tok.scopes)
  );
END;
$$;

ALTER TABLE public.connect_oauth_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connect_oauth_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connect_oauth_auth_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connect_oauth_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connect_security_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.connect_oauth_clients FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.connect_oauth_grants FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.connect_oauth_auth_codes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.connect_oauth_tokens FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.connect_security_events FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.connect_oauth_clients TO service_role;
GRANT ALL ON TABLE public.connect_oauth_grants TO service_role;
GRANT ALL ON TABLE public.connect_oauth_auth_codes TO service_role;
GRANT ALL ON TABLE public.connect_oauth_tokens TO service_role;
GRANT SELECT, INSERT ON TABLE public.connect_security_events TO service_role;

REVOKE ALL ON FUNCTION public.prevent_connect_security_event_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.consume_connect_auth_code(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rotate_connect_refresh_token(TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.consume_connect_auth_code(TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.rotate_connect_refresh_token(TEXT, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ) TO service_role;

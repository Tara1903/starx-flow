-- StarX Flow Phase 5.1 — Migration 3 of 3
-- Consolidated atomic RPCs collapsing sequential cross-region PostgREST round trips:
--   1. public.get_organization_entitlements_snapshot(p_organization_id uuid)
--      -> Collapses 2 sequential hops (6 queries) into 1 round trip across all 22+ app callers!
--   2. public.authenticate_and_admit_connect_request(...)
--      -> Collapses Connect authZ (feature flags + token/key + grant/client + member role + org +
--         entitlements + debounced API key last_used_at + rate limit) into 1 atomic DB round trip!
--
-- Security invariants:
--   * Strictly additive; zero schema destruction.
--   * SECURITY DEFINER with SET search_path = '' and fully schema-qualified table refs.
--   * REVOKE ALL from PUBLIC, anon, authenticated; GRANT EXECUTE to service_role ONLY.
--   * Unauthenticated / revoked / mismatched tokens NEVER write rate-limit buckets.
--   * Platform-scoped developer_api_keys remain strictly rejected on workspace endpoints.

-- 1. Single-round-trip entitlements snapshot (billing parent ownership verified atomically)
CREATE OR REPLACE FUNCTION public.get_organization_entitlements_snapshot(
  p_organization_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_org_found BOOLEAN := false;
  v_org_status TEXT := NULL;
  v_org_plan TEXT := NULL;
  v_settings JSONB := '{}'::jsonb;
  v_is_archived BOOLEAN := false;
  v_candidate_parent_txt TEXT := '';
  v_candidate_parent UUID := NULL;
  v_billing_org_id UUID := p_organization_id;
  v_shared_owner BOOLEAN := false;
  v_sub JSONB := NULL;
  v_addons JSONB := '[]'::jsonb;
  v_overrides JSONB := '[]'::jsonb;
  v_internal JSONB := NULL;
BEGIN
  IF p_organization_id IS NULL THEN
    RETURN jsonb_build_object('orgFound', false);
  END IF;

  SELECT true, o.status, o.plan, COALESCE(o.settings, '{}'::jsonb)
    INTO v_org_found, v_org_status, v_org_plan, v_settings
  FROM public.organizations o
  WHERE o.id = p_organization_id;

  IF NOT COALESCE(v_org_found, false) THEN
    RETURN jsonb_build_object('orgFound', false, 'billingOrgId', p_organization_id, 'isArchived', false);
  END IF;

  v_is_archived := (
    jsonb_typeof(v_settings -> 'archivedAt') = 'string'
    AND length(btrim(v_settings ->> 'archivedAt')) > 0
  );

  v_candidate_parent_txt := btrim(COALESCE(v_settings ->> 'billingOrganizationId', ''));
  IF v_candidate_parent_txt ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    v_candidate_parent := v_candidate_parent_txt::UUID;
    IF v_candidate_parent <> p_organization_id THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.organization_members cm
        JOIN public.organization_members pm
          ON pm.user_id = cm.user_id
         AND pm.organization_id = v_candidate_parent
         AND pm.role = 'owner'
        WHERE cm.organization_id = p_organization_id
          AND cm.role = 'owner'
      ) INTO v_shared_owner;

      IF v_shared_owner THEN
        v_billing_org_id := v_candidate_parent;
      END IF;
    END IF;
  END IF;

  SELECT jsonb_build_object(
    'plan_id', s.plan_id,
    'selected_platform', s.selected_platform,
    'status', s.status,
    'trial_ends_at', s.trial_ends_at,
    'grace_period_ends_at', s.grace_period_ends_at,
    'current_period_end', s.current_period_end,
    'is_reviewer_exempt', s.is_reviewer_exempt
  ) INTO v_sub
  FROM public.subscriptions s
  WHERE s.organization_id = v_billing_org_id
  ORDER BY s.updated_at DESC
  LIMIT 1;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'addon_id', a.addon_id,
    'kind', a.kind,
    'resource', a.resource,
    'remaining_quantity', a.remaining_quantity,
    'expires_at', a.expires_at,
    'status', a.status
  )), '[]'::jsonb) INTO v_addons
  FROM public.subscription_addons a
  WHERE a.organization_id = v_billing_org_id
    AND a.status = 'active';

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'resource', ov.resource,
    'override_value', ov.override_value,
    'expires_at', ov.expires_at
  )), '[]'::jsonb) INTO v_overrides
  FROM public.entitlement_overrides ov
  WHERE ov.organization_id = v_billing_org_id
    AND ov.revoked_at IS NULL
    AND (ov.expires_at IS NULL OR ov.expires_at > v_now);

  -- Internal non-revenue HQ entitlement policy
  SELECT jsonb_build_object(
    'plan_equivalent', ibe.plan_equivalent,
    'is_non_revenue', ibe.is_non_revenue,
    'status', ibe.status,
    'track_internal_usage', ibe.track_internal_usage
  ) INTO v_internal
  FROM public.internal_business_entitlements ibe
  WHERE ibe.organization_id = v_billing_org_id
    AND ibe.status = 'active'
    AND ibe.is_non_revenue = true
  LIMIT 1;

  RETURN jsonb_build_object(
    'orgFound', true,
    'orgStatus', v_org_status,
    'orgPlan', v_org_plan,
    'billingOrgId', v_billing_org_id,
    'billingParentInvalid', (
      v_candidate_parent_txt <> ''
      AND v_candidate_parent IS NULL
    ),
    'billingParentUnshared', (
      v_candidate_parent IS NOT NULL
      AND v_candidate_parent <> p_organization_id
      AND NOT v_shared_owner
    ),
    'isArchived', v_is_archived,
    'subscription', v_sub,
    'addons', v_addons,
    'overrides', v_overrides,
    'internalPolicy', v_internal
  );
END;
$$;

-- 2. Single-round-trip Connect authentication, 12-way authZ inputs, entitlements & rate limit
CREATE OR REPLACE FUNCTION public.authenticate_and_admit_connect_request(
  p_auth_kind TEXT,
  p_token_hash TEXT,
  p_expected_resource TEXT,
  p_ip_hash TEXT DEFAULT NULL,
  p_transport TEXT DEFAULT 'mcp',
  p_default_rpm INT DEFAULT 120,
  p_window_seconds INT DEFAULT 60
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_global_flag BOOLEAN := false;
  v_mcp_flag BOOLEAN := false;
  v_dev_flag BOOLEAN := false;
  v_tok public.connect_oauth_tokens%ROWTYPE;
  v_grant_found BOOLEAN := false;
  v_grant_revoked TIMESTAMPTZ := NULL;
  v_grant_scopes TEXT[] := ARRAY[]::TEXT[];
  v_client_found BOOLEAN := false;
  v_client_status TEXT := NULL;
  v_client_scopes TEXT[] := ARRAY[]::TEXT[];
  v_key RECORD;
  v_role TEXT := NULL;
  v_org_id UUID := NULL;
  v_user_id UUID := NULL;
  v_client_id TEXT := NULL;
  v_grant_id UUID := NULL;
  v_api_key_id UUID := NULL;
  v_scopes TEXT[] := ARRAY[]::TEXT[];
  v_rpm INT := GREATEST(1, LEAST(600, COALESCE(p_default_rpm, 120)));
  v_win_secs INT := GREATEST(1, LEAST(3600, COALESCE(p_window_seconds, 60)));
  v_need_key_touch BOOLEAN := false;
  v_ent JSONB;
  v_rl JSONB;
BEGIN
  IF COALESCE(p_transport, '') NOT IN ('mcp', 'rest') THEN
    RETURN jsonb_build_object(
      'ok', false,
      'status', 503,
      'code', 'CONNECT_MCP_DISABLED',
      'message', 'Unsupported Connect transport.'
    );
  END IF;

  -- 1. Live feature-flag kill switch check (0ms staleness!)
  SELECT
    COALESCE(bool_or(enabled) FILTER (WHERE flag_key = 'connect.global_enabled'), false),
    COALESCE(bool_or(enabled) FILTER (WHERE flag_key = 'connect.mcp_enabled'), false),
    COALESCE(bool_or(enabled) FILTER (WHERE flag_key = 'connect.dev_api_enabled'), false)
    INTO v_global_flag, v_mcp_flag, v_dev_flag
  FROM public.feature_flags
  WHERE flag_key IN ('connect.global_enabled', 'connect.mcp_enabled', 'connect.dev_api_enabled');

  IF NOT v_global_flag
     OR (p_transport = 'mcp' AND NOT v_mcp_flag)
     OR (p_transport = 'rest' AND NOT v_dev_flag) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'status', 503,
      'code', CASE WHEN p_transport = 'rest' THEN 'CONNECT_DEV_API_DISABLED' ELSE 'CONNECT_MCP_DISABLED' END,
      'message', 'StarX Connect endpoint is disabled pending confirmation.'
    );
  END IF;

  -- 2. Credential verification (no rate-limit bucket writes on invalid creds!)
  IF p_auth_kind = 'oauth' THEN
    SELECT * INTO v_tok
    FROM public.connect_oauth_tokens
    WHERE token_hash = p_token_hash
      AND token_kind = 'access'
    LIMIT 1;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'status', 401, 'code', 'INVALID_TOKEN', 'message', 'OAuth access token not recognized.');
    END IF;

    SELECT true, revoked_at, approved_scopes
      INTO v_grant_found, v_grant_revoked, v_grant_scopes
    FROM public.connect_oauth_grants
    WHERE id = v_tok.grant_id;

    SELECT true, status, allowed_scopes
      INTO v_client_found, v_client_status, v_client_scopes
    FROM public.connect_oauth_clients
    WHERE client_id = v_tok.client_id;

    IF v_tok.revoked_at IS NOT NULL OR NOT COALESCE(v_grant_found, false) OR v_grant_revoked IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'status', 401, 'code', 'TOKEN_REVOKED', 'message', 'OAuth access token or user consent grant has been revoked.');
    END IF;

    IF NOT COALESCE(v_client_found, false) OR v_client_status IS DISTINCT FROM 'active' THEN
      RETURN jsonb_build_object('ok', false, 'status', 401, 'code', 'CLIENT_INACTIVE', 'message', 'OAuth client is suspended or revoked.');
    END IF;

    IF v_tok.expires_at IS NULL OR v_tok.expires_at <= v_now THEN
      RETURN jsonb_build_object('ok', false, 'status', 401, 'code', 'TOKEN_EXPIRED', 'message', 'OAuth access token has expired; refresh required.');
    END IF;

    IF p_expected_resource IS NULL OR v_tok.resource_uri IS DISTINCT FROM p_expected_resource THEN
      RETURN jsonb_build_object('ok', false, 'status', 401, 'code', 'INVALID_AUDIENCE', 'message', 'Token audience does not match this StarX Connect server.');
    END IF;

    SELECT m.role INTO v_role
    FROM public.organization_members m
    WHERE m.organization_id = v_tok.organization_id
      AND m.user_id = v_tok.user_id
    LIMIT 1;

    IF v_role IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'status', 403, 'code', 'MEMBERSHIP_REVOKED', 'message', 'User is no longer a member of the authorized workspace.');
    END IF;

    -- Restrictive 3-way scope intersection (token ∩ grant ∩ client)
    SELECT COALESCE(array_agg(s), ARRAY[]::TEXT[]) INTO v_scopes
    FROM unnest(COALESCE(v_tok.scopes, ARRAY[]::TEXT[])) AS s
    WHERE s = ANY(COALESCE(v_grant_scopes, ARRAY[]::TEXT[]))
      AND s = ANY(COALESCE(v_client_scopes, ARRAY[]::TEXT[]));

    v_org_id := v_tok.organization_id;
    v_user_id := v_tok.user_id;
    v_client_id := v_tok.client_id;
    v_grant_id := v_tok.grant_id;

  ELSIF p_auth_kind = 'api_key' THEN
    SELECT id, name, key_prefix, organization_id, created_by, domain_scope, key_kind, scopes, rate_limit_rpm, status, expires_at, last_used_at, last_used_ip_hash
      INTO v_key
    FROM public.developer_api_keys
    WHERE key_hash = p_token_hash
    LIMIT 1;

    -- STRICT: Reject platform-scoped keys on customer workspace APIs!
    IF NOT FOUND
       OR v_key.domain_scope IS DISTINCT FROM 'workspace'
       OR v_key.organization_id IS NULL
       OR v_key.status IS DISTINCT FROM 'active'
       OR (v_key.expires_at IS NOT NULL AND v_key.expires_at <= v_now) THEN
      RETURN jsonb_build_object('ok', false, 'status', 401, 'code', 'INVALID_API_KEY', 'message', 'Workspace developer API key is invalid, expired, revoked, or platform-scoped.');
    END IF;

    -- Fail closed if key creator is missing/deleted (prevents role escalation to admin!)
    IF v_key.created_by IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'status', 403, 'code', 'KEY_OWNER_REMOVED', 'message', 'API key creator is no longer associated with the workspace.');
    END IF;

    SELECT m.role INTO v_role
    FROM public.organization_members m
    WHERE m.organization_id = v_key.organization_id
      AND m.user_id = v_key.created_by
    LIMIT 1;

    IF v_role IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'status', 403, 'code', 'KEY_OWNER_REMOVED', 'message', 'API key creator is no longer a member of the workspace.');
    END IF;

    v_need_key_touch := (
      v_key.last_used_at IS NULL
      OR v_key.last_used_at <= v_now - INTERVAL '5 minutes'
      OR (p_ip_hash IS NOT NULL AND v_key.last_used_ip_hash IS DISTINCT FROM p_ip_hash)
    );

    v_org_id := v_key.organization_id;
    v_user_id := v_key.created_by;
    v_client_id := 'api_key:' || v_key.id::text;
    v_api_key_id := v_key.id;
    v_scopes := COALESCE(v_key.scopes, ARRAY[]::TEXT[]);
    v_rpm := GREATEST(1, LEAST(600, COALESCE(v_key.rate_limit_rpm, 60)));

  ELSE
    RETURN jsonb_build_object('ok', false, 'status', 401, 'code', 'INVALID_TOKEN', 'message', 'Unsupported bearer token format for StarX Connect.');
  END IF;

  -- 3. Live workspace status & full entitlements snapshot
  v_ent := public.get_organization_entitlements_snapshot(v_org_id);
  IF NOT COALESCE((v_ent ->> 'orgFound')::BOOLEAN, false)
     OR COALESCE(v_ent ->> 'orgStatus', '') = 'suspended' THEN
    RETURN jsonb_build_object('ok', false, 'status', 403, 'code', 'WORKSPACE_SUSPENDED', 'message', 'Authorized workspace is suspended or unavailable.');
  END IF;

  -- 3b. Debounced API-key last_used_at write STRICTLY AFTER workspace-status check!
  IF p_auth_kind = 'api_key' AND v_need_key_touch AND v_api_key_id IS NOT NULL THEN
    UPDATE public.developer_api_keys
    SET last_used_at = v_now,
        last_used_ip_hash = COALESCE(p_ip_hash, last_used_ip_hash)
    WHERE id = v_api_key_id;
  END IF;

  -- 4. Atomic fixed-window org rate limit (only admitted for authenticated principals)
  v_rl := public.admit_connect_rate_limit('connect:org:' || v_org_id::text, v_rpm, v_win_secs);

  RETURN jsonb_build_object(
    'ok', true,
    'authKind', p_auth_kind,
    'userId', v_user_id,
    'organizationId', v_org_id,
    'role', COALESCE(v_role, 'viewer'),
    'clientId', v_client_id,
    'grantId', v_grant_id,
    'apiKeyId', v_api_key_id,
    'scopes', to_jsonb(v_scopes),
    'rateLimitRpm', v_rpm,
    'entitlementsSnapshot', v_ent,
    'rateLimit', v_rl
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_organization_entitlements_snapshot(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.authenticate_and_admit_connect_request(TEXT, TEXT, TEXT, TEXT, TEXT, INT, INT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_organization_entitlements_snapshot(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.authenticate_and_admit_connect_request(TEXT, TEXT, TEXT, TEXT, TEXT, INT, INT) TO service_role;

NOTIFY pgrst, 'reload schema';

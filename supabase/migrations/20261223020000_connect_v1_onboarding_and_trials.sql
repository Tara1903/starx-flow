-- StarX Connect V1 (Phase 5) — Migration 2 of 3
-- One-time trial eligibility anti-abuse ledger, resumable agentic onboarding
-- sessions, and backward-compatible workspace-scoped columns on developer_api_keys.
--
-- Security invariants:
--   * Existing platform developer_api_keys remain domain_scope='platform', organization_id=NULL.
--   * Platform keys can NEVER become workspace-scoped customer credentials implicitly.
--   * Atomic concurrent trial claim & API key quota admission via advisory locks.

CREATE TABLE IF NOT EXISTS public.connect_trial_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_hash TEXT NOT NULL UNIQUE CHECK (length(identity_hash) = 64),
  first_organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  source TEXT NOT NULL DEFAULT 'connect' CHECK (source IN ('signup', 'connect', 'api')),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS public.connect_onboarding_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id TEXT REFERENCES public.connect_oauth_clients(client_id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'previewed', 'tested', 'awaiting_approval', 'activated', 'cancelled')),
  business_type TEXT,
  draft_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  test_results_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  unresolved_items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  approval_id UUID,
  activated_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (clock_timestamp() + interval '14 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_connect_onboarding_user
  ON public.connect_onboarding_sessions (user_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_connect_onboarding_org
  ON public.connect_onboarding_sessions (organization_id, updated_at DESC);

-- Additive backward-compatible columns on existing public.developer_api_keys
ALTER TABLE public.developer_api_keys
  ADD COLUMN IF NOT EXISTS domain_scope TEXT NOT NULL DEFAULT 'platform',
  ADD COLUMN IF NOT EXISTS key_kind TEXT NOT NULL DEFAULT 'admin',
  ADD COLUMN IF NOT EXISTS rate_limit_rpm INT NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS last_used_ip_hash TEXT,
  ADD COLUMN IF NOT EXISTS rotation_of_id UUID REFERENCES public.developer_api_keys(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'developer_api_keys_domain_scope_chk'
  ) THEN
    ALTER TABLE public.developer_api_keys
      ADD CONSTRAINT developer_api_keys_domain_scope_chk
      CHECK (
        domain_scope IN ('platform', 'workspace')
        AND key_kind IN ('admin', 'workspace_api', 'widget_diagnostic')
        AND rate_limit_rpm BETWEEN 1 AND 600
        AND (
          (domain_scope = 'platform' AND organization_id IS NULL)
          OR (domain_scope = 'workspace' AND organization_id IS NOT NULL)
        )
      );
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_dev_api_keys_org_active
  ON public.developer_api_keys (organization_id, domain_scope, status)
  WHERE status = 'active';

-- Atomic one-time trial eligibility reservation (prevents concurrent duplicate trials!)
CREATE OR REPLACE FUNCTION public.claim_connect_trial_slot(
  p_identity_hash TEXT,
  p_organization_id UUID,
  p_source TEXT DEFAULT 'connect'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inserted_id UUID;
  v_existing public.connect_trial_ledger%ROWTYPE;
BEGIN
  IF p_identity_hash IS NULL OR length(p_identity_hash) <> 64 THEN
    RETURN jsonb_build_object('claimed', false, 'code', 'INVALID_IDENTITY_HASH');
  END IF;

  INSERT INTO public.connect_trial_ledger (identity_hash, first_organization_id, source)
  VALUES (p_identity_hash, p_organization_id, p_source)
  ON CONFLICT (identity_hash) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NOT NULL THEN
    RETURN jsonb_build_object('claimed', true, 'code', 'TRIAL_ELIGIBLE', 'ledgerId', v_inserted_id);
  END IF;

  SELECT * INTO v_existing
  FROM public.connect_trial_ledger
  WHERE identity_hash = p_identity_hash;

  RETURN jsonb_build_object(
    'claimed', false,
    'code', 'TRIAL_ALREADY_USED',
    'firstOrganizationId', v_existing.first_organization_id,
    'grantedAt', v_existing.granted_at
  );
END;
$$;

-- Atomic workspace developer API key creation enforcing plan api_keys cap!
CREATE OR REPLACE FUNCTION public.provision_connect_developer_key_atomic(
  p_organization_id UUID,
  p_name TEXT,
  p_key_prefix TEXT,
  p_key_hash TEXT,
  p_scopes TEXT[],
  p_key_kind TEXT,
  p_rate_limit_rpm INT,
  p_expires_at TIMESTAMPTZ,
  p_created_by UUID,
  p_max_active_keys INT,
  p_rotation_of_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_active_count INT;
  v_new_id UUID;
BEGIN
  IF p_organization_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ORGANIZATION_REQUIRED');
  END IF;
  IF p_max_active_keys < 1 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'PLAN_API_KEYS_DISABLED');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('connect_api_key:' || p_organization_id::text, 0));

  SELECT count(*) INTO v_active_count
  FROM public.developer_api_keys
  WHERE organization_id = p_organization_id
    AND domain_scope = 'workspace'
    AND status = 'active'
    AND (expires_at IS NULL OR expires_at > clock_timestamp())
    AND (p_rotation_of_id IS NULL OR id <> p_rotation_of_id);

  IF v_active_count >= p_max_active_keys THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'API_KEY_LIMIT_REACHED',
      'activeCount', v_active_count,
      'limit', p_max_active_keys
    );
  END IF;

  INSERT INTO public.developer_api_keys (
    name, key_prefix, key_hash, scopes, organization_id, status,
    expires_at, created_by, domain_scope, key_kind, rate_limit_rpm, rotation_of_id
  ) VALUES (
    p_name, p_key_prefix, p_key_hash, p_scopes, p_organization_id, 'active',
    p_expires_at, p_created_by, 'workspace',
    CASE WHEN p_key_kind IN ('workspace_api', 'widget_diagnostic') THEN p_key_kind ELSE 'workspace_api' END,
    greatest(1, least(600, coalesce(p_rate_limit_rpm, 60))),
    p_rotation_of_id
  )
  RETURNING id INTO v_new_id;

  IF p_rotation_of_id IS NOT NULL THEN
    UPDATE public.developer_api_keys
    SET status = 'revoked', revoked_by = p_created_by, revoked_at = clock_timestamp()
    WHERE id = p_rotation_of_id
      AND organization_id = p_organization_id
      AND domain_scope = 'workspace'
      AND status = 'active';
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_new_id,
    'activeCount', v_active_count + 1,
    'limit', p_max_active_keys
  );
END;
$$;

ALTER TABLE public.connect_trial_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connect_onboarding_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.connect_trial_ledger FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.connect_onboarding_sessions FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.connect_trial_ledger TO service_role;
GRANT ALL ON TABLE public.connect_onboarding_sessions TO service_role;

REVOKE ALL ON FUNCTION public.claim_connect_trial_slot(TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.provision_connect_developer_key_atomic(UUID, TEXT, TEXT, TEXT, TEXT[], TEXT, INT, TIMESTAMPTZ, UUID, INT, UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_connect_trial_slot(TEXT, UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.provision_connect_developer_key_atomic(UUID, TEXT, TEXT, TEXT, TEXT[], TEXT, INT, TIMESTAMPTZ, UUID, INT, UUID) TO service_role;

-- ==============================================================================
-- STARX AGENTIC WORKFORCE V1 — MIGRATION 2: CONNECTIONS, PKCE & REMOTE MCP
-- Version: 20261222020000 (strictly additive; backward-compatible)
-- Preserves connected_accounts UNIQUE (organization_id, provider) untouched.
-- Never allows local stdio MCP transport or plaintext credentials.
-- ==============================================================================

-- 1. Extend oauth_states with OAuth 2.1 PKCE support (F-08 fix)
ALTER TABLE public.oauth_states
  ADD COLUMN IF NOT EXISTS code_challenge TEXT,
  ADD COLUMN IF NOT EXISTS code_challenge_method TEXT
    CHECK (code_challenge_method IS NULL OR code_challenge_method = 'S256'),
  ADD COLUMN IF NOT EXISTS encrypted_code_verifier TEXT,
  ADD COLUMN IF NOT EXISTS requested_scopes TEXT[],
  ADD COLUMN IF NOT EXISTS connection_instance_id UUID;

-- 2. Multi-instance External Connections (supports multiple MCP servers, REST APIs, etc.)
CREATE TABLE IF NOT EXISTS public.workforce_external_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider_key TEXT NOT NULL,
  instance_label TEXT NOT NULL,
  auth_kind TEXT NOT NULL CHECK (auth_kind IN ('oauth2', 'oauth2_pkce', 'api_key', 'bearer_token', 'webhook_only', 'none')),
  adapter_kind TEXT NOT NULL CHECK (adapter_kind IN ('native', 'custom_rest', 'mcp_remote')),
  linked_connected_account_id UUID REFERENCES public.connected_accounts(id) ON DELETE SET NULL,
  base_url TEXT,
  allowed_paths TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  -- Customer credentials encrypted strictly via enc:v2: HKDF domain-separated envelope (AAD-bound)
  encrypted_credentials TEXT,
  encryption_key_version TEXT NOT NULL DEFAULT 'v2',
  secret_fingerprint TEXT,
  secret_last4 TEXT,
  granted_scopes TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  token_expires_at TIMESTAMPTZ,
  refresh_lock_until TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'not_configured' CHECK (status IN (
    'requires_provider_app_setup',
    'requires_provider_review',
    'requires_customer_authorization',
    'requires_supported_plan',
    'not_configured',
    'degraded',
    'connected',
    'expired',
    'paused',
    'revoked'
  )),
  readiness_tier TEXT NOT NULL DEFAULT 'tier1_custom',
  rate_limit_rpm INT NOT NULL DEFAULT 30 CHECK (rate_limit_rpm BETWEEN 1 AND 300),
  timeout_ms INT NOT NULL DEFAULT 10000 CHECK (timeout_ms BETWEEN 1000 AND 30000),
  max_response_bytes INT NOT NULL DEFAULT 262144 CHECK (max_response_bytes BETWEEN 1024 AND 1048576),
  health_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_checked_at TIMESTAMPTZ,
  last_error_redacted TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (
    encrypted_credentials IS NULL
    OR encrypted_credentials LIKE 'enc:v2:%'
  ),
  CHECK ((domain_scope = 'platform' AND organization_id IS NULL) OR (domain_scope = 'workspace' AND organization_id IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_wf_ext_conn_org_provider_label
  ON public.workforce_external_connections (domain_scope, coalesce(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), provider_key, instance_label);

CREATE INDEX IF NOT EXISTS idx_wf_ext_conn_org_status
  ON public.workforce_external_connections (domain_scope, organization_id, status);

-- Wire FK from workforce_connection_grants.external_connection_id -> workforce_external_connections.id
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_wf_conn_grants_ext_conn'
  ) THEN
    ALTER TABLE public.workforce_connection_grants
      ADD CONSTRAINT fk_wf_conn_grants_ext_conn
      FOREIGN KEY (external_connection_id)
      REFERENCES public.workforce_external_connections(id)
      ON DELETE CASCADE;
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_wf_conn_grants_ext
  ON public.workforce_connection_grants (agent_id, external_connection_id)
  WHERE external_connection_id IS NOT NULL;

-- 3. Remote MCP Server Registry (HTTPS + Streamable HTTP ONLY — zero stdio!)
CREATE TABLE IF NOT EXISTS public.workforce_mcp_servers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  connection_id UUID NOT NULL REFERENCES public.workforce_external_connections(id) ON DELETE CASCADE,
  endpoint_url TEXT NOT NULL,
  transport TEXT NOT NULL DEFAULT 'streamable_http' CHECK (transport IN ('streamable_http', 'sse_legacy')),
  protocol_version TEXT,
  server_name TEXT,
  server_version TEXT,
  server_identity_hash TEXT,
  capabilities_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  resources_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  prompts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  timeout_ms INT NOT NULL DEFAULT 10000 CHECK (timeout_ms BETWEEN 1000 AND 30000),
  max_response_bytes INT NOT NULL DEFAULT 262144 CHECK (max_response_bytes BETWEEN 1024 AND 1048576),
  rate_limit_rpm INT NOT NULL DEFAULT 30 CHECK (rate_limit_rpm BETWEEN 1 AND 300),
  health_status TEXT NOT NULL DEFAULT 'pending',
  last_negotiated_at TIMESTAMPTZ,
  last_error_redacted TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'drift_suspended', 'revoked', 'error')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (connection_id),
  CHECK ((domain_scope = 'platform' AND organization_id IS NULL) OR (domain_scope = 'workspace' AND organization_id IS NOT NULL))
);

-- 4. Discovered MCP Tools (quarantined by default; pinned SHA-256 schema + description hashes)
CREATE TABLE IF NOT EXISTS public.workforce_discovered_tools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mcp_server_id UUID NOT NULL REFERENCES public.workforce_mcp_servers(id) ON DELETE CASCADE,
  domain_scope TEXT NOT NULL DEFAULT 'workspace' CHECK (domain_scope IN ('workspace', 'platform')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  tool_name TEXT NOT NULL,
  capability_id TEXT NOT NULL,
  description_sanitized TEXT NOT NULL DEFAULT '',
  description_sha256 TEXT NOT NULL,
  injection_flagged BOOLEAN NOT NULL DEFAULT false,
  input_schema_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_schema_json JSONB,
  schema_sha256 TEXT NOT NULL,
  is_mutating_hint BOOLEAN NOT NULL DEFAULT true,
  assigned_risk_class TEXT NOT NULL DEFAULT 'class_c_approval'
    CHECK (assigned_risk_class IN ('class_a_read', 'class_b_draft', 'class_c_approval', 'class_d_prohibited')),
  approval_state TEXT NOT NULL DEFAULT 'quarantined_pending_review'
    CHECK (approval_state IN ('quarantined_pending_review', 'approved_read', 'approved_write', 'drift_suspended', 'revoked')),
  approved_schema_sha256 TEXT,
  approved_description_sha256 TEXT,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (mcp_server_id, tool_name),
  UNIQUE (capability_id)
);

CREATE INDEX IF NOT EXISTS idx_wf_disc_tools_server_state
  ON public.workforce_discovered_tools (mcp_server_id, approval_state);

-- 5. RLS & Strict Zero-Secret Exposure Boundaries
ALTER TABLE public.workforce_external_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_mcp_servers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_discovered_tools ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.workforce_external_connections FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.workforce_mcp_servers FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.workforce_discovered_tools FROM PUBLIC, anon, authenticated;

-- Column-scoped SELECT on workforce_external_connections (NEVER grant encrypted_credentials to authenticated!)
GRANT SELECT (
  id, domain_scope, organization_id, provider_key, instance_label, auth_kind, adapter_kind,
  linked_connected_account_id, base_url, allowed_paths, encryption_key_version,
  secret_fingerprint, secret_last4, granted_scopes, token_expires_at, status,
  readiness_tier, rate_limit_rpm, timeout_ms, max_response_bytes, health_json,
  last_checked_at, last_error_redacted, created_at, updated_at
) ON public.workforce_external_connections TO authenticated;

GRANT SELECT ON public.workforce_mcp_servers TO authenticated;
GRANT SELECT ON public.workforce_discovered_tools TO authenticated;

GRANT ALL ON public.workforce_external_connections TO service_role;
GRANT ALL ON public.workforce_mcp_servers TO service_role;
GRANT ALL ON public.workforce_discovered_tools TO service_role;

DROP POLICY IF EXISTS wf_ext_conn_org_read ON public.workforce_external_connections;
CREATE POLICY wf_ext_conn_org_read ON public.workforce_external_connections
  FOR SELECT TO authenticated
  USING (domain_scope = 'workspace' AND organization_id IN (SELECT private.auth_user_org_ids()));

DROP POLICY IF EXISTS wf_mcp_servers_org_read ON public.workforce_mcp_servers;
CREATE POLICY wf_mcp_servers_org_read ON public.workforce_mcp_servers
  FOR SELECT TO authenticated
  USING (domain_scope = 'workspace' AND organization_id IN (SELECT private.auth_user_org_ids()));

DROP POLICY IF EXISTS wf_disc_tools_org_read ON public.workforce_discovered_tools;
CREATE POLICY wf_disc_tools_org_read ON public.workforce_discovered_tools
  FOR SELECT TO authenticated
  USING (domain_scope = 'workspace' AND organization_id IN (SELECT private.auth_user_org_ids()));

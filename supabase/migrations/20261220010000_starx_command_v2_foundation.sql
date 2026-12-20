-- StarX Command 2.0 — Phase 1 Foundation Migration (Additive, Category A)
-- 1. Normalized 9-role platform RBAC (strictly separated from organization_members.role & profiles.role)
-- 2. Immutable platform_audit_logs (engine-level UPDATE/DELETE prohibition)
-- 3. Short-lived command_step_up_grants & bounded support_access_grants (max 240 min)
-- 4. Non-destructive workspace suspension columns on public.organizations
-- 5. Remediation: tighten founding100_campaigns SELECT RLS (RSK-25)

-- ---------------------------------------------------------------------------
-- 1. Platform Roles & Assignments
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_roles (
  key TEXT PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_]{2,40}$'),
  display_name TEXT NOT NULL,
  description TEXT NOT NULL,
  is_system BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_roles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.platform_roles TO service_role;

CREATE TABLE IF NOT EXISTS public.platform_role_permissions (
  role_key TEXT NOT NULL REFERENCES public.platform_roles(key) ON DELETE CASCADE,
  permission_key TEXT NOT NULL CHECK (permission_key ~ '^[a-z][a-z0-9_.]+\.[a-z_]+$'),
  requires_step_up BOOLEAN NOT NULL DEFAULT false,
  scope_constraint JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (role_key, permission_key)
);

ALTER TABLE public.platform_role_permissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_role_permissions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.platform_role_permissions TO service_role;

CREATE TABLE IF NOT EXISTS public.platform_user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL REFERENCES public.platform_roles(key) ON DELETE RESTRICT,
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 3),
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_platform_user_roles_active
  ON public.platform_user_roles (user_id, role_key)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_platform_user_roles_user
  ON public.platform_user_roles (user_id)
  WHERE revoked_at IS NULL;

ALTER TABLE public.platform_user_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_user_roles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.platform_user_roles TO service_role;

-- Seed the 9 validated platform roles idempotently
INSERT INTO public.platform_roles (key, display_name, description, is_system) VALUES
  ('founder_owner', 'Founder / Platform Owner', 'Full governance, root assignments, break-glass approvals, protected against last-founder removal.', true),
  ('platform_admin', 'Platform Administrator', 'Broad operational control excluding root role grants and root credential rotation.', true),
  ('operations_admin', 'Operations Administrator', 'Customers, workspaces, incidents, scheduled jobs, and non-root integrations.', true),
  ('finance_admin', 'Finance Administrator', 'Billing, subscriptions, invoices, refunds, catalog drafts, offers, and entitlement overrides.', true),
  ('ai_infra_admin', 'AI Infrastructure Administrator', 'AI providers, routing policies, AI credential rotation, Fleet jobs, and SXIE operations.', true),
  ('security_admin', 'Security Administrator', 'PQC keys, audit exploration, session revocation, RBAC review, and GDPR/DSR oversight.', true),
  ('support_operator', 'Support Operator', 'Read-only customer/workspace inspection, demo leads, notes, and TTL-scoped support requests.', true),
  ('analyst', 'Analyst', 'Aggregated non-PII operational, commercial, and growth analytics with sanitized exports.', true),
  ('readonly_auditor', 'Read-only Auditor', 'Read-only access to audit logs, RBAC posture, compliance evidence, and commercial history.', true)
ON CONFLICT (key) DO NOTHING;

-- Backfill existing trusted super_admin -> founder_owner and admin -> platform_admin (no email matching!)
INSERT INTO public.platform_user_roles (user_id, role_key, reason)
SELECT p.id, 'founder_owner', 'Initial Command 2.0 backfill from verified profiles.role=super_admin'
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE p.role = 'super_admin'
ON CONFLICT DO NOTHING;

INSERT INTO public.platform_user_roles (user_id, role_key, reason)
SELECT p.id, 'platform_admin', 'Initial Command 2.0 backfill from verified profiles.role=admin'
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE p.role = 'admin'
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Immutable Platform Audit Logs (separate from tenant audit_logs)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL DEFAULT 'human' CHECK (actor_type IN ('human', 'system', 'cron', 'ai_executive', 'service')),
  actor_role_snapshot TEXT[] NOT NULL DEFAULT '{}'::text[],
  context_mode TEXT NOT NULL CHECK (context_mode IN ('platform', 'workspace', 'support', 'system', 'cron')),
  target_organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (char_length(trim(action)) BETWEEN 2 AND 120),
  target_type TEXT NOT NULL CHECK (char_length(trim(target_type)) BETWEEN 2 AND 80),
  target_id TEXT,
  scope TEXT NOT NULL DEFAULT 'platform',
  outcome TEXT NOT NULL CHECK (outcome IN ('allowed', 'denied', 'succeeded', 'failed', 'rolled_back')),
  correlation_id UUID NOT NULL DEFAULT gen_random_uuid(),
  reason TEXT,
  before_redacted JSONB,
  after_redacted JSONB,
  ip_hash TEXT,
  user_agent_truncated TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_platform_audit_created
  ON public.platform_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_audit_org
  ON public.platform_audit_logs (target_organization_id, created_at DESC)
  WHERE target_organization_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_platform_audit_actor
  ON public.platform_audit_logs (actor_user_id, created_at DESC)
  WHERE actor_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_platform_audit_corr
  ON public.platform_audit_logs (correlation_id);
CREATE INDEX IF NOT EXISTS idx_platform_audit_action
  ON public.platform_audit_logs (action, created_at DESC);

ALTER TABLE public.platform_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.platform_audit_logs TO service_role;

CREATE OR REPLACE FUNCTION public.prevent_platform_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'platform_audit_logs entries are strictly immutable';
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_platform_audit_mutation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tr_platform_audit_logs_immutable ON public.platform_audit_logs;
CREATE TRIGGER tr_platform_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.platform_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_platform_audit_mutation();

-- ---------------------------------------------------------------------------
-- 3. Step-Up Verification Grants & Scoped TTL Support Access Grants
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.command_step_up_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id_hash TEXT NOT NULL CHECK (char_length(session_id_hash) = 64),
  permission_scope TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('passkey', 'mfa_aal2', 'password_reauth')),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  CHECK (expires_at > verified_at AND expires_at <= verified_at + interval '15 minutes')
);

CREATE INDEX IF NOT EXISTS idx_command_step_up_lookup
  ON public.command_step_up_grants (user_id, session_id_hash, expires_at DESC)
  WHERE consumed_at IS NULL;

ALTER TABLE public.command_step_up_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.command_step_up_grants FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.command_step_up_grants TO service_role;

CREATE TABLE IF NOT EXISTS public.support_access_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  operator_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  access_mode TEXT NOT NULL DEFAULT 'read_only' CHECK (access_mode IN ('read_only', 'scoped_write')),
  scope_permissions TEXT[] NOT NULL DEFAULT ARRAY['workspace.read']::text[],
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 10),
  ticket_ref TEXT,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (expires_at > starts_at AND expires_at <= starts_at + interval '240 minutes')
);

CREATE INDEX IF NOT EXISTS idx_support_access_active
  ON public.support_access_grants (operator_user_id, target_organization_id, expires_at DESC)
  WHERE revoked_at IS NULL;

ALTER TABLE public.support_access_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.support_access_grants FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_access_grants TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Non-Destructive Workspace Suspension Columns
-- ---------------------------------------------------------------------------
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspended_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT,
  ADD COLUMN IF NOT EXISTS suspension_scope JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.organizations'::regclass
      AND conname = 'organizations_status_check'
  ) THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_status_check
      CHECK (status IN ('active', 'suspended', 'archived'));
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 5. Transactional RBAC & Suspension RPCs (service_role only)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assign_platform_role(
  p_actor_id UUID,
  p_target_user_id UUID,
  p_role_key TEXT,
  p_reason TEXT,
  p_expires_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF p_actor_id = p_target_user_id THEN
    RETURN jsonb_build_object('ok', false, 'code', 'SELF_GRANT_FORBIDDEN');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.platform_roles WHERE key = p_role_key) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'UNKNOWN_ROLE');
  END IF;
  INSERT INTO public.platform_user_roles (user_id, role_key, granted_by, reason, expires_at)
  VALUES (p_target_user_id, p_role_key, p_actor_id, trim(p_reason), p_expires_at)
  ON CONFLICT (user_id, role_key) WHERE revoked_at IS NULL
  DO UPDATE SET expires_at = EXCLUDED.expires_at, reason = EXCLUDED.reason, granted_by = EXCLUDED.granted_by
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('ok', true, 'id', v_id, 'roleKey', p_role_key);
END;
$$;

REVOKE ALL ON FUNCTION public.assign_platform_role(UUID, UUID, TEXT, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assign_platform_role(UUID, UUID, TEXT, TEXT, TIMESTAMPTZ) TO service_role;

CREATE OR REPLACE FUNCTION public.revoke_platform_role(
  p_actor_id UUID,
  p_target_user_id UUID,
  p_role_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_active_founders INTEGER;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('platform_roles_lock', 0));
  IF p_role_key = 'founder_owner' THEN
    SELECT count(*) INTO v_active_founders
    FROM public.platform_user_roles
    WHERE role_key = 'founder_owner'
      AND revoked_at IS NULL
      AND (expires_at IS NULL OR expires_at > clock_timestamp());
    IF v_active_founders <= 1 THEN
      RETURN jsonb_build_object('ok', false, 'code', 'LAST_FOUNDER_PROTECTED');
    END IF;
  END IF;

  UPDATE public.platform_user_roles
  SET revoked_at = clock_timestamp(), revoked_by = p_actor_id
  WHERE user_id = p_target_user_id AND role_key = p_role_key AND revoked_at IS NULL;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ROLE_NOT_ACTIVE');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_platform_role(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_platform_role(UUID, UUID, TEXT) TO service_role;

-- ---------------------------------------------------------------------------
-- 6. Security Fix (RSK-25): Restrict founding100_campaigns SELECT RLS
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.founding100_campaigns') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS f100_campaigns_read ON public.founding100_campaigns';
    EXECUTE 'REVOKE SELECT ON TABLE public.founding100_campaigns FROM anon, authenticated';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.founding100_campaigns TO service_role';
    EXECUTE 'CREATE POLICY f100_campaigns_service_only ON public.founding100_campaigns FOR ALL TO service_role USING ((SELECT auth.role()) = ''service_role'') WITH CHECK ((SELECT auth.role()) = ''service_role'')';
  END IF;
END $$;

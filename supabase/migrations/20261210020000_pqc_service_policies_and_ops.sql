-- StarX Flow Phase 2 Post-Quantum Service-Specific Policies & Audit Retention
-- Complies with docs/development/SECURITY-MIGRATION-STANDARD.md:
--   * Category A server-only internal tables (RLS enabled, zero client policies, REVOKE ALL from PUBLIC/anon/authenticated)
--   * SECURITY INVOKER retention functions with SET search_path = ''

CREATE TABLE IF NOT EXISTS public.service_identities (
  service_id TEXT PRIMARY KEY CHECK (char_length(service_id) BETWEEN 3 AND 120),
  description TEXT NOT NULL DEFAULT '',
  auth_policy TEXT NOT NULL CHECK (
    auth_policy IN ('legacy_permitted', 'hybrid_enrolled', 'hybrid_required', 'suspended', 'revoked')
  ),
  allowed_operations TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  allowed_audiences TEXT[] NOT NULL DEFAULT ARRAY['starx-flow-api']::TEXT[],
  allowed_organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  breakglass_until TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.service_identities ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.service_identities FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.service_identities TO service_role;

COMMENT ON TABLE public.service_identities IS 'Intentional Category A backend-only table: per-service hybrid authentication policies, permitted operations, audiences, and tenant scope. Server/service_role only.';

-- Seed existing non-Node PostgreSQL scheduler as explicitly legacy_permitted (cannot forge hybrid_required identities)
INSERT INTO public.service_identities (
  service_id,
  description,
  auth_policy,
  allowed_operations,
  allowed_audiences
)
VALUES (
  'supabase-pg-cron',
  'Supabase pg_cron pg_net HTTP trigger using Vault CRON_SECRET until PostgreSQL supports native PQC signing',
  'legacy_permitted',
  ARRAY['cron.process_jobs'],
  ARRAY['starx-flow-api']
)
ON CONFLICT (service_id) DO NOTHING;

-- Bounded retention cleanup for operational key lifecycle audit logs & expired nonces
CREATE OR REPLACE FUNCTION public.purge_old_service_key_audit_logs(
  p_retain_days INTEGER DEFAULT 90,
  p_limit INTEGER DEFAULT 1000
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_deleted INTEGER := 0;
  v_safe_days INTEGER := LEAST(GREATEST(COALESCE(p_retain_days, 90), 7), 3650);
  v_safe_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 1000), 1), 10000);
BEGIN
  WITH doomed AS (
    SELECT id
    FROM public.service_key_audit_logs
    WHERE created_at < (pg_catalog.clock_timestamp() - (v_safe_days || ' days')::interval)
    ORDER BY created_at ASC
    LIMIT v_safe_limit
  )
  DELETE FROM public.service_key_audit_logs l
  USING doomed d
  WHERE l.id = d.id;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_old_service_key_audit_logs(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_old_service_key_audit_logs(INTEGER, INTEGER) TO postgres, service_role;

-- Remove expired operational keys after retention window while keeping revoked/compromised audit tombstones
CREATE OR REPLACE FUNCTION public.purge_expired_service_signing_keys(
  p_grace_days INTEGER DEFAULT 30,
  p_limit INTEGER DEFAULT 500
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_deleted INTEGER := 0;
  v_safe_days INTEGER := LEAST(GREATEST(COALESCE(p_grace_days, 30), 1), 3650);
  v_safe_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 500), 1), 5000);
BEGIN
  WITH doomed AS (
    SELECT id
    FROM public.service_signing_keys
    WHERE status IN ('expired', 'rotated')
      AND expires_at IS NOT NULL
      AND expires_at < (pg_catalog.clock_timestamp() - (v_safe_days || ' days')::interval)
    ORDER BY expires_at ASC
    LIMIT v_safe_limit
  )
  DELETE FROM public.service_signing_keys k
  USING doomed d
  WHERE k.id = d.id;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_expired_service_signing_keys(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_expired_service_signing_keys(INTEGER, INTEGER) TO postgres, service_role;

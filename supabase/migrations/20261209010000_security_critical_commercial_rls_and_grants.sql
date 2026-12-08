-- StarX Flow Critical Security Remediation (Phase 2)
-- Fixes 5x ERROR `rls_disabled_in_public` introduced in 20261206100000_commercial_architecture_v1.sql.
-- Applies least-privilege table grants + Row-Level Security across billing, AI credit accounting,
-- usage ledger, distributed rate limits, and platform entitlement overrides.

-- 1. Enable Row-Level Security on all five exposed commercial/accounting tables
ALTER TABLE public.subscription_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_credit_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.distributed_rate_limit_buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entitlement_overrides ENABLE ROW LEVEL SECURITY;

-- 2. Strip broad pg_default_acl grants from PUBLIC, anon, and authenticated
REVOKE ALL ON TABLE public.subscription_addons FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.ai_credit_reservations FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.usage_ledger FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.distributed_rate_limit_buckets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.entitlement_overrides FROM PUBLIC, anon, authenticated;

-- 3. Preserve authoritative backend (service_role) access
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.subscription_addons TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_credit_reservations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.usage_ledger TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.distributed_rate_limit_buckets TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.entitlement_overrides TO service_role;

-- 4. Customer-facing read-only visibility where genuinely required (zero client writes)
GRANT SELECT ON TABLE public.subscription_addons TO authenticated;
GRANT SELECT ON TABLE public.usage_ledger TO authenticated;

DROP POLICY IF EXISTS subscription_addons_workspace_select ON public.subscription_addons;
CREATE POLICY subscription_addons_workspace_select ON public.subscription_addons
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.organization_members m
      WHERE m.organization_id = subscription_addons.organization_id
        AND m.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS usage_ledger_workspace_select ON public.usage_ledger;
CREATE POLICY usage_ledger_workspace_select ON public.usage_ledger
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.organization_members m
      WHERE m.organization_id = usage_ledger.organization_id
        AND m.user_id = (SELECT auth.uid())
    )
  );

-- 5. Backend-only accounting / rate-limit / platform-override tables remain default-deny for client roles
COMMENT ON TABLE public.ai_credit_reservations IS 'Backend-only (service_role); RLS enabled with default-deny against client manipulation.';
COMMENT ON TABLE public.distributed_rate_limit_buckets IS 'Backend-only (service_role); RLS enabled with default-deny to prevent client rate-limit bypass.';
COMMENT ON TABLE public.entitlement_overrides IS 'Platform-admin backend-only (service_role); RLS enabled with default-deny to prevent tenant privilege escalation.';

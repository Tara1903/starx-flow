-- StarX Flow Function & Privileged Helper Security Remediation (Phase 3 §6 & §8)
-- Fixes:
--   * function_search_path_mutable: public.consume_rate_limit_token
--   * anon_security_definer_function_executable: public.cancel_inactive_fleet_agent()
--   * authenticated_security_definer_function_executable:
--       cancel_inactive_fleet_agent(), handle_new_user(), increment_workflow_stats(uuid, numeric),
--       auth_user_org_ids(), is_org_admin(uuid), is_org_empty(uuid)

-- 1. Create non-exposed private schema for internal RLS helpers (excluded from PostgREST API schemas)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO postgres, authenticated, service_role;

-- 2. Relocate internal RLS helper functions to non-exposed `private` schema with empty search_path
CREATE OR REPLACE FUNCTION private.auth_user_org_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT organization_id
  FROM public.organization_members
  WHERE user_id = (SELECT auth.uid());
$$;

CREATE OR REPLACE FUNCTION private.is_org_admin(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN (SELECT auth.uid()) IS NULL OR p_org_id IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.organization_members
      WHERE organization_id = p_org_id
        AND user_id = (SELECT auth.uid())
        AND role IN ('owner', 'admin')
    )
  END;
$$;

CREATE OR REPLACE FUNCTION private.is_org_empty(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN (SELECT auth.uid()) IS NULL OR p_org_id IS NULL THEN false
    ELSE NOT EXISTS (
      SELECT 1
      FROM public.organization_members
      WHERE organization_id = p_org_id
    )
  END;
$$;

REVOKE ALL ON FUNCTION private.auth_user_org_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.auth_user_org_ids() TO postgres, authenticated, service_role;

REVOKE ALL ON FUNCTION private.is_org_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_org_admin(uuid) TO postgres, authenticated, service_role;

REVOKE ALL ON FUNCTION private.is_org_empty(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_org_empty(uuid) TO postgres, authenticated, service_role;

-- 3. Atomically repoint all existing RLS policies from public helper functions to private.*
DO $$
DECLARE
  pol RECORD;
  v_qual TEXT;
  v_check TEXT;
  v_sql TEXT;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE (
      COALESCE(qual, '') ~ '(^|[^a-zA-Z0-9_.])(public\s*\.\s*)?(auth_user_org_ids|is_org_admin|is_org_empty)\s*\('
      OR COALESCE(with_check, '') ~ '(^|[^a-zA-Z0-9_.])(public\s*\.\s*)?(auth_user_org_ids|is_org_admin|is_org_empty)\s*\('
    )
  LOOP
    v_qual := pol.qual;
    v_check := pol.with_check;

    IF v_qual IS NOT NULL THEN
      v_qual := regexp_replace(v_qual, '(^|[^a-zA-Z0-9_.])(public\s*\.\s*)?auth_user_org_ids\s*\(', '\1private.auth_user_org_ids(', 'g');
      v_qual := regexp_replace(v_qual, '(^|[^a-zA-Z0-9_.])(public\s*\.\s*)?is_org_admin\s*\(', '\1private.is_org_admin(', 'g');
      v_qual := regexp_replace(v_qual, '(^|[^a-zA-Z0-9_.])(public\s*\.\s*)?is_org_empty\s*\(', '\1private.is_org_empty(', 'g');
    END IF;

    IF v_check IS NOT NULL THEN
      v_check := regexp_replace(v_check, '(^|[^a-zA-Z0-9_.])(public\s*\.\s*)?auth_user_org_ids\s*\(', '\1private.auth_user_org_ids(', 'g');
      v_check := regexp_replace(v_check, '(^|[^a-zA-Z0-9_.])(public\s*\.\s*)?is_org_admin\s*\(', '\1private.is_org_admin(', 'g');
      v_check := regexp_replace(v_check, '(^|[^a-zA-Z0-9_.])(public\s*\.\s*)?is_org_empty\s*\(', '\1private.is_org_empty(', 'g');
    END IF;

    v_sql := format('ALTER POLICY %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
    IF v_qual IS NOT NULL THEN
      v_sql := v_sql || format(' USING (%s)', v_qual);
    END IF;
    IF v_check IS NOT NULL THEN
      v_sql := v_sql || format(' WITH CHECK (%s)', v_check);
    END IF;

    EXECUTE v_sql;
  END LOOP;
END $$;

-- Align newly created commercial read policies with the hardened private helper too
ALTER POLICY subscription_addons_workspace_select ON public.subscription_addons
  USING (organization_id IN (SELECT private.auth_user_org_ids()));
ALTER POLICY usage_ledger_workspace_select ON public.usage_ledger
  USING (organization_id IN (SELECT private.auth_user_org_ids()));

-- 4. Update public.increment_workflow_stats(uuid, numeric) to reference private.auth_user_org_ids(),
--    set empty search_path, enforce strict input bounds, and restrict execution to service_role only.
CREATE OR REPLACE FUNCTION public.increment_workflow_stats(wf_id uuid, hours numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF wf_id IS NULL OR hours IS NULL OR hours < 0 OR hours > 24 THEN
    RAISE EXCEPTION 'INVALID_INPUT: workflow id must be valid and hours must be between 0 and 24';
  END IF;

  IF pg_catalog.coalesce(pg_catalog.current_setting('request.jwt.claim.role', true), '') != 'service_role' THEN
    IF (SELECT auth.uid()) IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.workflows w
      WHERE w.id = wf_id
        AND (
          w.user_id = (SELECT auth.uid())
          OR w.organization_id = (SELECT auth.uid())
          OR w.organization_id IN (SELECT private.auth_user_org_ids())
        )
    ) THEN
      RAISE EXCEPTION 'UNAUTHORIZED: You do not have permission to increment stats for this workflow.';
    END IF;
  END IF;

  UPDATE public.workflows
  SET executions_count = pg_catalog.coalesce(executions_count, 0) + 1,
      saved_hours = pg_catalog.coalesce(saved_hours, 0) + hours,
      updated_at = pg_catalog.clock_timestamp()
  WHERE id = wf_id;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_workflow_stats(uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_workflow_stats(uuid, numeric) TO postgres, service_role;

-- 5. Now safely remove legacy exposed public helper functions (fails closed if any dependency remained)
DROP FUNCTION IF EXISTS public.auth_user_org_ids();
DROP FUNCTION IF EXISTS public.is_org_admin(uuid);
DROP FUNCTION IF EXISTS public.is_org_empty(uuid);

-- 6. Harden public.consume_rate_limit_token(text, numeric, numeric, numeric): empty search_path + backend-only RPC
ALTER FUNCTION public.consume_rate_limit_token(text, numeric, numeric, numeric) SET search_path = '';
REVOKE ALL ON FUNCTION public.consume_rate_limit_token(text, numeric, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit_token(text, numeric, numeric, numeric) TO postgres, service_role;

-- 7. Harden trigger-only SECURITY DEFINER function public.cancel_inactive_fleet_agent(): revoke PUBLIC/anon/authenticated
ALTER FUNCTION public.cancel_inactive_fleet_agent() SET search_path = '';
REVOKE ALL ON FUNCTION public.cancel_inactive_fleet_agent() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_inactive_fleet_agent() TO postgres, service_role;

-- 8. Harden auth trigger function public.handle_new_user(): revoke authenticated (missed in 20261207180000) & empty search_path
ALTER FUNCTION public.handle_new_user() SET search_path = '';
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO postgres, service_role;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.handle_new_user() TO supabase_auth_admin';
  END IF;
END $$;

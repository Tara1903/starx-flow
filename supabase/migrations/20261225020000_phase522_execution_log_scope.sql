-- New unlinked events require explicit workspace provenance. Never guess an
-- organization for historical rows. Legacy workflow exports retain their join.
ALTER TABLE public.execution_logs
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id);

CREATE INDEX IF NOT EXISTS idx_execution_logs_scope_user_time
  ON public.execution_logs (organization_id, user_id, timestamp DESC);

-- Existing user ownership policies remain in effect. Restrictive policies
-- additionally require current membership for workspace logs. Personal logs
-- remain available only to users without any workspace membership.
CREATE POLICY execution_logs_workspace_guard ON public.execution_logs
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid()) AND (
      organization_id IN (SELECT private.auth_user_org_ids())
      OR (organization_id IS NULL AND NOT EXISTS (SELECT private.auth_user_org_ids()))
    )
  );

-- Dashboard writes must pass server-side entitlement and payload validation.
REVOKE INSERT ON public.execution_logs FROM PUBLIC, anon, authenticated;
GRANT INSERT ON public.execution_logs TO service_role;

CREATE POLICY execution_logs_workspace_insert_guard ON public.execution_logs
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid()) AND (
      organization_id IN (SELECT private.auth_user_org_ids())
      OR (organization_id IS NULL AND NOT EXISTS (SELECT private.auth_user_org_ids()))
    )
  );

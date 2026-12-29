-- New unlinked events require explicit workspace provenance. Never guess an
-- organization for historical rows. Legacy workflow exports retain their join.
ALTER TABLE public.execution_logs
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id);

CREATE INDEX IF NOT EXISTS idx_execution_logs_scope_user_time
  ON public.execution_logs (organization_id, user_id, timestamp DESC);

CREATE OR REPLACE FUNCTION private.is_personal_workflow(p_workflow_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_workflow_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.workflows w
      WHERE w.id = p_workflow_id
        AND w.user_id = (SELECT auth.uid())
        AND w.organization_id IS NULL
    );
$$;

REVOKE ALL ON FUNCTION private.is_personal_workflow(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_personal_workflow(uuid) TO postgres, authenticated, service_role;

-- Existing user ownership policies remain in effect. Restrictive policies
-- additionally require current membership for workspace logs. Personal logs
-- remain available only to users without any workspace membership and never
-- expose legacy logs linked to an organization workflow.
CREATE POLICY execution_logs_workspace_guard ON public.execution_logs
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid()) AND (
      organization_id IN (SELECT private.auth_user_org_ids())
      OR (
        organization_id IS NULL
        AND NOT EXISTS (SELECT private.auth_user_org_ids())
        AND private.is_personal_workflow(workflow_id)
      )
    )
  );

-- Dashboard writes must pass server-side entitlement and payload validation.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.execution_logs FROM PUBLIC, anon, authenticated;
GRANT INSERT ON public.execution_logs TO service_role;

CREATE POLICY execution_logs_workspace_insert_guard ON public.execution_logs
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid()) AND (
      organization_id IN (SELECT private.auth_user_org_ids())
      OR (organization_id IS NULL AND NOT EXISTS (SELECT private.auth_user_org_ids()))
    )
  );

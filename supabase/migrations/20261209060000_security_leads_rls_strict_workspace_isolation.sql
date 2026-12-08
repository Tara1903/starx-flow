-- StarX Flow Strict Workspace Isolation & Role Authorization for `public.leads`
-- Closes the legacy `user_id = auth.uid()` / `organization_id = auth.uid()` fallback bypass:
--   1. Organization-owned leads (`organization_id IS NOT NULL`):
--        - Never bypassed by historical creator `user_id = (SELECT auth.uid())`.
--        - SELECT / UPDATE require active membership via `private.auth_user_org_ids()`.
--        - INSERT requires active membership AND `user_id = (SELECT auth.uid())`.
--        - DELETE requires workspace admin/owner authorization (`private.is_org_admin(organization_id)`).
--   2. Legacy personal leads (`organization_id IS NULL`):
--        - Preserved strictly for `organization_id IS NULL AND user_id = (SELECT auth.uid())`
--          across SELECT, INSERT, UPDATE, and DELETE.
--        - Updating a personal lead may either keep `organization_id IS NULL` for the owner
--          or move it into an organization where the user holds active membership.

DROP POLICY IF EXISTS "Users can view own leads" ON public.leads;
DROP POLICY IF EXISTS "Users can view team leads" ON public.leads;
CREATE POLICY "Users can view team leads" ON public.leads
  FOR SELECT TO authenticated
  USING (
    (organization_id IS NULL AND user_id = (SELECT auth.uid()))
    OR (
      organization_id IS NOT NULL
      AND organization_id IN (SELECT private.auth_user_org_ids())
    )
  );

-- 2. INSERT: Every new lead must belong to an authorized workspace (matches enforce_crm_contact_capacity)
DROP POLICY IF EXISTS "Users can insert own leads" ON public.leads;
DROP POLICY IF EXISTS "Users can insert team leads" ON public.leads;
CREATE POLICY "Users can insert team leads" ON public.leads
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id IS NOT NULL
    AND organization_id IN (SELECT private.auth_user_org_ids())
    AND user_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Users can update own leads" ON public.leads;
DROP POLICY IF EXISTS "Users can update team leads" ON public.leads;
CREATE POLICY "Users can update team leads" ON public.leads
  FOR UPDATE TO authenticated
  USING (
    (organization_id IS NULL AND user_id = (SELECT auth.uid()))
    OR (
      organization_id IS NOT NULL
      AND organization_id IN (SELECT private.auth_user_org_ids())
    )
  )
  WITH CHECK (
    (organization_id IS NULL AND user_id = (SELECT auth.uid()))
    OR (
      organization_id IS NOT NULL
      AND organization_id IN (SELECT private.auth_user_org_ids())
    )
  );

DROP POLICY IF EXISTS "Users can delete own leads" ON public.leads;
DROP POLICY IF EXISTS "Users can delete team leads" ON public.leads;
CREATE POLICY "Users can delete team leads" ON public.leads
  FOR DELETE TO authenticated
  USING (
    (organization_id IS NULL AND user_id = (SELECT auth.uid()))
    OR (
      organization_id IS NOT NULL
      AND private.is_org_admin(organization_id)
    )
  );

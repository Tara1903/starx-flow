ALTER TABLE public.team_invitations
  ADD COLUMN IF NOT EXISTS accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Invite tokens are only accessed through authenticated team handlers.
DROP POLICY IF EXISTS team_invitations_member_read ON public.team_invitations;
DROP POLICY IF EXISTS team_invitations_admin_write ON public.team_invitations;
REVOKE ALL ON public.team_invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.team_invitations TO service_role;
CREATE POLICY team_invitations_service_access ON public.team_invitations
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE FUNCTION public.accept_team_invitation(p_token text, p_user_id uuid, p_verified_email text)
RETURNS TABLE (result_code text, workspace_id uuid, workspace_role text)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  invitation public.team_invitations%ROWTYPE;
  effective_role text;
BEGIN
  SELECT i.* INTO invitation
    FROM public.team_invitations AS i WHERE i.token = p_token FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'NOT_FOUND', NULL::uuid, NULL::text;
    RETURN;
  END IF;
  IF p_verified_email IS NULL OR lower(p_verified_email) <> lower(invitation.email) THEN
    RETURN QUERY SELECT 'EMAIL_MISMATCH', NULL::uuid, NULL::text;
    RETURN;
  END IF;
  IF invitation.status = 'accepted' AND invitation.accepted_by = p_user_id THEN
    SELECT m.role INTO effective_role FROM public.organization_members AS m
      WHERE m.organization_id = invitation.organization_id AND m.user_id = p_user_id;
    IF FOUND THEN
      RETURN QUERY SELECT 'ACCEPTED', invitation.organization_id, effective_role;
      RETURN;
    END IF;
  END IF;
  IF invitation.status <> 'pending' THEN
    RETURN QUERY SELECT 'ALREADY_USED', NULL::uuid, NULL::text;
    RETURN;
  END IF;
  IF invitation.expires_at <= clock_timestamp() THEN
    RETURN QUERY SELECT 'EXPIRED', NULL::uuid, NULL::text;
    RETURN;
  END IF;

  INSERT INTO public.organization_members (organization_id, user_id, role)
    VALUES (invitation.organization_id, p_user_id, invitation.role)
    ON CONFLICT (organization_id, user_id) DO NOTHING;
  SELECT m.role INTO STRICT effective_role FROM public.organization_members AS m
    WHERE m.organization_id = invitation.organization_id AND m.user_id = p_user_id;
  UPDATE public.team_invitations SET
    status = 'accepted', accepted_at = clock_timestamp(), accepted_by = p_user_id, updated_at = clock_timestamp()
    WHERE id = invitation.id;
  RETURN QUERY SELECT 'ACCEPTED', invitation.organization_id, effective_role;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_team_invitation(text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_team_invitation(text, uuid, text) TO service_role;

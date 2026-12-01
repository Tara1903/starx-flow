-- ==============================================================================
-- STARX-FLOW — DIGITAL WAIVERS & HEALTH INTAKE (ADDITIVE MIGRATION)
-- Implements versioned intake templates, appointment-linked tokenized requests,
-- AES-256-GCM encrypted submissions, retention deadlines, and immutable audit logs.
-- Special-category health data is isolated from analytics, marketing, AI, and
-- offline caches by design.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.intake_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'waiver' CHECK (category IN ('waiver', 'health_intake', 'consent')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  is_active BOOLEAN NOT NULL DEFAULT true,
  requires_signature BOOLEAN NOT NULL DEFAULT true,
  contains_health_data BOOLEAN NOT NULL DEFAULT false,
  retention_days INTEGER NOT NULL DEFAULT 365 CHECK (retention_days >= 1 AND retention_days <= 3650),
  fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  consent_text TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (organization_id, slug, version)
);

CREATE INDEX IF NOT EXISTS idx_intake_templates_org_active
  ON public.intake_templates(organization_id, is_active, slug);

ALTER TABLE public.intake_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS intake_templates_org_policy ON public.intake_templates;
CREATE POLICY intake_templates_org_policy ON public.intake_templates
  FOR ALL TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR organization_id IN (SELECT public.auth_user_org_ids())
  )
  WITH CHECK (
    (SELECT auth.role()) = 'service_role'
    OR (SELECT public.is_org_admin(organization_id))
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.intake_templates TO authenticated, service_role;
REVOKE ALL ON public.intake_templates FROM PUBLIC, anon;

CREATE TABLE IF NOT EXISTS public.intake_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  template_id UUID NOT NULL REFERENCES public.intake_templates(id) ON DELETE CASCADE,
  template_version INTEGER NOT NULL CHECK (template_version >= 1),
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT,
  customer_phone TEXT,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'submitted', 'expired', 'revoked')),
  expires_at TIMESTAMPTZ NOT NULL,
  submitted_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_intake_requests_org_status
  ON public.intake_requests(organization_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_intake_requests_appointment
  ON public.intake_requests(appointment_id) WHERE appointment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_intake_requests_lead
  ON public.intake_requests(lead_id) WHERE lead_id IS NOT NULL;

ALTER TABLE public.intake_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS intake_requests_org_policy ON public.intake_requests;
CREATE POLICY intake_requests_org_policy ON public.intake_requests
  FOR ALL TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR organization_id IN (SELECT public.auth_user_org_ids())
  )
  WITH CHECK (
    (SELECT auth.role()) = 'service_role'
    OR organization_id IN (SELECT public.auth_user_org_ids())
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.intake_requests TO authenticated, service_role;
REVOKE ALL ON public.intake_requests FROM PUBLIC, anon;

CREATE TABLE IF NOT EXISTS public.intake_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL UNIQUE REFERENCES public.intake_requests(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  template_id UUID NOT NULL REFERENCES public.intake_templates(id) ON DELETE RESTRICT,
  template_version INTEGER NOT NULL CHECK (template_version >= 1),
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  encrypted_responses TEXT NOT NULL,
  contains_health_data BOOLEAN NOT NULL DEFAULT false,
  consent_acknowledged BOOLEAN NOT NULL CHECK (consent_acknowledged = true),
  consent_text_snapshot TEXT NOT NULL,
  signature_type TEXT NOT NULL DEFAULT 'typed_attestation' CHECK (signature_type IN ('typed_attestation', 'drawn_svg')),
  signature_value TEXT NOT NULL,
  signed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  retain_until TIMESTAMPTZ NOT NULL,
  erased_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_intake_submissions_org_created
  ON public.intake_submissions(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_intake_submissions_lead
  ON public.intake_submissions(lead_id) WHERE lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_intake_submissions_retain
  ON public.intake_submissions(retain_until) WHERE erased_at IS NULL;

ALTER TABLE public.intake_submissions ENABLE ROW LEVEL SECURITY;

-- Special-category health intake responses are strictly restricted to org admins/owners and service_role
DROP POLICY IF EXISTS intake_submissions_admin_policy ON public.intake_submissions;
CREATE POLICY intake_submissions_admin_policy ON public.intake_submissions
  FOR ALL TO authenticated, service_role
  USING (
    (SELECT auth.role()) = 'service_role'
    OR (SELECT public.is_org_admin(organization_id))
  )
  WITH CHECK (
    (SELECT auth.role()) = 'service_role'
    OR (SELECT public.is_org_admin(organization_id))
  );

GRANT SELECT, DELETE ON public.intake_submissions TO authenticated;
GRANT ALL ON public.intake_submissions TO service_role;
REVOKE ALL ON public.intake_submissions FROM PUBLIC, anon;

CREATE TABLE IF NOT EXISTS public.intake_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  request_id UUID REFERENCES public.intake_requests(id) ON DELETE SET NULL,
  submission_id UUID REFERENCES public.intake_submissions(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('staff', 'customer', 'system')),
  actor_id TEXT,
  action TEXT NOT NULL CHECK (action IN (
    'template_created',
    'request_issued',
    'submission_received',
    'submission_viewed',
    'submission_erased',
    'retention_purged'
  )),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_intake_audit_org_created
  ON public.intake_audit_logs(organization_id, created_at DESC);

ALTER TABLE public.intake_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS intake_audit_admin_policy ON public.intake_audit_logs;
CREATE POLICY intake_audit_admin_policy ON public.intake_audit_logs
  FOR SELECT TO authenticated
  USING ((SELECT public.is_org_admin(organization_id)));

DROP POLICY IF EXISTS intake_audit_service_policy ON public.intake_audit_logs;
CREATE POLICY intake_audit_service_policy ON public.intake_audit_logs
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

GRANT SELECT ON public.intake_audit_logs TO authenticated;
GRANT ALL ON public.intake_audit_logs TO service_role;
REVOKE ALL ON public.intake_audit_logs FROM PUBLIC, anon;

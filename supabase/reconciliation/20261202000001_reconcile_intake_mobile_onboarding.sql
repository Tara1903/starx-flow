-- Private draft. Apply only through the reviewed reconciliation procedure.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';
set local search_path = public, extensions, pg_catalog, pg_temp;

do $preflight$
begin
  if to_regclass('auth.users') is null then raise exception 'Missing prerequisite auth.users'; end if;
  if to_regclass('public.organizations') is null then raise exception 'Missing prerequisite public.organizations'; end if;
  if to_regclass('public.appointments') is null then raise exception 'Missing prerequisite public.appointments'; end if;
  if to_regclass('public.leads') is null then raise exception 'Missing prerequisite public.leads'; end if;
  if to_regprocedure('public.auth_user_org_ids()') is null then raise exception 'Missing prerequisite auth_user_org_ids()'; end if;
  if to_regprocedure('public.is_org_admin(uuid)') is null then raise exception 'Missing prerequisite is_org_admin(uuid)'; end if;
  if to_regclass('public.mobile_push_devices') is not null then raise exception 'Unexpected existing relation mobile_push_devices'; end if;
  if to_regclass('public.onboarding_progress') is not null then raise exception 'Unexpected existing relation onboarding_progress'; end if;
  if to_regclass('public.intake_templates') is not null then raise exception 'Unexpected existing relation intake_templates'; end if;
  if to_regclass('public.intake_requests') is not null then raise exception 'Unexpected existing relation intake_requests'; end if;
  if to_regclass('public.intake_submissions') is not null then raise exception 'Unexpected existing relation intake_submissions'; end if;
  if to_regclass('public.intake_audit_logs') is not null then raise exception 'Unexpected existing relation intake_audit_logs'; end if;
end;
$preflight$;

create table public.mobile_push_devices (
  platform text not null check (platform in ('android', 'ios')),
  token text not null check (octet_length(token) between 1 and 2048),
  user_id uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now(),
  primary key (platform, token)
);

create index mobile_push_devices_user_id_idx on public.mobile_push_devices (user_id);

alter table public.mobile_push_devices enable row level security;
revoke all on public.mobile_push_devices from public, anon, authenticated;
grant select, insert, update, delete on public.mobile_push_devices to service_role;

-- ==============================================================================
-- STARX-FLOW — MOBILE PUSH NOTIFICATIONS & PREFERENCES (ADDITIVE MIGRATION)
-- Extends mobile_push_devices with workspace scoping, privacy-safe preview
-- defaults, category toggles, and explicit token revocation on sign-out.
-- ==============================================================================

ALTER TABLE public.mobile_push_devices
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS preview_mode TEXT NOT NULL DEFAULT 'privacy_safe'
    CHECK (preview_mode IN ('privacy_safe', 'standard')),
  ADD COLUMN IF NOT EXISTS notify_inbox BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_handoffs BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_bookings BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

CREATE INDEX IF NOT EXISTS idx_mobile_push_devices_org_user
  ON public.mobile_push_devices(organization_id, user_id)
  WHERE revoked_at IS NULL AND enabled = true;

CREATE TABLE IF NOT EXISTS public.onboarding_progress (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  completed_steps text[] NOT NULL DEFAULT '{}',
  skipped_steps text[] NOT NULL DEFAULT '{}',
  current_step text NOT NULL DEFAULT 'account',
  last_active_step text NOT NULL DEFAULT 'account',
  last_active_at timestamptz NOT NULL DEFAULT now(),
  is_complete boolean NOT NULL DEFAULT false,
  readiness_score integer NOT NULL DEFAULT 0,
  ai_business_name text,
  ai_tone text,
  ai_faqs jsonb,
  ai_response_style text,
  ai_business_hours jsonb,
  ai_handoff_rules text,
  test_whatsapp_sent boolean NOT NULL DEFAULT false,
  test_instagram_sent boolean NOT NULL DEFAULT false,
  test_sms_sent boolean NOT NULL DEFAULT false
);

ALTER TABLE public.onboarding_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.onboarding_progress FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.onboarding_progress TO authenticated;
GRANT ALL ON public.onboarding_progress TO service_role;

CREATE POLICY onboarding_progress_read_own ON public.onboarding_progress
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY onboarding_progress_create_own ON public.onboarding_progress
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY onboarding_progress_edit_own ON public.onboarding_progress
  FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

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

CREATE POLICY intake_templates_member_read ON public.intake_templates
  FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.auth_user_org_ids()));
CREATE POLICY intake_templates_admin_manage ON public.intake_templates
  FOR ALL TO authenticated
  USING ((SELECT public.is_org_admin(organization_id)))
  WITH CHECK ((SELECT public.is_org_admin(organization_id)));
REVOKE ALL ON public.intake_templates FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intake_templates TO authenticated, service_role;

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

REVOKE ALL ON public.intake_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intake_requests TO authenticated, service_role;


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

REVOKE ALL ON public.intake_submissions FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.intake_submissions TO authenticated;
GRANT ALL ON public.intake_submissions TO service_role;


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

ALTER TABLE public.intake_templates ADD UNIQUE (organization_id, id);
ALTER TABLE public.intake_requests ADD UNIQUE (organization_id, id);
ALTER TABLE public.intake_requests ADD FOREIGN KEY (organization_id, template_id)
  REFERENCES public.intake_templates(organization_id, id) ON DELETE CASCADE;
ALTER TABLE public.intake_submissions ADD FOREIGN KEY (organization_id, request_id)
  REFERENCES public.intake_requests(organization_id, id) ON DELETE CASCADE;
ALTER TABLE public.intake_submissions ADD FOREIGN KEY (organization_id, template_id)
  REFERENCES public.intake_templates(organization_id, id) ON DELETE RESTRICT;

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

REVOKE ALL ON public.intake_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.intake_audit_logs TO authenticated;
GRANT ALL ON public.intake_audit_logs TO service_role;


CREATE POLICY intake_requests_scoped_links ON public.intake_requests
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (true)
  WITH CHECK (
    (appointment_id IS NULL OR EXISTS (
      SELECT 1 FROM public.appointments a WHERE a.id = appointment_id AND a.organization_id = intake_requests.organization_id
    ))
    AND (lead_id IS NULL OR EXISTS (
      SELECT 1 FROM public.leads l WHERE l.id = lead_id AND l.organization_id = intake_requests.organization_id
    ))
  );


commit;

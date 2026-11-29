-- ==============================================================================
-- STARX-FLOW — PRIORITY 1 & 2 PLATFORM UPGRADE MIGRATION
--   1. team_invitations table with strict org admin RLS
--   2. booking_payment_links table for inline chat & booking deposits
--   3. appointments columns for deposits, assignee & review tracking
--   4. usage_records organization_id & indexed period queries
--   5. receptionist_jobs job_type extension for review_request & winback_followup
-- ==============================================================================

-- 1. TEAM INVITATIONS
CREATE TABLE IF NOT EXISTS public.team_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
    token TEXT NOT NULL UNIQUE,
    invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (clock_timestamp() + INTERVAL '7 days'),
    accepted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_team_invitations_org_status
    ON public.team_invitations (organization_id, status);
CREATE INDEX IF NOT EXISTS idx_team_invitations_email
    ON public.team_invitations (lower(email), status);

ALTER TABLE public.team_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS team_invitations_member_read ON public.team_invitations;
CREATE POLICY team_invitations_member_read ON public.team_invitations
FOR SELECT TO authenticated, service_role
USING (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
);

DROP POLICY IF EXISTS team_invitations_admin_write ON public.team_invitations;
CREATE POLICY team_invitations_admin_write ON public.team_invitations
FOR ALL TO authenticated, service_role
USING (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR (SELECT public.is_org_admin(organization_id))
)
WITH CHECK (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR (SELECT public.is_org_admin(organization_id))
);

-- 2. BOOKING PAYMENT & DEPOSIT LINKS
CREATE TABLE IF NOT EXISTS public.booking_payment_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
    lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
    order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
    token TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    customer_email TEXT,
    customer_phone TEXT,
    service_name TEXT NOT NULL,
    amount_eur NUMERIC(10, 2) NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'EUR',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled', 'expired')),
    checkout_url TEXT,
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_booking_payment_links_org_status
    ON public.booking_payment_links (organization_id, status);

ALTER TABLE public.booking_payment_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS booking_payment_links_org_policy ON public.booking_payment_links;
CREATE POLICY booking_payment_links_org_policy ON public.booking_payment_links
FOR ALL TO authenticated, service_role
USING (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
)
WITH CHECK (
    (SELECT auth.role()) = 'service_role'
    OR organization_id = (SELECT auth.uid())
    OR organization_id IN (SELECT public.auth_user_org_ids())
);

-- 3. EXTEND APPOINTMENTS FOR DEPOSITS, STAFF ROUTING & POST-VISIT REVIEWS
ALTER TABLE public.appointments
    ADD COLUMN IF NOT EXISTS deposit_amount_eur NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'unpaid'
        CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'refunded')),
    ADD COLUMN IF NOT EXISTS assigned_member_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS booking_token TEXT,
    ADD COLUMN IF NOT EXISTS review_requested_at TIMESTAMPTZ;

-- 4. EXTEND USAGE RECORDS FOR SERVERLESS-WIDE MONTHLY QUOTA QUERIES
ALTER TABLE public.usage_records
    ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_usage_records_org_metric_time
    ON public.usage_records (organization_id, metric_type, recorded_at);
CREATE INDEX IF NOT EXISTS idx_usage_records_user_metric_time
    ON public.usage_records (user_id, metric_type, recorded_at);

-- 5. EXTEND DURABLE RECEPTIONIST JOBS FOR REPUTATION & WIN-BACK LOOPS
ALTER TABLE public.receptionist_jobs
    DROP CONSTRAINT IF EXISTS receptionist_jobs_job_type_check;

ALTER TABLE public.receptionist_jobs
    ADD CONSTRAINT receptionist_jobs_job_type_check
    CHECK (job_type IN (
        'appointment_reminder',
        'lead_followup',
        'delivery_retry',
        'delayed_notification',
        'review_request',
        'winback_followup'
    ));

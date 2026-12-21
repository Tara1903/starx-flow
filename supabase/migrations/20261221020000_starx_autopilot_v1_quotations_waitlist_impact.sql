-- StarX Flow Phase 3 — Internal Business Capabilities: Quotations, Waitlist & Impact Attribution
-- Category A: Strictly additive, RLS enabled, service_role only.

-- 1. Deterministic Quotations & Proposals (no LLM arithmetic authority)
CREATE TABLE IF NOT EXISTS public.autopilot_quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  quote_number TEXT NOT NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 160),
  customer_name TEXT NOT NULL,
  customer_contact TEXT,
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (char_length(currency) = 3),
  line_items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal_cents BIGINT NOT NULL DEFAULT 0 CHECK (subtotal_cents >= 0),
  discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (discount_pct BETWEEN 0 AND 100),
  discount_cents BIGINT NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  tax_pct NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (tax_pct BETWEEN 0 AND 50),
  tax_cents BIGINT NOT NULL DEFAULT 0 CHECK (tax_cents >= 0),
  total_cents BIGINT NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  notes TEXT,
  missing_requirements_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  valid_until TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'awaiting_approval', 'approved', 'sent', 'accepted', 'declined', 'expired')),
  version INT NOT NULL DEFAULT 1,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, quote_number)
);

CREATE INDEX IF NOT EXISTS idx_autopilot_quotes_org
  ON public.autopilot_quotations (organization_id, status, created_at DESC);

-- 2. Appointment Waiting List (Cancellation Recovery with Double-Booking Prevention)
CREATE TABLE IF NOT EXISTS public.autopilot_waitlist_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  customer_email TEXT,
  service_name TEXT NOT NULL,
  preferred_date DATE,
  preferred_time_window TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  consent_granted BOOLEAN NOT NULL DEFAULT false,
  priority INT NOT NULL DEFAULT 100,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'offered', 'booked', 'declined', 'expired', 'cancelled')),
  offered_slot_start TIMESTAMPTZ,
  offered_slot_end TIMESTAMPTZ,
  offer_expires_at TIMESTAMPTZ,
  booked_appointment_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_autopilot_waitlist_match
  ON public.autopilot_waitlist_entries (organization_id, status, service_name, priority ASC, created_at ASC)
  WHERE status = 'waiting';

-- 3. Non-Double-Counted Impact Center Attribution
CREATE TABLE IF NOT EXISTS public.autopilot_impact_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  execution_id UUID REFERENCES public.autopilot_executions(id) ON DELETE SET NULL,
  capability_id TEXT NOT NULL,
  outcome_type TEXT NOT NULL CHECK (outcome_type IN (
    'inquiry_handled', 'lead_qualified', 'appointment_booked', 'appointment_recovered',
    'task_completed', 'workflow_verified', 'quote_prepared', 'knowledge_updated',
    'complaint_escalated', 'recovery_completed'
  )),
  attribution_class TEXT NOT NULL CHECK (attribution_class IN (
    'ai_completed', 'ai_assisted', 'human_completed', 'potential_opportunity', 'verified_financial_outcome'
  )),
  dedupe_key TEXT NOT NULL,
  estimated_minutes_saved NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (estimated_minutes_saved >= 0),
  methodology_note TEXT,
  potential_value_cents BIGINT NOT NULL DEFAULT 0 CHECK (potential_value_cents >= 0),
  verified_value_cents BIGINT NOT NULL DEFAULT 0 CHECK (verified_value_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  evidence_ref TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organization_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_autopilot_impact_org_time
  ON public.autopilot_impact_events (organization_id, occurred_at DESC);

-- Category A Security: explicit RLS ON + zero PUBLIC/anon/authenticated privileges on all 3 tables
ALTER TABLE public.autopilot_quotations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_quotations FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_quotations TO service_role;

ALTER TABLE public.autopilot_waitlist_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_waitlist_entries FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_waitlist_entries TO service_role;

ALTER TABLE public.autopilot_impact_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_impact_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_impact_events TO service_role;

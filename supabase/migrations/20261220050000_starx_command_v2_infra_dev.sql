-- StarX Command 2.0 — Phase 6: Infrastructure & Developer Platform (Divisions 08 & 09)
-- Category A: service_role only, strict RLS enabled on every table.

CREATE TABLE IF NOT EXISTS public.platform_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  subsystem TEXT NOT NULL DEFAULT 'platform',
  severity TEXT NOT NULL DEFAULT 'sev3' CHECK (severity IN ('sev1', 'sev2', 'sev3', 'sev4')),
  status TEXT NOT NULL DEFAULT 'investigating' CHECK (status IN ('investigating', 'identified', 'monitoring', 'resolved')),
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.platform_incident_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.platform_incidents(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL DEFAULT 'note' CHECK (event_type IN ('created', 'status_change', 'note', 'resolved')),
  message TEXT NOT NULL,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Hashed-only developer API keys (plaintext returned strictly once on creation)
CREATE TABLE IF NOT EXISTS public.developer_api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  scopes TEXT[] NOT NULL DEFAULT ARRAY['read:health'],
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  last_used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_platform_incidents_status ON public.platform_incidents (status, severity, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_incident_events_inc ON public.platform_incident_events (incident_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_dev_api_keys_status ON public.developer_api_keys (status, created_at DESC);

ALTER TABLE public.platform_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_incident_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.developer_api_keys ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.platform_incidents FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.platform_incident_events FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.developer_api_keys FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.platform_incidents TO service_role;
GRANT ALL ON TABLE public.platform_incident_events TO service_role;
GRANT ALL ON TABLE public.developer_api_keys TO service_role;

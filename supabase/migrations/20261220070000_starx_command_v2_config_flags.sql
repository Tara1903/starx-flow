-- StarX Command 2.0 — Phase 8: Platform Configuration, Feature Flags & Automation (Div 10)
-- 9-stage lifecycle: draft -> validated -> pending_approval -> approved -> scheduled -> active -> degraded -> rolled_back -> archived
-- Category A: service_role only, strict RLS enabled.

CREATE TABLE IF NOT EXISTS public.platform_config_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  config_key TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'global' CHECK (scope IN ('global', 'environment', 'region', 'plan', 'workspace')),
  scope_ref TEXT NOT NULL DEFAULT 'default',
  value_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  description TEXT,
  lifecycle_stage TEXT NOT NULL DEFAULT 'draft' CHECK (
    lifecycle_stage IN ('draft', 'validated', 'pending_approval', 'approved', 'scheduled', 'active', 'degraded', 'rolled_back', 'archived')
  ),
  version INT NOT NULL DEFAULT 1,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (config_key, scope, scope_ref)
);

CREATE TABLE IF NOT EXISTS public.platform_config_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id UUID NOT NULL REFERENCES public.platform_config_entries(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  value_json JSONB NOT NULL,
  lifecycle_stage TEXT NOT NULL,
  change_note TEXT,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (entry_id, version_number)
);

CREATE TABLE IF NOT EXISTS public.feature_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flag_key TEXT NOT NULL UNIQUE,
  description TEXT,
  enabled BOOLEAN NOT NULL DEFAULT false,
  rollout_percent INT NOT NULL DEFAULT 0 CHECK (rollout_percent >= 0 AND rollout_percent <= 100),
  target_scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INT NOT NULL DEFAULT 1,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed non-sensitive baseline feature flags safely
INSERT INTO public.feature_flags (flag_key, description, enabled, rollout_percent)
VALUES
  ('command.admin_redirect', 'Redirect legacy /admin console routes to /command once approved.', false, 0),
  ('executive.autonomy_paused', 'Global emergency pause switch for Division 12 Executive AI actions.', false, 100),
  ('ai.streaming.sse_enabled', 'Enable genuine provider-backed SSE streaming in ModelGateway.', true, 100)
ON CONFLICT (flag_key) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_platform_config_key ON public.platform_config_entries (config_key, scope);
CREATE INDEX IF NOT EXISTS idx_platform_config_versions_entry ON public.platform_config_versions (entry_id, version_number DESC);

ALTER TABLE public.platform_config_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_config_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.platform_config_entries FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.platform_config_versions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.feature_flags FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.platform_config_entries TO service_role;
GRANT ALL ON TABLE public.platform_config_versions TO service_role;
GRANT ALL ON TABLE public.feature_flags TO service_role;

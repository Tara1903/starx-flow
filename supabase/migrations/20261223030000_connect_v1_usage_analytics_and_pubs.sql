-- StarX Connect V1 (Phase 5) — Migration 3 of 3
-- Atomic DB-backed rate limits, non-double-charging Connect usage attribution,
-- privacy-preserving acquisition funnel events, 12-stage marketplace publication
-- tracker, and default-disabled kill-switch flags in public.feature_flags.

CREATE TABLE IF NOT EXISTS public.connect_rate_limit_buckets (
  bucket_key TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  count INT NOT NULL DEFAULT 1 CHECK (count >= 1),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (bucket_key, window_start)
);

CREATE INDEX IF NOT EXISTS idx_connect_rl_expires
  ON public.connect_rate_limit_buckets (expires_at);

CREATE TABLE IF NOT EXISTS public.connect_usage_attribution (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id UUID UNIQUE,
  client_id TEXT,
  api_key_id UUID REFERENCES public.developer_api_keys(id) ON DELETE SET NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  capability_id TEXT NOT NULL,
  transport TEXT NOT NULL CHECK (transport IN ('mcp', 'rest', 'sdk', 'oauth', 'widget')),
  status TEXT NOT NULL,
  delegated_to_gateway BOOLEAN NOT NULL DEFAULT false,
  credits_attributed INT NOT NULL DEFAULT 0 CHECK (credits_attributed >= 0),
  latency_ms INT CHECK (latency_ms IS NULL OR latency_ms >= 0),
  request_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_connect_usage_org_created
  ON public.connect_usage_attribution (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_connect_usage_client_created
  ON public.connect_usage_attribution (client_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.connect_acquisition_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL CHECK (event_type IN (
    'discovery_viewed', 'connection_initiated', 'authorization_succeeded',
    'authorization_denied', 'workspace_created', 'onboarding_started',
    'onboarding_completed', 'first_operation_succeeded', 'trial_activated',
    'subscription_converted', 'client_revoked', 'integration_failed'
  )),
  host_platform TEXT NOT NULL DEFAULT 'generic',
  client_id TEXT,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  request_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_connect_acq_type_created
  ON public.connect_acquisition_events (event_type, created_at DESC);

CREATE TABLE IF NOT EXISTS public.connect_publication_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_key TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'requirements_verified' CHECK (stage IN (
    'requirements_verified', 'implementation_complete', 'package_built',
    'package_validated', 'private_testing_complete', 'publisher_verified',
    'ready_for_submission', 'submitted', 'under_review', 'approved',
    'published', 'maintenance_active'
  )),
  package_version TEXT NOT NULL DEFAULT '1.0.0',
  manifest_sha256 TEXT,
  submission_ref TEXT,
  blocker_note TEXT,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Seed default-disabled Connect kill-switch flags cleanly inside existing public.feature_flags
INSERT INTO public.feature_flags (flag_key, description, enabled, rollout_percent)
VALUES
  ('connect.global_enabled', 'Master emergency kill-switch for StarX Connect V1 inbound APIs and MCP.', false, 0),
  ('connect.mcp_enabled', 'Enable stateless remote MCP endpoint at /api/mcp (disabled until M27 activation).', false, 0),
  ('connect.dev_api_enabled', 'Enable versioned Developer REST API at /api/developer/v1/.', false, 0)
ON CONFLICT (flag_key) DO NOTHING;

-- Atomic fixed-window rate limiter safe across Vercel serverless invocations
CREATE OR REPLACE FUNCTION public.admit_connect_rate_limit(
  p_bucket_key TEXT,
  p_limit INT,
  p_window_seconds INT DEFAULT 60
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_win_secs INT := greatest(1, least(3600, coalesce(p_window_seconds, 60)));
  v_epoch BIGINT := floor(extract(epoch FROM v_now) / v_win_secs)::BIGINT * v_win_secs;
  v_win_start TIMESTAMPTZ := to_timestamp(v_epoch);
  v_expires TIMESTAMPTZ := v_win_start + make_interval(secs => v_win_secs);
  v_count INT;
BEGIN
  IF p_bucket_key IS NULL OR length(p_bucket_key) = 0 OR length(p_bucket_key) > 256 THEN
    RETURN jsonb_build_object('allowed', false, 'remaining', 0, 'limit', p_limit, 'resetAt', extract(epoch FROM v_expires)::BIGINT);
  END IF;

  INSERT INTO public.connect_rate_limit_buckets (bucket_key, window_start, count, expires_at)
  VALUES (p_bucket_key, v_win_start, 1, v_expires)
  ON CONFLICT (bucket_key, window_start)
  DO UPDATE SET count = public.connect_rate_limit_buckets.count + 1
  RETURNING count INTO v_count;

  RETURN jsonb_build_object(
    'allowed', v_count <= p_limit,
    'count', v_count,
    'limit', p_limit,
    'remaining', greatest(0, p_limit - v_count),
    'resetAt', extract(epoch FROM v_expires)::BIGINT
  );
END;
$$;

ALTER TABLE public.connect_rate_limit_buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connect_usage_attribution ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connect_acquisition_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connect_publication_records ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.connect_rate_limit_buckets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.connect_usage_attribution FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.connect_acquisition_events FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.connect_publication_records FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.connect_rate_limit_buckets TO service_role;
GRANT ALL ON TABLE public.connect_usage_attribution TO service_role;
GRANT ALL ON TABLE public.connect_acquisition_events TO service_role;
GRANT ALL ON TABLE public.connect_publication_records TO service_role;

REVOKE ALL ON FUNCTION public.admit_connect_rate_limit(TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admit_connect_rate_limit(TEXT, INT, INT) TO service_role;

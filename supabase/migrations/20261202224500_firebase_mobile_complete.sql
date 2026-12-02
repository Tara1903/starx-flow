-- ==============================================================================
-- STARX-FLOW — COMPLETE FIREBASE MOBILE INTEGRATION (ADDITIVE MIGRATION)
-- Extends mobile_push_devices with granular operational alert categories,
-- adds workspace-scoped privacy-safe notification feed and delivery audit log.
-- ==============================================================================

ALTER TABLE public.mobile_push_devices
  ADD COLUMN IF NOT EXISTS notify_leads BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_tasks BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_orders BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_workflows BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_agents BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_security BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS device_label TEXT,
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.mobile_notification_feed (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  target_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'operations',
  channel TEXT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  deep_link_route TEXT NOT NULL,
  entity_id TEXT,
  dedupe_key TEXT NOT NULL UNIQUE,
  redacted BOOLEAN NOT NULL DEFAULT true,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_mobile_notification_feed_org_created
  ON public.mobile_notification_feed(organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mobile_notification_feed_org_unread
  ON public.mobile_notification_feed(organization_id, target_user_id)
  WHERE read_at IS NULL;

ALTER TABLE public.mobile_notification_feed ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mobile_notification_feed FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mobile_notification_feed TO service_role;

CREATE TABLE IF NOT EXISTS public.mobile_push_delivery_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  job_id TEXT,
  event_type TEXT NOT NULL,
  dedupe_key TEXT,
  attempted_count INT NOT NULL DEFAULT 0,
  delivered_count INT NOT NULL DEFAULT 0,
  revoked_count INT NOT NULL DEFAULT 0,
  failed_count INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_mobile_push_delivery_logs_org_created
  ON public.mobile_push_delivery_logs(organization_id, created_at DESC);

ALTER TABLE public.mobile_push_delivery_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mobile_push_delivery_logs FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mobile_push_delivery_logs TO service_role;

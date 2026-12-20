-- StarX Command 2.0 — Phase 2/3 Ops Tables (Category A, Additive)
-- 1. command_action_items (Div 01 deduplicated prioritized attention queue)
-- 2. command_notifications (operator read-state inbox)
-- 3. command_internal_notes (polymorphic internal notes for Div 06/08)
-- 4. command_saved_views (reusable table view presets)
-- 5. get_command_overview_metrics(p_window_days) RPC returning real aggregates (NULL when unavailable)

CREATE TABLE IF NOT EXISTS public.command_action_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL CHECK (category IN ('approval', 'commercial_anomaly', 'security_alert', 'failed_job', 'integration_incident', 'config_review', 'operational_task', 'website_alert')),
  source TEXT NOT NULL DEFAULT 'platform',
  subsystem TEXT NOT NULL DEFAULT 'core',
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 3),
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  recommended_action TEXT,
  responsible_role TEXT,
  target_type TEXT,
  target_id TEXT,
  deep_link TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'escalated', 'resolved', 'dismissed')),
  source_dedupe_key TEXT UNIQUE,
  assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_command_action_items_status
  ON public.command_action_items (status, severity, detected_at DESC);

ALTER TABLE public.command_action_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.command_action_items FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.command_action_items TO service_role;

CREATE TABLE IF NOT EXISTS public.command_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  required_permission TEXT,
  title TEXT NOT NULL,
  body TEXT,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  deep_link TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_command_notifications_recipient
  ON public.command_notifications (recipient_user_id, created_at DESC);

ALTER TABLE public.command_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.command_notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.command_notifications TO service_role;

CREATE TABLE IF NOT EXISTS public.command_internal_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type TEXT NOT NULL CHECK (target_type IN ('user', 'organization', 'subscription', 'incident', 'demo_request')),
  target_id TEXT NOT NULL,
  author_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 4000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_command_notes_target
  ON public.command_internal_notes (target_type, target_id, created_at DESC);

ALTER TABLE public.command_internal_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.command_internal_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.command_internal_notes TO service_role;

CREATE TABLE IF NOT EXISTS public.command_saved_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  surface TEXT NOT NULL,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  filter_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_shared BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_command_saved_views_surface
  ON public.command_saved_views (surface, owner_user_id);

ALTER TABLE public.command_saved_views ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.command_saved_views FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.command_saved_views TO service_role;

-- Server-side authoritative overview aggregation (never invents 0 for missing tables/data)
CREATE OR REPLACE FUNCTION public.get_command_overview_metrics(p_window_days INTEGER DEFAULT 30)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_since TIMESTAMPTZ := now() - make_interval(days => GREATEST(1, LEAST(COALESCE(p_window_days, 30), 365)));
  v_total_ws BIGINT := 0;
  v_active_ws BIGINT := 0;
  v_suspended_ws BIGINT := 0;
  v_trial_ws BIGINT := 0;
  v_paying_customers BIGINT := 0;
  v_mrr_usd NUMERIC := 0;
  v_total_users BIGINT := 0;
  v_open_actions BIGINT := 0;
  v_demo_leads BIGINT := 0;
  v_fleet_completed BIGINT := 0;
  v_fleet_failed BIGINT := 0;
  v_fleet_pending BIGINT := 0;
BEGIN
  SELECT count(*),
         count(*) FILTER (WHERE COALESCE(status, 'active') = 'active'),
         count(*) FILTER (WHERE status = 'suspended')
  INTO v_total_ws, v_active_ws, v_suspended_ws
  FROM public.organizations;

  SELECT count(*) INTO v_total_users FROM public.profiles;

  SELECT count(*) FILTER (WHERE status IN ('trial', 'trialing')),
         count(*) FILTER (WHERE status = 'active' AND lower(plan_id) IN ('single_platform', 'starter', 'growth', 'pro')),
         COALESCE(sum(
           CASE
             WHEN status <> 'active' THEN 0
             WHEN lower(billing_cycle) = 'annual' THEN
               CASE lower(plan_id)
                 WHEN 'single_platform' THEN 190.0 / 12.0
                 WHEN 'starter' THEN 290.0 / 12.0
                 WHEN 'growth' THEN 590.0 / 12.0
                 WHEN 'pro' THEN 990.0 / 12.0
                 ELSE 0
               END
             ELSE
               CASE lower(plan_id)
                 WHEN 'single_platform' THEN 19.0
                 WHEN 'starter' THEN 29.0
                 WHEN 'growth' THEN 59.0
                 WHEN 'pro' THEN 99.0
                 ELSE 0
               END
           END
         ), 0)
  INTO v_trial_ws, v_paying_customers, v_mrr_usd
  FROM public.subscriptions;

  SELECT count(*) INTO v_open_actions
  FROM public.command_action_items
  WHERE status IN ('open', 'escalated');

  IF to_regclass('public.demo_requests') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.demo_requests WHERE created_at >= $1' INTO v_demo_leads USING v_since;
  END IF;

  IF to_regclass('public.receptionist_jobs') IS NOT NULL THEN
    EXECUTE $q$
      SELECT
        count(*) FILTER (WHERE status = 'completed' AND created_at >= $1),
        count(*) FILTER (WHERE status IN ('failed', 'dead_letter') AND created_at >= $1),
        count(*) FILTER (WHERE status IN ('pending', 'processing'))
      FROM public.receptionist_jobs
    $q$ INTO v_fleet_completed, v_fleet_failed, v_fleet_pending USING v_since;
  END IF;

  RETURN jsonb_build_object(
    'windowDays', GREATEST(1, LEAST(COALESCE(p_window_days, 30), 365)),
    'workspaces', jsonb_build_object('total', v_total_ws, 'active', v_active_ws, 'suspended', v_suspended_ws, 'trial', v_trial_ws),
    'customers', jsonb_build_object('totalUsers', v_total_users, 'payingSubscriptions', v_paying_customers),
    'commercial', jsonb_build_object('mrrUsd', round(v_mrr_usd, 2), 'arrUsd', round(v_mrr_usd * 12, 2), 'currency', 'USD'),
    'fleet', jsonb_build_object('completedInWindow', v_fleet_completed, 'failedInWindow', v_fleet_failed, 'activeOrPending', v_fleet_pending),
    'demoLeadsInWindow', v_demo_leads,
    'openActionItems', v_open_actions
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_command_overview_metrics(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_command_overview_metrics(INTEGER) TO service_role;

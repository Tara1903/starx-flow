-- ==============================================================================
-- STARX-FLOW — MIGRATION 20261207150000: EXPLICIT UNLIMITED DAILY ACTION STATE
-- Additive change on sales_agent_profiles allowing an explicit unlimited quota
-- (`daily_action_mode = 'unlimited'`, `daily_action_limit IS NULL`) without
-- artificial large numerical caps, while keeping limited quotas >= 1.
-- ==============================================================================

SET lock_timeout = '5s';

ALTER TABLE public.sales_agent_profiles
  ADD COLUMN IF NOT EXISTS daily_action_mode TEXT NOT NULL DEFAULT 'limited';

DO $$
DECLARE
  v_con TEXT;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
    WHERE c.conrelid = 'public.sales_agent_profiles'::regclass
      AND c.contype = 'c'
      AND a.attname IN ('daily_action_limit', 'daily_action_mode')
  LOOP
    EXECUTE format('ALTER TABLE public.sales_agent_profiles DROP CONSTRAINT IF EXISTS %I', v_con);
  END LOOP;
END $$;

ALTER TABLE public.sales_agent_profiles
  ALTER COLUMN daily_action_limit DROP NOT NULL;

UPDATE public.sales_agent_profiles
SET daily_action_mode = CASE
  WHEN daily_action_limit IS NULL THEN 'unlimited'
  ELSE 'limited'
END
WHERE daily_action_mode IS DISTINCT FROM (
  CASE WHEN daily_action_limit IS NULL THEN 'unlimited' ELSE 'limited' END
);

ALTER TABLE public.sales_agent_profiles
  ADD CONSTRAINT sales_agent_profiles_daily_mode_check
  CHECK (daily_action_mode IN ('limited', 'unlimited'));

ALTER TABLE public.sales_agent_profiles
  ADD CONSTRAINT sales_agent_profiles_daily_quota_check
  CHECK (
    (daily_action_mode = 'unlimited' AND daily_action_limit IS NULL)
    OR (daily_action_mode = 'limited' AND daily_action_limit IS NOT NULL AND daily_action_limit >= 1)
  );

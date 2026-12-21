-- StarX Flow Phase 3 — Atomic Investigation & Provider Inference Caps (Additive 4th Migration)
-- Keeps 20261221010000, 20261221020000, and 20261221030000 byte-for-byte unchanged.
-- Category A: Strictly additive, explicit RLS enabled, zero PUBLIC/anon/authenticated grants, service_role only.
-- Enforces UTC day/month resets, event deduplication, concurrency safety across parallel cron workers,
-- and independent provider request/token caps separate from abstract measured credits.

-- 1. Extend autopilot_budget_limits with independent provider request & token ceilings
ALTER TABLE public.autopilot_budget_limits
  ADD COLUMN IF NOT EXISTS monthly_provider_requests INT NOT NULL DEFAULT 2000 CHECK (monthly_provider_requests >= 0),
  ADD COLUMN IF NOT EXISTS monthly_provider_tokens BIGINT NOT NULL DEFAULT 2000000 CHECK (monthly_provider_tokens >= 0);

UPDATE public.autopilot_budget_limits
SET monthly_provider_requests = 20000,
    monthly_provider_tokens = 20000000,
    updated_at = now()
WHERE scope_key = 'global_background'
  AND monthly_provider_requests = 2000
  AND monthly_provider_tokens = 2000000;

-- 2. Atomic UTC Bucket Counters (Daily per detector + Monthly global/org + Provider requests/tokens)
CREATE TABLE IF NOT EXISTS public.autopilot_investigation_counters (
  scope_key TEXT NOT NULL,
  period_kind TEXT NOT NULL CHECK (period_kind IN ('utc_day', 'utc_month')),
  period_start DATE NOT NULL,
  detector_key TEXT NOT NULL DEFAULT '*',
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('platform', 'workspace')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  used_count INT NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  provider_requests_used INT NOT NULL DEFAULT 0 CHECK (provider_requests_used >= 0),
  provider_tokens_used BIGINT NOT NULL DEFAULT 0 CHECK (provider_tokens_used >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (scope_key, period_kind, period_start, detector_key)
);

CREATE INDEX IF NOT EXISTS idx_autopilot_inv_counters_org_period
  ON public.autopilot_investigation_counters (organization_id, period_kind, period_start DESC);

-- 3. Idempotent Event Admission Ledger (prevents duplicate events/workers from double-consuming quota)
CREATE TABLE IF NOT EXISTS public.autopilot_investigation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_scope TEXT NOT NULL CHECK (domain_scope IN ('platform', 'workspace')),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  detector_key TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  day_bucket DATE NOT NULL,
  month_bucket DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'admitted' CHECK (status IN ('admitted', 'released')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  released_at TIMESTAMPTZ,
  UNIQUE (domain_scope, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_autopilot_inv_events_org_day
  ON public.autopilot_investigation_events (domain_scope, organization_id, day_bucket DESC);

-- Category A Security: explicit RLS ON + zero PUBLIC/anon/authenticated privileges
ALTER TABLE public.autopilot_investigation_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_investigation_counters FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_investigation_counters TO service_role;

ALTER TABLE public.autopilot_investigation_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.autopilot_investigation_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.autopilot_investigation_events TO service_role;

-- 4. Atomic Investigation Admission RPC (concurrency-safe across parallel cron workers)
-- Deterministic lock order: advisory(idempotency_key) -> global_month -> org_month -> detector_day
CREATE OR REPLACE FUNCTION public.admit_autopilot_investigation(
  p_domain_scope TEXT,
  p_organization_id UUID,
  p_detector_key TEXT,
  p_idempotency_key TEXT,
  p_daily_limit INT,
  p_org_monthly_limit INT,
  p_global_monthly_limit INT,
  p_now TIMESTAMPTZ DEFAULT pg_catalog.now()
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, pg_catalog.now());
  v_day DATE := (pg_catalog.date_trunc('day', v_now AT TIME ZONE 'UTC'))::DATE;
  v_month DATE := (pg_catalog.date_trunc('month', v_now AT TIME ZONE 'UTC'))::DATE;
  v_det_scope TEXT;
  v_org_scope TEXT;
  v_existing_status TEXT;
  v_existing_day DATE;
  v_existing_month DATE;
  v_global_used INT;
  v_org_used INT;
  v_day_used INT;
  v_safe_daily INT := GREATEST(0, COALESCE(p_daily_limit, 10));
  v_safe_org_mo INT := GREATEST(0, COALESCE(p_org_monthly_limit, 100));
  v_safe_global_mo INT := GREATEST(0, COALESCE(p_global_monthly_limit, 1000));
BEGIN
  IF p_domain_scope NOT IN ('platform', 'workspace') THEN
    RETURN pg_catalog.jsonb_build_object('admitted', false, 'deduplicated', false, 'code', 'INVALID_SCOPE');
  END IF;
  IF p_domain_scope = 'workspace' AND p_organization_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('admitted', false, 'deduplicated', false, 'code', 'ORGANIZATION_REQUIRED');
  END IF;
  IF p_idempotency_key IS NULL OR char_length(trim(p_idempotency_key)) = 0 THEN
    RETURN pg_catalog.jsonb_build_object('admitted', false, 'deduplicated', false, 'code', 'IDEMPOTENCY_KEY_REQUIRED');
  END IF;

  -- Serialize concurrent callers for the exact same event key
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_domain_scope || ':inv:' || p_idempotency_key, 0));

  SELECT status, day_bucket, month_bucket
  INTO v_existing_status, v_existing_day, v_existing_month
  FROM public.autopilot_investigation_events
  WHERE domain_scope = p_domain_scope
    AND idempotency_key = p_idempotency_key;

  IF v_existing_status = 'admitted' THEN
    RETURN pg_catalog.jsonb_build_object(
      'admitted', false,
      'deduplicated', true,
      'code', 'DUPLICATE_EVENT',
      'day_bucket', v_existing_day,
      'month_bucket', v_existing_month
    );
  END IF;

  v_det_scope := CASE
    WHEN p_domain_scope = 'platform' THEN 'platform:global'
    ELSE 'org:' || p_organization_id::TEXT
  END;
  v_org_scope := CASE
    WHEN p_domain_scope = 'workspace' THEN 'org:' || p_organization_id::TEXT
    ELSE NULL
  END;

  -- Ensure counter rows exist and lock in strict deterministic order
  INSERT INTO public.autopilot_investigation_counters (scope_key, period_kind, period_start, detector_key, domain_scope, organization_id)
  VALUES ('global', 'utc_month', v_month, '*', 'platform', NULL)
  ON CONFLICT (scope_key, period_kind, period_start, detector_key) DO NOTHING;

  SELECT used_count INTO v_global_used
  FROM public.autopilot_investigation_counters
  WHERE scope_key = 'global' AND period_kind = 'utc_month' AND period_start = v_month AND detector_key = '*'
  FOR UPDATE;

  IF v_org_scope IS NOT NULL THEN
    INSERT INTO public.autopilot_investigation_counters (scope_key, period_kind, period_start, detector_key, domain_scope, organization_id)
    VALUES (v_org_scope, 'utc_month', v_month, '*', 'workspace', p_organization_id)
    ON CONFLICT (scope_key, period_kind, period_start, detector_key) DO NOTHING;

    SELECT used_count INTO v_org_used
    FROM public.autopilot_investigation_counters
    WHERE scope_key = v_org_scope AND period_kind = 'utc_month' AND period_start = v_month AND detector_key = '*'
    FOR UPDATE;
  END IF;

  INSERT INTO public.autopilot_investigation_counters (scope_key, period_kind, period_start, detector_key, domain_scope, organization_id)
  VALUES (v_det_scope, 'utc_day', v_day, p_detector_key, p_domain_scope, p_organization_id)
  ON CONFLICT (scope_key, period_kind, period_start, detector_key) DO NOTHING;

  SELECT used_count INTO v_day_used
  FROM public.autopilot_investigation_counters
  WHERE scope_key = v_det_scope AND period_kind = 'utc_day' AND period_start = v_day AND detector_key = p_detector_key
  FOR UPDATE;

  -- Enforce ALL ceilings atomically before modifying any counter
  IF v_global_used + 1 > v_safe_global_mo THEN
    RETURN pg_catalog.jsonb_build_object(
      'admitted', false,
      'deduplicated', false,
      'code', 'GLOBAL_MONTHLY_INVESTIGATION_LIMIT_REACHED',
      'used', v_global_used,
      'limit', v_safe_global_mo,
      'day_bucket', v_day,
      'month_bucket', v_month
    );
  END IF;

  IF v_org_scope IS NOT NULL AND v_org_used + 1 > v_safe_org_mo THEN
    RETURN pg_catalog.jsonb_build_object(
      'admitted', false,
      'deduplicated', false,
      'code', 'ORG_MONTHLY_INVESTIGATION_LIMIT_REACHED',
      'used', v_org_used,
      'limit', v_safe_org_mo,
      'day_bucket', v_day,
      'month_bucket', v_month
    );
  END IF;

  IF v_day_used + 1 > v_safe_daily THEN
    RETURN pg_catalog.jsonb_build_object(
      'admitted', false,
      'deduplicated', false,
      'code', 'DETECTOR_DAILY_LIMIT_REACHED',
      'used', v_day_used,
      'limit', v_safe_daily,
      'day_bucket', v_day,
      'month_bucket', v_month
    );
  END IF;

  -- Record admission (or re-admit previously released retry cleanly)
  IF v_existing_status = 'released' THEN
    UPDATE public.autopilot_investigation_events
    SET status = 'admitted',
        day_bucket = v_day,
        month_bucket = v_month,
        released_at = NULL
    WHERE domain_scope = p_domain_scope
      AND idempotency_key = p_idempotency_key;
  ELSE
    INSERT INTO public.autopilot_investigation_events (
      domain_scope, organization_id, detector_key, idempotency_key, day_bucket, month_bucket, status
    ) VALUES (
      p_domain_scope, p_organization_id, p_detector_key, p_idempotency_key, v_day, v_month, 'admitted'
    );
  END IF;

  UPDATE public.autopilot_investigation_counters
  SET used_count = used_count + 1, updated_at = v_now
  WHERE scope_key = 'global' AND period_kind = 'utc_month' AND period_start = v_month AND detector_key = '*';

  IF v_org_scope IS NOT NULL THEN
    UPDATE public.autopilot_investigation_counters
    SET used_count = used_count + 1, updated_at = v_now
    WHERE scope_key = v_org_scope AND period_kind = 'utc_month' AND period_start = v_month AND detector_key = '*';
  END IF;

  UPDATE public.autopilot_investigation_counters
  SET used_count = used_count + 1, updated_at = v_now
  WHERE scope_key = v_det_scope AND period_kind = 'utc_day' AND period_start = v_day AND detector_key = p_detector_key;

  RETURN pg_catalog.jsonb_build_object(
    'admitted', true,
    'deduplicated', false,
    'code', 'ADMITTED',
    'day_bucket', v_day,
    'month_bucket', v_month,
    'daily_used', v_day_used + 1,
    'daily_limit', v_safe_daily,
    'org_monthly_used', CASE WHEN v_org_scope IS NOT NULL THEN v_org_used + 1 ELSE NULL END,
    'org_monthly_limit', CASE WHEN v_org_scope IS NOT NULL THEN v_safe_org_mo ELSE NULL END,
    'global_monthly_used', v_global_used + 1,
    'global_monthly_limit', v_safe_global_mo
  );
END;
$$;

-- 5. Exact-once Investigation Release RPC (for failed pre-execution writes / safe retries)
CREATE OR REPLACE FUNCTION public.release_autopilot_investigation(
  p_domain_scope TEXT,
  p_idempotency_key TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ev RECORD;
  v_det_scope TEXT;
  v_org_scope TEXT;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_domain_scope || ':inv:' || p_idempotency_key, 0));

  SELECT * INTO v_ev
  FROM public.autopilot_investigation_events
  WHERE domain_scope = p_domain_scope
    AND idempotency_key = p_idempotency_key
    AND status = 'admitted'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('released', false, 'code', 'NOT_ADMITTED');
  END IF;

  UPDATE public.autopilot_investigation_events
  SET status = 'released', released_at = pg_catalog.now()
  WHERE id = v_ev.id;

  v_det_scope := CASE
    WHEN v_ev.domain_scope = 'platform' THEN 'platform:global'
    ELSE 'org:' || v_ev.organization_id::TEXT
  END;
  v_org_scope := CASE
    WHEN v_ev.domain_scope = 'workspace' THEN 'org:' || v_ev.organization_id::TEXT
    ELSE NULL
  END;

  UPDATE public.autopilot_investigation_counters
  SET used_count = GREATEST(0, used_count - 1), updated_at = pg_catalog.now()
  WHERE scope_key = 'global' AND period_kind = 'utc_month' AND period_start = v_ev.month_bucket AND detector_key = '*';

  IF v_org_scope IS NOT NULL THEN
    UPDATE public.autopilot_investigation_counters
    SET used_count = GREATEST(0, used_count - 1), updated_at = pg_catalog.now()
    WHERE scope_key = v_org_scope AND period_kind = 'utc_month' AND period_start = v_ev.month_bucket AND detector_key = '*';
  END IF;

  UPDATE public.autopilot_investigation_counters
  SET used_count = GREATEST(0, used_count - 1), updated_at = pg_catalog.now()
  WHERE scope_key = v_det_scope AND period_kind = 'utc_day' AND period_start = v_ev.day_bucket AND detector_key = v_ev.detector_key;

  RETURN pg_catalog.jsonb_build_object('released', true, 'code', 'RELEASED');
END;
$$;

-- 6. Atomic Provider Inference Request & Token Admission RPC (independent of measured credits)
CREATE OR REPLACE FUNCTION public.admit_autopilot_provider_inference(
  p_domain_scope TEXT,
  p_organization_id UUID,
  p_idempotency_key TEXT,
  p_estimated_tokens BIGINT,
  p_org_req_limit INT,
  p_org_token_limit BIGINT,
  p_global_req_limit INT,
  p_global_token_limit BIGINT,
  p_now TIMESTAMPTZ DEFAULT pg_catalog.now()
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, pg_catalog.now());
  v_day DATE := (pg_catalog.date_trunc('day', v_now AT TIME ZONE 'UTC'))::DATE;
  v_month DATE := (pg_catalog.date_trunc('month', v_now AT TIME ZONE 'UTC'))::DATE;
  v_org_scope TEXT := CASE WHEN p_domain_scope = 'workspace' AND p_organization_id IS NOT NULL THEN 'org:' || p_organization_id::TEXT ELSE NULL END;
  v_g_req INT;
  v_g_tok BIGINT;
  v_o_req INT;
  v_o_tok BIGINT;
  v_est BIGINT := GREATEST(0, COALESCE(p_estimated_tokens, 500));
  v_existing_status TEXT;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_domain_scope || ':llm:' || p_idempotency_key, 0));

  SELECT status INTO v_existing_status
  FROM public.autopilot_investigation_events
  WHERE domain_scope = p_domain_scope
    AND idempotency_key = 'llm:' || p_idempotency_key;

  IF v_existing_status = 'admitted' THEN
    RETURN pg_catalog.jsonb_build_object('admitted', false, 'deduplicated', true, 'code', 'DUPLICATE_INFERENCE');
  END IF;

  INSERT INTO public.autopilot_investigation_counters (scope_key, period_kind, period_start, detector_key, domain_scope, organization_id)
  VALUES ('global', 'utc_month', v_month, '*', 'platform', NULL)
  ON CONFLICT (scope_key, period_kind, period_start, detector_key) DO NOTHING;

  SELECT provider_requests_used, provider_tokens_used INTO v_g_req, v_g_tok
  FROM public.autopilot_investigation_counters
  WHERE scope_key = 'global' AND period_kind = 'utc_month' AND period_start = v_month AND detector_key = '*'
  FOR UPDATE;

  IF v_org_scope IS NOT NULL THEN
    INSERT INTO public.autopilot_investigation_counters (scope_key, period_kind, period_start, detector_key, domain_scope, organization_id)
    VALUES (v_org_scope, 'utc_month', v_month, '*', 'workspace', p_organization_id)
    ON CONFLICT (scope_key, period_kind, period_start, detector_key) DO NOTHING;

    SELECT provider_requests_used, provider_tokens_used INTO v_o_req, v_o_tok
    FROM public.autopilot_investigation_counters
    WHERE scope_key = v_org_scope AND period_kind = 'utc_month' AND period_start = v_month AND detector_key = '*'
    FOR UPDATE;
  END IF;

  IF v_g_req + 1 > GREATEST(0, COALESCE(p_global_req_limit, 20000)) THEN
    RETURN pg_catalog.jsonb_build_object('admitted', false, 'deduplicated', false, 'code', 'GLOBAL_PROVIDER_REQUEST_LIMIT_REACHED');
  END IF;
  IF v_g_tok + v_est > GREATEST(0, COALESCE(p_global_token_limit, 20000000)) THEN
    RETURN pg_catalog.jsonb_build_object('admitted', false, 'deduplicated', false, 'code', 'GLOBAL_PROVIDER_TOKEN_LIMIT_REACHED');
  END IF;
  IF v_org_scope IS NOT NULL AND v_o_req + 1 > GREATEST(0, COALESCE(p_org_req_limit, 2000)) THEN
    RETURN pg_catalog.jsonb_build_object('admitted', false, 'deduplicated', false, 'code', 'ORG_PROVIDER_REQUEST_LIMIT_REACHED');
  END IF;
  IF v_org_scope IS NOT NULL AND v_o_tok + v_est > GREATEST(0, COALESCE(p_org_token_limit, 2000000)) THEN
    RETURN pg_catalog.jsonb_build_object('admitted', false, 'deduplicated', false, 'code', 'ORG_PROVIDER_TOKEN_LIMIT_REACHED');
  END IF;

  INSERT INTO public.autopilot_investigation_events (
    domain_scope, organization_id, detector_key, idempotency_key, day_bucket, month_bucket, status
  ) VALUES (
    p_domain_scope, p_organization_id, 'provider_inference', 'llm:' || p_idempotency_key, v_day, v_month, 'admitted'
  ) ON CONFLICT (domain_scope, idempotency_key) DO UPDATE SET status = 'admitted', released_at = NULL;

  UPDATE public.autopilot_investigation_counters
  SET provider_requests_used = provider_requests_used + 1,
      provider_tokens_used = provider_tokens_used + v_est,
      updated_at = v_now
  WHERE scope_key = 'global' AND period_kind = 'utc_month' AND period_start = v_month AND detector_key = '*';

  IF v_org_scope IS NOT NULL THEN
    UPDATE public.autopilot_investigation_counters
    SET provider_requests_used = provider_requests_used + 1,
        provider_tokens_used = provider_tokens_used + v_est,
        updated_at = v_now
    WHERE scope_key = v_org_scope AND period_kind = 'utc_month' AND period_start = v_month AND detector_key = '*';
  END IF;

  RETURN pg_catalog.jsonb_build_object('admitted', true, 'deduplicated', false, 'code', 'ADMITTED', 'month_bucket', v_month);
END;
$$;

-- 7. Adjust Provider Token Usage Delta RPC (reconciles estimated vs reported actual tokens)
CREATE OR REPLACE FUNCTION public.record_autopilot_provider_tokens(
  p_domain_scope TEXT,
  p_organization_id UUID,
  p_actual_tokens_delta BIGINT,
  p_now TIMESTAMPTZ DEFAULT pg_catalog.now()
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := COALESCE(p_now, pg_catalog.now());
  v_month DATE := (pg_catalog.date_trunc('month', v_now AT TIME ZONE 'UTC'))::DATE;
  v_org_scope TEXT := CASE WHEN p_domain_scope = 'workspace' AND p_organization_id IS NOT NULL THEN 'org:' || p_organization_id::TEXT ELSE NULL END;
BEGIN
  UPDATE public.autopilot_investigation_counters
  SET provider_tokens_used = GREATEST(0, provider_tokens_used + COALESCE(p_actual_tokens_delta, 0)),
      updated_at = v_now
  WHERE scope_key = 'global' AND period_kind = 'utc_month' AND period_start = v_month AND detector_key = '*';

  IF v_org_scope IS NOT NULL THEN
    UPDATE public.autopilot_investigation_counters
    SET provider_tokens_used = GREATEST(0, provider_tokens_used + COALESCE(p_actual_tokens_delta, 0)),
        updated_at = v_now
    WHERE scope_key = v_org_scope AND period_kind = 'utc_month' AND period_start = v_month AND detector_key = '*';
  END IF;
END;
$$;

-- Restrict RPC execution strictly to service_role
REVOKE ALL ON FUNCTION public.admit_autopilot_investigation(TEXT, UUID, TEXT, TEXT, INT, INT, INT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admit_autopilot_investigation(TEXT, UUID, TEXT, TEXT, INT, INT, INT, TIMESTAMPTZ) TO service_role;

REVOKE ALL ON FUNCTION public.release_autopilot_investigation(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_autopilot_investigation(TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.admit_autopilot_provider_inference(TEXT, UUID, TEXT, BIGINT, INT, BIGINT, INT, BIGINT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admit_autopilot_provider_inference(TEXT, UUID, TEXT, BIGINT, INT, BIGINT, INT, BIGINT, TIMESTAMPTZ) TO service_role;

REVOKE ALL ON FUNCTION public.record_autopilot_provider_tokens(TEXT, UUID, BIGINT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_autopilot_provider_tokens(TEXT, UUID, BIGINT, TIMESTAMPTZ) TO service_role;

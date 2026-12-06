-- StarX Flow Commercial Architecture, Pricing, Billing & Entitlements v1.0
-- Additive, backward-compatible migration preserving all existing subscriptions and billing records.

-- 1. Extend subscriptions table safely
ALTER TABLE IF EXISTS public.subscriptions
  ADD COLUMN IF NOT EXISTS plan_version TEXT NOT NULL DEFAULT '1.0.0',
  ADD COLUMN IF NOT EXISTS selected_platform TEXT CHECK (selected_platform IN ('whatsapp', 'instagram', 'messenger', 'email', 'web_chat')),
  ADD COLUMN IF NOT EXISTS trial_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS grace_period_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS read_only_since TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS data_recovery_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_reviewer_exempt BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Subscription Add-ons (Consumption Packs & Recurring Capacity Add-ons)
CREATE TABLE IF NOT EXISTS public.subscription_addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  subscription_id UUID,
  addon_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('consumption_pack', 'recurring_capacity')),
  resource TEXT NOT NULL,
  initial_quantity INTEGER NOT NULL CHECK (initial_quantity >= 0),
  remaining_quantity INTEGER NOT NULL CHECK (remaining_quantity >= 0),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  billing_interval TEXT CHECK (billing_interval IN ('monthly', 'annual', 'one_time')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'exhausted', 'expired', 'cancelled')),
  creem_order_id TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_addons_org_active
  ON public.subscription_addons (organization_id, resource, status, expires_at);

-- 3. AI Credit Reservations & Atomic Settlement
CREATE TABLE IF NOT EXISTS public.ai_credit_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  model_id TEXT NOT NULL,
  reserved_credits INTEGER NOT NULL CHECK (reserved_credits > 0),
  settled_credits INTEGER,
  reference_cost_usd NUMERIC(12, 6),
  status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'settled', 'released')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_ai_credit_reservations_org
  ON public.ai_credit_reservations (organization_id, status, created_at DESC);

-- 4. Immutable Usage Ledger
CREATE TABLE IF NOT EXISTS public.usage_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  workspace_id UUID,
  actor_user_id UUID,
  resource TEXT NOT NULL,
  delta INTEGER NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('included', 'addon_pack', 'reservation', 'release', 'adjustment', 'monthly_reset')),
  idempotency_key TEXT,
  reference_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_usage_ledger_idempotency
  ON public.usage_ledger (organization_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_usage_ledger_org_resource
  ON public.usage_ledger (organization_id, resource, created_at DESC);

-- 5. Distributed Token-Bucket Rate Limiter Storage
CREATE TABLE IF NOT EXISTS public.distributed_rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  tokens NUMERIC(12, 4) NOT NULL,
  capacity NUMERIC(12, 4) NOT NULL,
  refill_per_second NUMERIC(12, 6) NOT NULL,
  last_refill_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Audited Entitlement Overrides (including Meta Reviewer & Mobile QA protection)
CREATE TABLE IF NOT EXISTS public.entitlement_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  resource TEXT NOT NULL,
  override_value JSONB NOT NULL,
  reason TEXT NOT NULL,
  granted_by UUID,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_entitlement_overrides_org
  ON public.entitlement_overrides (organization_id, resource, expires_at);

-- 7. Atomic Token-Bucket RPC
CREATE OR REPLACE FUNCTION public.consume_rate_limit_token(
  p_bucket_key TEXT,
  p_capacity NUMERIC,
  p_refill_per_second NUMERIC,
  p_cost NUMERIC DEFAULT 1
)
RETURNS TABLE(allowed BOOLEAN, remaining NUMERIC, retry_after_seconds INTEGER)
LANGUAGE plpgsql
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_tokens NUMERIC;
  v_last TIMESTAMPTZ;
  v_elapsed NUMERIC;
  v_new_tokens NUMERIC;
BEGIN
  INSERT INTO public.distributed_rate_limit_buckets (bucket_key, tokens, capacity, refill_per_second, last_refill_at)
  VALUES (p_bucket_key, p_capacity, p_capacity, p_refill_per_second, v_now)
  ON CONFLICT (bucket_key) DO NOTHING;

  SELECT tokens, last_refill_at
  INTO v_tokens, v_last
  FROM public.distributed_rate_limit_buckets
  WHERE bucket_key = p_bucket_key
  FOR UPDATE;

  v_elapsed := GREATEST(0, EXTRACT(EPOCH FROM (v_now - v_last)));
  v_new_tokens := LEAST(p_capacity, v_tokens + (v_elapsed * p_refill_per_second));

  IF v_new_tokens >= p_cost THEN
    v_new_tokens := v_new_tokens - p_cost;
    UPDATE public.distributed_rate_limit_buckets
    SET tokens = v_new_tokens, capacity = p_capacity, refill_per_second = p_refill_per_second, last_refill_at = v_now
    WHERE bucket_key = p_bucket_key;
    RETURN QUERY SELECT TRUE, v_new_tokens, 0;
  ELSE
    UPDATE public.distributed_rate_limit_buckets
    SET tokens = v_new_tokens, capacity = p_capacity, refill_per_second = p_refill_per_second, last_refill_at = v_now
    WHERE bucket_key = p_bucket_key;
    RETURN QUERY SELECT FALSE, v_new_tokens, GREATEST(1, CEIL((p_cost - v_new_tokens) / GREATEST(p_refill_per_second, 0.0001)))::INTEGER;
  END IF;
END;
$$;

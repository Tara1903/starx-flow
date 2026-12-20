-- StarX Command 2.0 — Phase 4 Commercial & Financial Schema (Additive, Category A)
-- Fixes: subscription_addons unique idempotency + provider_subscription_id
--        invoices breakdown columns (gross/discount/tax/fee/refund/net)
--        entitlement_overrides audited revocation & JSONB override_kind
--        set_manual_workspace_billing allows 'single_platform'
--        business_receptionist_profiles Pro copy '10 workspaces' -> '5 workspaces'
-- Adds:  catalog_price_versions, commercial_offers, commercial_offer_redemptions, commercial_reconciliation_runs

ALTER TABLE public.subscription_addons
  ADD COLUMN IF NOT EXISTS provider_subscription_id TEXT,
  ADD COLUMN IF NOT EXISTS billing_cycle TEXT,
  ADD COLUMN IF NOT EXISTS paid_amount_minor BIGINT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_subscription_addons_org_order
  ON public.subscription_addons (organization_id, creem_order_id)
  WHERE creem_order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_subscription_addons_provider_sub
  ON public.subscription_addons (provider_subscription_id)
  WHERE provider_subscription_id IS NOT NULL;

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS gross_amount_minor BIGINT,
  ADD COLUMN IF NOT EXISTS discount_amount_minor BIGINT,
  ADD COLUMN IF NOT EXISTS tax_amount_minor BIGINT,
  ADD COLUMN IF NOT EXISTS provider_fee_minor BIGINT,
  ADD COLUMN IF NOT EXISTS refunded_amount_minor BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_proceeds_minor BIGINT,
  ADD COLUMN IF NOT EXISTS fx_rate_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS commercial_receipt_id TEXT;

ALTER TABLE public.entitlement_overrides
  ADD COLUMN IF NOT EXISTS revoked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS previous_value JSONB,
  ADD COLUMN IF NOT EXISTS override_kind TEXT NOT NULL DEFAULT 'limit';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.entitlement_overrides'::regclass
      AND conname = 'entitlement_overrides_kind_check'
  ) THEN
    ALTER TABLE public.entitlement_overrides
      ADD CONSTRAINT entitlement_overrides_kind_check
      CHECK (override_kind IN ('limit', 'feature_flag', 'channel', 'plan_tier'));
  END IF;
END $$;

-- Allow 'single_platform' in set_manual_workspace_billing (RSK-08)
CREATE OR REPLACE FUNCTION public.set_manual_workspace_billing(
  p_organization_id UUID,
  p_owner_id UUID,
  p_plan TEXT,
  p_status TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_sub public.subscriptions%ROWTYPE;
BEGIN
  IF p_plan IS NOT NULL AND p_plan NOT IN ('free', 'single_platform', 'starter', 'growth', 'pro') THEN
    RETURN 'invalid';
  END IF;
  IF p_status IS NOT NULL AND p_status NOT IN ('active', 'trial', 'paused', 'cancelled') THEN
    RETURN 'invalid';
  END IF;

  PERFORM 1 FROM public.organizations WHERE id = p_organization_id FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE organization_id = p_organization_id AND user_id = p_owner_id AND role = 'owner'
  ) THEN
    RETURN 'not_found';
  END IF;

  SELECT * INTO v_sub FROM public.subscriptions
  WHERE organization_id = p_organization_id
  ORDER BY updated_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND AND v_sub.billing_provider = 'creem' AND v_sub.provider_subscription_id IS NOT NULL
     AND v_sub.status IN ('active', 'trialing', 'past_due', 'paused', 'unpaid', 'incomplete') THEN
    RETURN 'provider_managed';
  END IF;

  IF p_plan IS NOT NULL THEN
    UPDATE public.organizations SET plan = p_plan, updated_at = clock_timestamp() WHERE id = p_organization_id;
  END IF;

  IF FOUND THEN
    UPDATE public.subscriptions
    SET plan_id = COALESCE(p_plan, plan_id),
        status = COALESCE(p_status, status),
        updated_at = clock_timestamp()
    WHERE id = v_sub.id;
  ELSE
    INSERT INTO public.subscriptions (organization_id, user_id, plan_id, status, billing_provider, billing_cycle)
    VALUES (p_organization_id, p_owner_id, COALESCE(p_plan, 'free'), COALESCE(p_status, 'trial'), 'legacy_manual', 'monthly');
  END IF;

  RETURN 'applied';
END;
$$;

REVOKE ALL ON FUNCTION public.set_manual_workspace_billing(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_manual_workspace_billing(UUID, UUID, TEXT, TEXT) TO service_role;

-- Align Pro workspace allowance copy in internal support profile (10 -> 5 canonical)
UPDATE public.business_receptionist_profiles
SET services = replace(services::text, '10 workspaces', '5 workspaces')::jsonb,
    updated_at = clock_timestamp()
WHERE organization_id = '215ae89e-80bc-40f8-89e4-5dfd1254ddbe'
  AND services::text LIKE '%10 workspaces%';

-- Versioned Catalog & Offers
CREATE TABLE IF NOT EXISTS public.catalog_price_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_kind TEXT NOT NULL CHECK (entity_kind IN ('plan', 'addon')),
  entity_key TEXT NOT NULL,
  version_tag TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'scheduled', 'active', 'paused', 'withdrawn', 'archived')),
  monthly_price_cents INTEGER NOT NULL CHECK (monthly_price_cents >= 0),
  annual_price_cents INTEGER CHECK (annual_price_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  limits_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  flags_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  creem_monthly_product_id TEXT,
  creem_annual_product_id TEXT,
  effective_from TIMESTAMPTZ,
  effective_until TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (entity_kind, entity_key, version_tag)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_catalog_price_active
  ON public.catalog_price_versions (entity_kind, entity_key)
  WHERE status = 'active';

ALTER TABLE public.catalog_price_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.catalog_price_versions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.catalog_price_versions TO service_role;

CREATE TABLE IF NOT EXISTS public.commercial_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL CHECK (code ~ '^[A-Z0-9_-]{3,40}$'),
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'scheduled', 'active', 'paused', 'withdrawn', 'expired', 'archived')),
  discount_kind TEXT NOT NULL CHECK (discount_kind IN ('percent_bps', 'fixed_cents')),
  discount_value INTEGER NOT NULL CHECK (discount_value >= 0 AND (discount_kind <> 'percent_bps' OR discount_value <= 5000)),
  eligible_plans TEXT[] NOT NULL DEFAULT ARRAY['single_platform', 'starter', 'growth', 'pro']::text[],
  eligible_cycles TEXT[] NOT NULL DEFAULT ARRAY['monthly', 'annual']::text[],
  max_redemptions INTEGER,
  redemption_count INTEGER NOT NULL DEFAULT 0,
  stackable BOOLEAN NOT NULL DEFAULT false,
  valid_from TIMESTAMPTZ,
  valid_until TIMESTAMPTZ,
  withdrawn_at TIMESTAMPTZ,
  withdrawn_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  withdrawal_reason TEXT,
  creem_discount_id TEXT,
  legacy_f100_campaign_id UUID,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.commercial_offers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.commercial_offers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.commercial_offers TO service_role;

CREATE TABLE IF NOT EXISTS public.commercial_offer_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id UUID NOT NULL REFERENCES public.commercial_offers(id) ON DELETE RESTRICT,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  subscription_id UUID REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
  discount_applied_minor BIGINT NOT NULL CHECK (discount_applied_minor >= 0),
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_offer_redemption_once
  ON public.commercial_offer_redemptions (offer_id, organization_id, invoice_id)
  WHERE invoice_id IS NOT NULL;

ALTER TABLE public.commercial_offer_redemptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.commercial_offer_redemptions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.commercial_offer_redemptions TO service_role;

CREATE TABLE IF NOT EXISTS public.commercial_reconciliation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'creem',
  window_start TIMESTAMPTZ,
  window_end TIMESTAMPTZ,
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
  discrepancy_count INTEGER,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

ALTER TABLE public.commercial_reconciliation_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.commercial_reconciliation_runs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.commercial_reconciliation_runs TO service_role;

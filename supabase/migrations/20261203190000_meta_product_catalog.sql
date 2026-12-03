-- ==============================================================================
-- STARX-FLOW — META PRODUCT CATALOG INTEGRATION
-- Additive migration introducing tenant-scoped Meta Product Catalogs and
-- synchronized read-only product knowledge rows for AI Workforce retrieval & tools.
-- ==============================================================================

BEGIN;

-- 1. META CATALOGS TABLE (Discovered & selected workspace Meta Product Catalogs)
CREATE TABLE IF NOT EXISTS public.meta_catalogs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  connected_account_id UUID REFERENCES public.connected_accounts(id) ON DELETE SET NULL,
  external_catalog_id VARCHAR(128) NOT NULL,
  name TEXT NOT NULL,
  business_id VARCHAR(128),
  business_name TEXT,
  vertical TEXT,
  product_count_reported INTEGER NOT NULL DEFAULT 0,
  is_selected BOOLEAN NOT NULL DEFAULT false,
  sync_enabled BOOLEAN NOT NULL DEFAULT true,
  sync_status VARCHAR(32) NOT NULL DEFAULT 'idle'
    CHECK (sync_status IN ('idle', 'syncing', 'synced', 'error')),
  sync_interval_minutes INTEGER NOT NULL DEFAULT 360
    CHECK (sync_interval_minutes >= 15 AND sync_interval_minutes <= 10080),
  last_synced_at TIMESTAMPTZ,
  last_webhook_at TIMESTAMPTZ,
  next_sync_at TIMESTAMPTZ,
  last_sync_count INTEGER NOT NULL DEFAULT 0,
  last_sync_error TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_meta_catalogs_org_ext UNIQUE (organization_id, external_catalog_id)
);

CREATE INDEX IF NOT EXISTS idx_meta_catalogs_org_selected
  ON public.meta_catalogs(organization_id, is_selected);

CREATE INDEX IF NOT EXISTS idx_meta_catalogs_ext_id
  ON public.meta_catalogs(external_catalog_id);

CREATE INDEX IF NOT EXISTS idx_meta_catalogs_due_sync
  ON public.meta_catalogs(next_sync_at)
  WHERE sync_enabled = true AND is_selected = true;

-- 2. META CATALOG PRODUCTS TABLE (Read-only synchronized inventory snapshot)
CREATE TABLE IF NOT EXISTS public.meta_catalog_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  catalog_id UUID NOT NULL REFERENCES public.meta_catalogs(id) ON DELETE CASCADE,
  external_product_id VARCHAR(128) NOT NULL,
  retailer_id VARCHAR(128),
  item_group_id VARCHAR(128),
  title TEXT NOT NULL,
  description TEXT,
  brand TEXT,
  category TEXT,
  availability TEXT NOT NULL DEFAULT 'in stock',
  condition TEXT,
  price_amount NUMERIC(12, 2),
  sale_price_amount NUMERIC(12, 2),
  currency VARCHAR(16),
  formatted_price TEXT,
  product_url TEXT,
  image_url TEXT,
  variants JSONB NOT NULL DEFAULT '[]'::jsonb,
  raw_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_seen_sync_token TEXT,
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  search_vector TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(brand, '') || ' ' || coalesce(category, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(description, '')), 'C')
  ) STORED,
  CONSTRAINT uq_meta_catalog_products_org_cat_ext
    UNIQUE (organization_id, catalog_id, external_product_id)
);

CREATE INDEX IF NOT EXISTS idx_meta_catalog_products_org_active
  ON public.meta_catalog_products(organization_id, is_active, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_meta_catalog_products_cat_active
  ON public.meta_catalog_products(catalog_id, is_active);

CREATE INDEX IF NOT EXISTS idx_meta_catalog_products_group
  ON public.meta_catalog_products(organization_id, catalog_id, item_group_id)
  WHERE item_group_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_meta_catalog_products_search
  ON public.meta_catalog_products USING GIN (search_vector);

-- 3. STRICT TENANT ISOLATION & RLS ENFORCEMENT
ALTER TABLE public.meta_catalogs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meta_catalogs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.meta_catalog_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meta_catalog_products FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.meta_catalogs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.meta_catalogs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meta_catalogs TO service_role;

REVOKE ALL ON public.meta_catalog_products FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.meta_catalog_products TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meta_catalog_products TO service_role;

DROP POLICY IF EXISTS meta_catalogs_staff_read ON public.meta_catalogs;
CREATE POLICY meta_catalogs_staff_read ON public.meta_catalogs
  FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.auth_user_org_ids()));

DROP POLICY IF EXISTS meta_catalogs_service_access ON public.meta_catalogs;
CREATE POLICY meta_catalogs_service_access ON public.meta_catalogs
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS meta_catalog_products_staff_read ON public.meta_catalog_products;
CREATE POLICY meta_catalog_products_staff_read ON public.meta_catalog_products
  FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.auth_user_org_ids()));

DROP POLICY IF EXISTS meta_catalog_products_service_access ON public.meta_catalog_products;
CREATE POLICY meta_catalog_products_service_access ON public.meta_catalog_products
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

COMMIT;

-- Forward-only additive migration: Universal Industry Registry, Workspace Custom Business Types,
-- and Versioned Industry Intelligence Configuration.
-- Enforces strict workspace-level RLS isolation and preserves all existing workspaces, profiles,
-- and receptionist configurations without destructive edits.

CREATE TABLE IF NOT EXISTS public.workspace_custom_industries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  parent_category_id TEXT NOT NULL DEFAULT 'other',
  description TEXT NOT NULL DEFAULT '',
  main_products_services TEXT NOT NULL DEFAULT '',
  typical_customer_requirements TEXT NOT NULL DEFAULT '',
  intelligence_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  template_id TEXT NOT NULL DEFAULT 'general-business',
  template_version TEXT NOT NULL DEFAULT '2026.12.1',
  is_approved BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_workspace_custom_industries_org_slug
  ON public.workspace_custom_industries (organization_id, slug);

CREATE UNIQUE INDEX IF NOT EXISTS idx_workspace_custom_industries_org_lower_name
  ON public.workspace_custom_industries (organization_id, lower(name));

CREATE INDEX IF NOT EXISTS idx_workspace_custom_industries_org
  ON public.workspace_custom_industries (organization_id, created_at DESC);

ALTER TABLE public.workspace_custom_industries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS workspace_custom_industries_org_policy ON public.workspace_custom_industries;
CREATE POLICY workspace_custom_industries_org_policy ON public.workspace_custom_industries
FOR ALL TO authenticated, service_role
USING (
  (SELECT auth.role()) = 'service_role'
  OR organization_id = (SELECT auth.uid())
  OR organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = (SELECT auth.uid())
  )
)
WITH CHECK (
  (SELECT auth.role()) = 'service_role'
  OR organization_id = (SELECT auth.uid())
  OR organization_id IN (
    SELECT organization_id FROM public.organization_members WHERE user_id = (SELECT auth.uid())
  )
);

GRANT ALL ON public.workspace_custom_industries TO authenticated, service_role;
REVOKE ALL ON public.workspace_custom_industries FROM PUBLIC, anon;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'business_receptionist_profiles'
      AND column_name = 'industry_id'
  ) THEN
    ALTER TABLE public.business_receptionist_profiles ADD COLUMN industry_id TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'business_receptionist_profiles'
      AND column_name = 'industry_category_id'
  ) THEN
    ALTER TABLE public.business_receptionist_profiles ADD COLUMN industry_category_id TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'business_receptionist_profiles'
      AND column_name = 'custom_industry_id'
  ) THEN
    ALTER TABLE public.business_receptionist_profiles
      ADD COLUMN custom_industry_id UUID REFERENCES public.workspace_custom_industries(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'business_receptionist_profiles'
      AND column_name = 'intelligence_template_id'
  ) THEN
    ALTER TABLE public.business_receptionist_profiles ADD COLUMN intelligence_template_id TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'business_receptionist_profiles'
      AND column_name = 'intelligence_template_version'
  ) THEN
    ALTER TABLE public.business_receptionist_profiles ADD COLUMN intelligence_template_version TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'business_receptionist_profiles'
      AND column_name = 'industry_config'
  ) THEN
    ALTER TABLE public.business_receptionist_profiles ADD COLUMN industry_config JSONB NOT NULL DEFAULT '{}'::jsonb;
  END IF;
END $$;

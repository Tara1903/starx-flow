-- StarX Command 2.0 — Phase 7: Website & Content CMS (Div 04, ADR-012) & Growth Planning (Div 07, ADR-016)
-- Strictly typed-slot overlay CMS: zero arbitrary HTML/JS execution.
-- Category A: service_role only, strict RLS enabled.

CREATE TABLE IF NOT EXISTS public.website_content_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_path TEXT NOT NULL,
  slot_key TEXT NOT NULL,
  slot_type TEXT NOT NULL CHECK (slot_type IN ('text', 'cta', 'seo_meta', 'faq_item', 'announcement', 'legal_notice')),
  draft_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  published_payload JSONB,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  current_version INT NOT NULL DEFAULT 1,
  published_version INT,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  published_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (route_path, slot_key)
);

CREATE TABLE IF NOT EXISTS public.website_content_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id UUID NOT NULL REFERENCES public.website_content_entries(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  payload JSONB NOT NULL,
  change_note TEXT,
  action TEXT NOT NULL DEFAULT 'draft_saved' CHECK (action IN ('draft_saved', 'published', 'rolled_back')),
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (entry_id, version_number)
);

CREATE TABLE IF NOT EXISTS public.website_media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_key TEXT NOT NULL UNIQUE,
  public_url TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  alt_text TEXT NOT NULL DEFAULT '',
  bytes BIGINT NOT NULL DEFAULT 0 CHECK (bytes >= 0),
  reference_count INT NOT NULL DEFAULT 0 CHECK (reference_count >= 0),
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.marketing_content_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('blog', 'linkedin', 'x', 'instagram', 'youtube', 'newsletter', 'other')),
  status TEXT NOT NULL DEFAULT 'idea' CHECK (status IN ('idea', 'draft', 'review', 'scheduled', 'published', 'paused')),
  body_summary TEXT,
  target_date DATE,
  external_provider TEXT NOT NULL DEFAULT 'internal',
  external_status TEXT NOT NULL DEFAULT 'not_synced',
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_web_entries_route ON public.website_content_entries (route_path, status);
CREATE INDEX IF NOT EXISTS idx_web_versions_entry ON public.website_content_versions (entry_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_marketing_content_status ON public.marketing_content_items (status, target_date);

ALTER TABLE public.website_content_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_content_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_content_items ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.website_content_entries FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.website_content_versions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.website_media_assets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.marketing_content_items FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.website_content_entries TO service_role;
GRANT ALL ON TABLE public.website_content_versions TO service_role;
GRANT ALL ON TABLE public.website_media_assets TO service_role;
GRANT ALL ON TABLE public.marketing_content_items TO service_role;

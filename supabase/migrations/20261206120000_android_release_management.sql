-- Additive Android release management and audit trail tables
-- Preserves all existing commercial, notification, and customer tables.

CREATE TABLE IF NOT EXISTS public.android_releases (
  version_code INTEGER PRIMARY KEY CHECK (version_code >= 1),
  version_name TEXT NOT NULL,
  application_id TEXT NOT NULL DEFAULT 'com.starxflow.mobile',
  channel TEXT NOT NULL DEFAULT 'production' CHECK (channel IN ('production', 'beta')),
  published_at TIMESTAMPTZ,
  bytes BIGINT NOT NULL CHECK (bytes > 0),
  sha256 TEXT NOT NULL UNIQUE CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  filename TEXT NOT NULL,
  download_path TEXT NOT NULL DEFAULT '/api/downloads/android',
  icon_path TEXT NOT NULL DEFAULT '/assets/starx-flow-android-icon.webp',
  min_android TEXT NOT NULL DEFAULT '8.0',
  min_android_sdk INTEGER NOT NULL DEFAULT 26,
  min_supported_version_code INTEGER NOT NULL DEFAULT 6,
  update_policy TEXT NOT NULL DEFAULT 'optional' CHECK (update_policy IN ('optional', 'mandatory')),
  approval_status TEXT NOT NULL DEFAULT 'prepared' CHECK (approval_status IN ('prepared', 'approved', 'withdrawn')),
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  release_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  withdrawn_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  withdrawn_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_android_releases_single_active
  ON public.android_releases (channel)
  WHERE is_active = TRUE AND approval_status = 'approved';

CREATE TABLE IF NOT EXISTS public.android_release_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version_code INTEGER REFERENCES public.android_releases(version_code) ON DELETE SET NULL,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL CHECK (action IN ('register', 'update_metadata', 'approve_publish', 'withdraw', 'announce_fcm')),
  summary TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_android_release_audit_created
  ON public.android_release_audit_logs (created_at DESC);

ALTER TABLE public.android_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.android_release_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read approved android releases" ON public.android_releases;
CREATE POLICY "Public read approved android releases"
  ON public.android_releases
  FOR SELECT
  TO anon, authenticated
  USING (approval_status = 'approved');

DROP POLICY IF EXISTS "Service role manages android releases" ON public.android_releases;
CREATE POLICY "Service role manages android releases"
  ON public.android_releases
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

DROP POLICY IF EXISTS "Service role manages android release audit logs" ON public.android_release_audit_logs;
CREATE POLICY "Service role manages android release audit logs"
  ON public.android_release_audit_logs
  FOR ALL
  TO service_role
  USING (TRUE)
  WITH CHECK (TRUE);

-- Seed canonical approved public release 1.0.0 (build 6) if absent
INSERT INTO public.android_releases (
  version_code,
  version_name,
  application_id,
  channel,
  published_at,
  bytes,
  sha256,
  filename,
  download_path,
  icon_path,
  min_android,
  min_android_sdk,
  min_supported_version_code,
  update_policy,
  approval_status,
  is_active,
  release_notes
) VALUES (
  6,
  '1.0.0',
  'com.starxflow.mobile',
  'production',
  '2026-12-06T11:18:00Z',
  4273286,
  '5651e683291dcfcae42e9316d1615923bf29d6b4f340647bcdc92787d5dc64e8',
  'StarX-Flow-1.0.0.apk',
  '/api/downloads/android',
  '/assets/starx-flow-android-icon.webp',
  '8.0',
  26,
  6,
  'optional',
  'approved',
  TRUE,
  '["Initial StarX Flow 1.0.0 Android release with CRM, Calendar, Orders, Inbox, AI Playground, Offline Outbox, and Firebase push alerts."]'::jsonb
)
ON CONFLICT (version_code) DO NOTHING;

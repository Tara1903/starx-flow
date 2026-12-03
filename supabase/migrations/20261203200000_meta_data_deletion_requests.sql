-- ==============================================================================
-- Meta Platform Data Deletion Durable Tracking
-- Ensures Meta Data Deletion Callback receipts survive serverless cold starts.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.meta_data_deletion_requests (
  confirmation_code TEXT PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'meta',
  meta_user_id_hash TEXT NOT NULL,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed')),
  records_removed INTEGER NOT NULL DEFAULT 0 CHECK (records_removed >= 0),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ DEFAULT now(),
  details JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_meta_data_deletion_user_hash
  ON public.meta_data_deletion_requests(meta_user_id_hash, requested_at DESC);

REVOKE ALL ON public.meta_data_deletion_requests FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.meta_data_deletion_requests TO postgres, service_role;

ALTER TABLE public.meta_data_deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meta_data_deletion_requests FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role manages meta data deletion requests" ON public.meta_data_deletion_requests;
CREATE POLICY "Service role manages meta data deletion requests"
  ON public.meta_data_deletion_requests
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

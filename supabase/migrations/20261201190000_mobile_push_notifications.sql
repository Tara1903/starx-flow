-- ==============================================================================
-- STARX-FLOW — MOBILE PUSH NOTIFICATIONS & PREFERENCES (ADDITIVE MIGRATION)
-- Extends mobile_push_devices with workspace scoping, privacy-safe preview
-- defaults, category toggles, and explicit token revocation on sign-out.
-- ==============================================================================

ALTER TABLE public.mobile_push_devices
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS preview_mode TEXT NOT NULL DEFAULT 'privacy_safe'
    CHECK (preview_mode IN ('privacy_safe', 'standard')),
  ADD COLUMN IF NOT EXISTS notify_inbox BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_handoffs BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_bookings BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

CREATE INDEX IF NOT EXISTS idx_mobile_push_devices_org_user
  ON public.mobile_push_devices(organization_id, user_id)
  WHERE revoked_at IS NULL AND enabled = true;

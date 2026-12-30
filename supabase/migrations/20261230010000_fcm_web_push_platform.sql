-- StarX Flow — Extend FCM push device registry to support Web Push (`platform = 'web'`)
-- Strictly additive & backward-compatible. Zero destructive DDL. Preserves all existing Android/iOS tokens.
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.mobile_push_devices
  DROP CONSTRAINT IF EXISTS mobile_push_devices_platform_check;

ALTER TABLE public.mobile_push_devices
  ADD CONSTRAINT mobile_push_devices_platform_check
  CHECK (platform IN ('android', 'ios', 'web'));

NOTIFY pgrst, 'reload schema';

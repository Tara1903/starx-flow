-- Additive organization provenance for legacy connected_channels rows.
-- Preserves existing UNIQUE (user_id, channel_key) and platform admin support
-- queries while preventing customer workspace dual-writes from clobbering
-- another workspace owned by the same user.
ALTER TABLE public.connected_channels
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id);

CREATE UNIQUE INDEX IF NOT EXISTS connected_channels_org_channel_uidx
  ON public.connected_channels (organization_id, channel_key)
  WHERE organization_id IS NOT NULL;

ALTER TABLE public.workspace_event_outbox
  ADD COLUMN IF NOT EXISTS lease_token UUID,
  ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_sxie_outbox_claim
  ON public.workspace_event_outbox (organization_id, event_type, next_attempt_at, id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_sxie_outbox_expired
  ON public.workspace_event_outbox (organization_id, event_type, lease_expires_at, id)
  WHERE status = 'processing';

-- Producers can call this inside the same transaction as a canonical mutation.
-- An idempotency key may be reused only for the same event content.
CREATE OR REPLACE FUNCTION public.sxie_enqueue_event(
  p_organization_id UUID, p_event_type TEXT, p_key TEXT,
  p_correlation_id TEXT, p_payload JSONB, p_payload_version INTEGER DEFAULT 1
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  prior public.workspace_event_outbox%ROWTYPE;
  event_id UUID;
BEGIN
  IF nullif(btrim(p_event_type), '') IS NULL OR length(p_event_type) > 96
    OR nullif(btrim(p_key), '') IS NULL OR length(p_key) > 160
    OR nullif(btrim(p_correlation_id), '') IS NULL OR length(p_correlation_id) > 96
    OR p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object'
    OR octet_length(p_payload::text) > 32768 OR p_payload_version IS NULL OR p_payload_version < 1
  THEN
    RAISE EXCEPTION 'Invalid outbox event' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.workspace_event_outbox
    (organization_id, event_type, idempotency_key, correlation_id, payload, payload_version)
  VALUES (p_organization_id, p_event_type, p_key, p_correlation_id, p_payload, p_payload_version)
  ON CONFLICT (organization_id, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
  RETURNING id INTO event_id;
  IF event_id IS NOT NULL THEN
    RETURN event_id;
  END IF;

  SELECT * INTO STRICT prior FROM public.workspace_event_outbox
  WHERE organization_id = p_organization_id AND idempotency_key = p_key;
  IF prior.event_type <> p_event_type OR prior.payload_version <> p_payload_version OR prior.payload <> p_payload THEN
    RAISE EXCEPTION 'Outbox event key already assigned to different content' USING ERRCODE = '23505';
  END IF;
  RETURN prior.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.sxie_claim_events(
  p_organization_id UUID, p_event_types TEXT[], p_limit INTEGER DEFAULT 10,
  p_lease_seconds INTEGER DEFAULT 60
)
RETURNS SETOF public.workspace_event_outbox
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  claimed_at TIMESTAMPTZ := clock_timestamp();
  batch_size INTEGER := least(50, greatest(1, coalesce(p_limit, 10)));
BEGIN
  WITH exhausted AS (
    SELECT e.id FROM public.workspace_event_outbox e
    WHERE e.organization_id = p_organization_id
      AND e.event_type = ANY(p_event_types)
      AND e.status = 'processing'
      AND e.lease_expires_at <= claimed_at
      AND e.attempts >= e.max_attempts
    ORDER BY e.lease_expires_at, e.id
    LIMIT batch_size
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.workspace_event_outbox e
  SET status = 'dead_letter', dead_letter_reason = 'lease_exhausted',
    lease_token = NULL, lease_expires_at = NULL
  FROM exhausted WHERE e.id = exhausted.id;

  RETURN QUERY
  WITH due AS (
    SELECT e.id FROM public.workspace_event_outbox e
    WHERE e.organization_id = p_organization_id
      AND e.event_type = ANY(p_event_types)
      AND e.attempts < e.max_attempts
      AND (
        (e.status = 'pending' AND e.next_attempt_at <= claimed_at)
        OR (e.status = 'processing' AND e.lease_expires_at <= claimed_at)
      )
    ORDER BY e.next_attempt_at, e.id
    LIMIT batch_size
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.workspace_event_outbox e
  SET status = 'processing', attempts = e.attempts + 1,
    lease_token = gen_random_uuid(),
    lease_expires_at = claimed_at + make_interval(secs => least(300, greatest(5, coalesce(p_lease_seconds, 60))))
  FROM due WHERE e.id = due.id
  RETURNING e.*;
END;
$$;

CREATE OR REPLACE FUNCTION public.sxie_settle_event(
  p_organization_id UUID, p_event_id UUID, p_lease_token UUID, p_succeeded BOOLEAN
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  settled_status TEXT;
BEGIN
  IF p_succeeded IS NULL THEN
    RAISE EXCEPTION 'Outbox result required' USING ERRCODE = '22023';
  END IF;
  UPDATE public.workspace_event_outbox e
  SET status = CASE
      WHEN p_succeeded THEN 'completed'
      WHEN e.attempts >= e.max_attempts THEN 'dead_letter'
      ELSE 'pending'
    END,
    next_attempt_at = CASE
      WHEN NOT p_succeeded AND e.attempts < e.max_attempts
        THEN clock_timestamp() + make_interval(secs => 5 * power(2, least(e.attempts - 1, 6)))
      ELSE e.next_attempt_at
    END,
    processed_at = CASE WHEN p_succeeded THEN clock_timestamp() END,
    dead_letter_reason = CASE WHEN NOT p_succeeded AND e.attempts >= e.max_attempts THEN 'retry_exhausted' END,
    lease_token = NULL, lease_expires_at = NULL
  WHERE e.organization_id = p_organization_id AND e.id = p_event_id
    AND e.status = 'processing' AND e.lease_token = p_lease_token
    AND e.lease_expires_at > clock_timestamp()
  RETURNING e.status INTO settled_status;
  RETURN settled_status;
END;
$$;

REVOKE ALL ON FUNCTION public.sxie_enqueue_event(UUID, TEXT, TEXT, TEXT, JSONB, INTEGER),
  public.sxie_claim_events(UUID, TEXT[], INTEGER, INTEGER),
  public.sxie_settle_event(UUID, UUID, UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sxie_enqueue_event(UUID, TEXT, TEXT, TEXT, JSONB, INTEGER),
  public.sxie_claim_events(UUID, TEXT[], INTEGER, INTEGER),
  public.sxie_settle_event(UUID, UUID, UUID, BOOLEAN) TO service_role;

NOTIFY pgrst, 'reload schema';

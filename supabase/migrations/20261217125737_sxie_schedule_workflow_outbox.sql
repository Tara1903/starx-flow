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
  delay_minutes JSONB;
  scheduled_at TIMESTAMPTZ := now();
BEGIN
  IF nullif(btrim(p_event_type), '') IS NULL OR length(p_event_type) > 96
    OR nullif(btrim(p_key), '') IS NULL OR length(p_key) > 160
    OR nullif(btrim(p_correlation_id), '') IS NULL OR length(p_correlation_id) > 96
    OR p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object'
    OR octet_length(p_payload::text) > 32768 OR p_payload_version IS NULL OR p_payload_version < 1
  THEN
    RAISE EXCEPTION 'Invalid outbox event' USING ERRCODE = '22023';
  END IF;

  IF p_event_type = 'workflow.step' THEN
    delay_minutes := p_payload #> '{params,delayMinutes}';
    IF delay_minutes IS NOT NULL THEN
      IF jsonb_typeof(delay_minutes) <> 'number' OR (delay_minutes #>> '{}')::NUMERIC < 0 THEN
        RAISE EXCEPTION 'Invalid workflow delay' USING ERRCODE = '22023';
      END IF;
      scheduled_at := clock_timestamp() + make_interval(secs => (delay_minutes #>> '{}')::DOUBLE PRECISION * 60);
    END IF;
  END IF;

  -- Insert the first due time atomically. A duplicate key keeps the original due time.
  INSERT INTO public.workspace_event_outbox
    (organization_id, event_type, idempotency_key, correlation_id, payload, payload_version, next_attempt_at)
  VALUES (p_organization_id, p_event_type, p_key, p_correlation_id, p_payload, p_payload_version, scheduled_at)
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

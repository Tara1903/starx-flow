ALTER TABLE public.sxie_action_executions
  ADD COLUMN provider_reference_id text,
  ADD COLUMN provider_received_at timestamptz;

CREATE FUNCTION public.sxie_reconcile_governed_message_receipts(p_org uuid, p_limit integer DEFAULT 50)
RETURNS integer
LANGUAGE sql
SET search_path = ''
AS $$
  WITH received AS (
    SELECT a.id, a.provider_reference_id
    FROM public.sxie_action_executions a
    JOIN public.messages m ON m.id = a.id
    JOIN public.conversations c ON c.id = m.conversation_id AND c.organization_id = a.organization_id
    WHERE a.organization_id = p_org AND a.action_name = 'sendReply'
      AND a.status = 'uncertain' AND a.approval_status = 'approved'
      AND m.direction = 'outbound' AND m.role = 'human' AND NOT coalesce(m.is_internal, false)
      AND a.provider_received_at IS NOT NULL
      AND m.external_message_id = a.provider_reference_id
      AND m.status IN ('sent', 'delivered', 'read')
    ORDER BY a.created_at, a.id
    FOR UPDATE OF a SKIP LOCKED LIMIT least(250, greatest(1, coalesce(p_limit, 50)))
  ), reconciled AS (
    UPDATE public.sxie_action_executions a SET
      status = 'succeeded',
      reconciled_at = clock_timestamp(),
      reconciliation_reference = left(received.provider_reference_id, 120),
      result_summary = jsonb_build_object('code', 'LINKED_MESSAGE_RECEIPT', 'messageId', received.id)
    FROM received WHERE a.organization_id = p_org AND a.id = received.id
    RETURNING a.id
  )
  SELECT count(*)::integer FROM reconciled
$$;

CREATE FUNCTION public.sxie_reconcile_governed_booking_receipts(p_org uuid, p_limit integer DEFAULT 50)
RETURNS integer
LANGUAGE sql
SET search_path = ''
AS $$
  WITH received AS (
    SELECT action.id, booking.id AS appointment_id
    FROM public.sxie_action_executions action
    JOIN public.appointments booking ON booking.organization_id = action.organization_id
      AND booking.booking_request_key = encode(sha256(convert_to('approval:' || action.id::text, 'UTF8')), 'hex')
    WHERE action.organization_id = p_org AND action.action_name = 'bookAppointment'
      AND action.status = 'uncertain' AND action.approval_status = 'approved'
    ORDER BY action.created_at, action.id
    FOR UPDATE OF action SKIP LOCKED LIMIT least(250, greatest(1, coalesce(p_limit, 50)))
  ), reconciled AS (
    UPDATE public.sxie_action_executions action SET
      status = 'succeeded',
      reconciled_at = clock_timestamp(),
      reconciliation_reference = received.appointment_id::text,
      result_summary = jsonb_build_object('code', 'LINKED_LOCAL_BOOKING', 'appointmentId', received.appointment_id)
    FROM received WHERE action.organization_id = p_org AND action.id = received.id
    RETURNING action.id
  )
  SELECT count(*)::integer FROM reconciled
$$;

REVOKE ALL ON FUNCTION public.sxie_reconcile_governed_message_receipts(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sxie_reconcile_governed_message_receipts(uuid, integer) TO service_role;
REVOKE ALL ON FUNCTION public.sxie_reconcile_governed_booking_receipts(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sxie_reconcile_governed_booking_receipts(uuid, integer) TO service_role;

CREATE FUNCTION public.sxie_complete_workflow_followup(p_org uuid, p_action uuid, p_actor uuid, p_title text)
RETURNS boolean
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  reserved_id uuid;
BEGIN
  IF p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 1 AND 240 THEN RETURN false; END IF;
  SELECT a.id INTO reserved_id FROM public.sxie_action_executions a
  JOIN public.organization_members m ON m.organization_id = a.organization_id AND m.user_id = p_actor
  WHERE a.organization_id = p_org AND a.id = p_action AND a.requested_by = p_actor
    AND a.action_name = 'createTask' AND a.idempotency_key LIKE 'outbox:%' AND a.status = 'pending'
  FOR UPDATE OF a;
  IF NOT FOUND THEN RETURN false; END IF;

  INSERT INTO public.tasks (id, organization_id, user_id, title, status)
  VALUES (reserved_id, p_org, p_actor, btrim(p_title), 'todo');
  UPDATE public.sxie_action_executions a SET status = 'succeeded', executed_at = clock_timestamp(),
    result_summary = jsonb_build_object('ok', true, 'data', jsonb_build_object('taskId', reserved_id))
  WHERE a.organization_id = p_org AND a.id = reserved_id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.sxie_complete_workflow_followup(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sxie_complete_workflow_followup(uuid, uuid, uuid, text) TO service_role;
NOTIFY pgrst, 'reload schema';

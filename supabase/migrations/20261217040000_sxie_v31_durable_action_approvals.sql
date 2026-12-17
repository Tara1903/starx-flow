ALTER TABLE public.sxie_action_executions
  ADD COLUMN approval_payload text,
  ADD COLUMN requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN approval_expires_at timestamptz,
  ADD COLUMN reviewed_at timestamptz,
  ADD COLUMN dispatch_started_at timestamptz,
  ADD COLUMN reconciliation_due_at timestamptz,
  ADD COLUMN reconciled_at timestamptz,
  ADD COLUMN reconciled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN reconciliation_reference text,
  ADD CONSTRAINT sxie_approval_ciphertext CHECK (
    approval_payload IS NULL OR (
      approval_payload LIKE 'enc:v1:%' AND length(approval_payload) <= 33000
      AND status = 'awaiting_approval' AND approval_expires_at IS NOT NULL
    )
  );

CREATE INDEX sxie_approval_expiry_idx ON public.sxie_action_executions (approval_expires_at)
  WHERE status = 'awaiting_approval' AND approval_payload IS NOT NULL;
CREATE INDEX sxie_dispatch_reconcile_idx ON public.sxie_action_executions (reconciliation_due_at)
  WHERE status IN ('pending', 'approved') AND reconciliation_due_at IS NOT NULL;

CREATE FUNCTION public.sxie_claim_action_approval(
  p_org uuid, p_action uuid, p_plan uuid, p_reviewer uuid,
  p_decision text, p_expected_payload text
) RETURNS boolean
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  affected integer;
BEGIN
  IF p_decision NOT IN ('approved', 'rejected') OR p_decision IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.sxie_action_executions a SET
    status = p_decision,
    approval_status = p_decision,
    approved_by = p_reviewer,
    reviewed_at = clock_timestamp(),
    approval_payload = NULL,
    dispatch_started_at = CASE WHEN p_decision = 'approved' THEN clock_timestamp() END,
    reconciliation_due_at = CASE WHEN p_decision = 'approved' THEN clock_timestamp() + interval '15 minutes' END,
    result_summary = jsonb_build_object('code', CASE WHEN p_decision = 'approved'
      THEN 'DISPATCH_RESERVED' ELSE 'APPROVAL_REJECTED' END)
  WHERE a.organization_id = p_org AND a.id = p_action
    AND a.plan_id IS NOT DISTINCT FROM p_plan
    AND a.status = 'awaiting_approval'
    AND EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = p_org AND m.user_id = p_reviewer AND m.role IN ('admin', 'owner')
    )
    AND (
      p_decision = 'rejected' OR (
        a.approval_payload = p_expected_payload AND a.approval_expires_at > clock_timestamp()
        AND EXISTS (
          SELECT 1 FROM public.organization_members m
          WHERE m.organization_id = p_org AND m.user_id = a.requested_by
        )
        AND (a.plan_id IS NULL OR EXISTS (
          SELECT 1 FROM public.sxie_execution_plans p
          WHERE p.organization_id = p_org AND p.id = a.plan_id AND p.status IN ('pending', 'running', 'awaiting_approval')
        ))
      )
    );
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected = 1;
END;
$$;

CREATE FUNCTION public.sxie_reconcile_action_receipt(
  p_org uuid, p_action uuid, p_reviewer uuid, p_outcome text, p_reference text
) RETURNS boolean
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  affected integer;
BEGIN
  IF p_outcome IS NULL OR p_outcome NOT IN ('succeeded', 'failed')
    OR p_reference IS NULL OR p_reference !~ '^[a-zA-Z0-9][a-zA-Z0-9:_./-]{2,119}$' THEN
    RETURN false;
  END IF;

  UPDATE public.sxie_action_executions a SET
    status = p_outcome,
    reconciled_by = p_reviewer,
    reconciled_at = clock_timestamp(),
    reconciliation_reference = p_reference,
    result_summary = jsonb_build_object('code', 'OPERATOR_RECONCILED')
  WHERE a.organization_id = p_org AND a.id = p_action AND a.status = 'uncertain'
    AND EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = p_org AND m.user_id = p_reviewer AND m.role IN ('admin', 'owner')
    );
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected = 1;
END;
$$;

CREATE FUNCTION public.sxie_sweep_action_receipts(p_org uuid, p_limit integer DEFAULT 50)
RETURNS integer
LANGUAGE sql
SET search_path = ''
AS $$
  WITH due AS (
    SELECT a.id, a.status FROM public.sxie_action_executions a
    WHERE a.organization_id = p_org AND (
      (a.status = 'awaiting_approval' AND a.approval_expires_at <= clock_timestamp())
      OR (a.status IN ('pending', 'approved') AND a.reconciliation_due_at <= clock_timestamp())
    )
    ORDER BY coalesce(a.approval_expires_at, a.reconciliation_due_at), a.id
    FOR UPDATE SKIP LOCKED LIMIT least(250, greatest(1, coalesce(p_limit, 50)))
  ), settled AS (
    UPDATE public.sxie_action_executions a SET
      status = CASE WHEN due.status = 'awaiting_approval' THEN 'rejected' ELSE 'uncertain' END,
      approval_status = CASE WHEN due.status = 'awaiting_approval' THEN 'rejected' ELSE a.approval_status END,
      approval_payload = NULL,
      result_summary = jsonb_build_object('code', CASE WHEN due.status = 'awaiting_approval'
        THEN 'APPROVAL_EXPIRED' ELSE 'RECEIPT_DEADLINE_EXPIRED' END)
    FROM due WHERE a.organization_id = p_org AND a.id = due.id
    RETURNING a.id
  )
  SELECT count(*)::integer FROM settled
$$;

REVOKE ALL ON FUNCTION public.sxie_claim_action_approval(uuid, uuid, uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sxie_reconcile_action_receipt(uuid, uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sxie_sweep_action_receipts(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sxie_claim_action_approval(uuid, uuid, uuid, uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.sxie_reconcile_action_receipt(uuid, uuid, uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.sxie_sweep_action_receipts(uuid, integer) TO service_role;
NOTIFY pgrst, 'reload schema';

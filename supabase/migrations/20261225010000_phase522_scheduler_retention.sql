-- Keep the Phase 5.1 RPCs available for rollback. Only completed work is eligible.
-- pg_cron documents deletion of old job_run_details as its retention mechanism.
CREATE OR REPLACE FUNCTION public.phase522_prune_scheduler_batch(p_include_receipts boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cron integer := 0;
  v_receipts integer := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtextextended('starx_scheduler_retention', 0)) THEN
    RETURN jsonb_build_object('busy', true, 'cronDeleted', 0, 'receiptsDeleted', 0);
  END IF;

  WITH eligible AS (
    SELECT runid FROM cron.job_run_details
    WHERE status = 'succeeded' AND end_time < statement_timestamp() - interval '7 days'
    ORDER BY end_time, runid LIMIT 1000
  )
  DELETE FROM cron.job_run_details d USING eligible e
  WHERE d.runid = e.runid AND d.status = 'succeeded'
    AND d.end_time < statement_timestamp() - interval '7 days';
  GET DIAGNOSTICS v_cron = ROW_COUNT;

  IF p_include_receipts THEN
    WITH eligible AS (
      SELECT id FROM public.scheduler_dispatch_receipts
      WHERE outcome = 'completed' AND dispatched_at < statement_timestamp() - interval '14 days'
      ORDER BY dispatched_at, id LIMIT 1000
    )
    DELETE FROM public.scheduler_dispatch_receipts r USING eligible e
    WHERE r.id = e.id AND r.outcome = 'completed'
      AND r.dispatched_at < statement_timestamp() - interval '14 days';
    GET DIAGNOSTICS v_receipts = ROW_COUNT;
  END IF;
  RETURN jsonb_build_object('busy', false, 'cronDeleted', v_cron, 'receiptsDeleted', v_receipts);
END;
$$;

REVOKE ALL ON FUNCTION public.phase522_prune_scheduler_batch(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.phase522_prune_scheduler_batch(boolean) TO service_role;

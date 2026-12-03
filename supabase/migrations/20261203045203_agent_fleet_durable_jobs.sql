-- Extend the shared durable job queue for tenant-scoped AI Fleet executions.
ALTER TABLE public.receptionist_jobs DROP CONSTRAINT IF EXISTS receptionist_jobs_job_type_check;
ALTER TABLE public.receptionist_jobs ADD CONSTRAINT receptionist_jobs_job_type_check
  CHECK (job_type IN ('appointment_reminder','lead_followup','delivery_retry','delayed_notification','review_request','winback_followup','agent_execution'));

CREATE INDEX IF NOT EXISTS idx_receptionist_jobs_agent_execution
  ON public.receptionist_jobs (organization_id, scheduled_for)
  WHERE job_type = 'agent_execution' AND status IN ('pending','processing');

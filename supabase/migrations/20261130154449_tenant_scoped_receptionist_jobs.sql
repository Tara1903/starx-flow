-- The application validates staff membership before invoking the scoped worker.
-- Queue writes and worker functions belong to the server role.
DROP POLICY IF EXISTS receptionist_jobs_org_policy ON public.receptionist_jobs;

REVOKE ALL ON public.receptionist_jobs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.receptionist_jobs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.receptionist_jobs TO service_role;

CREATE POLICY receptionist_jobs_staff_read ON public.receptionist_jobs
    FOR SELECT TO authenticated
    USING (organization_id IN (SELECT public.auth_user_org_ids()));

CREATE POLICY receptionist_jobs_service_access ON public.receptionist_jobs
    FOR ALL TO service_role
    USING (true)
    WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_receptionist_jobs_tenant_polling
    ON public.receptionist_jobs (organization_id, scheduled_for, id)
    WHERE status IN ('pending', 'processing');

CREATE FUNCTION public.claim_receptionist_jobs(
    p_worker_id TEXT,
    p_batch_size INTEGER,
    p_lease_seconds INTEGER,
    p_organization_id UUID
)
RETURNS SETOF public.receptionist_jobs
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    WITH available_jobs AS (
        SELECT id
        FROM public.receptionist_jobs
        WHERE (p_organization_id IS NULL OR organization_id = p_organization_id)
          AND (
            (status = 'pending' AND scheduled_for <= clock_timestamp())
            OR (status = 'processing' AND claim_expires_at < clock_timestamp() AND attempts < max_attempts)
          )
        ORDER BY scheduled_for, id
        LIMIT p_batch_size
        FOR UPDATE SKIP LOCKED
    )
    UPDATE public.receptionist_jobs rj
    SET status = 'processing',
        worker_id = p_worker_id,
        attempts = rj.attempts + 1,
        claim_expires_at = clock_timestamp() + (p_lease_seconds * INTERVAL '1 second'),
        updated_at = clock_timestamp()
    FROM available_jobs aj
    WHERE rj.id = aj.id
    RETURNING rj.*;
$$;

-- Preserve the existing scheduler contract for infrastructure workers.
CREATE OR REPLACE FUNCTION public.claim_receptionist_jobs(
    p_worker_id TEXT,
    p_batch_size INTEGER DEFAULT 1,
    p_lease_seconds INTEGER DEFAULT 60
)
RETURNS SETOF public.receptionist_jobs
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT *
    FROM public.claim_receptionist_jobs(p_worker_id, p_batch_size, p_lease_seconds, NULL::uuid);
$$;

REVOKE ALL ON FUNCTION public.claim_receptionist_jobs(TEXT, INTEGER, INTEGER, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_receptionist_jobs(TEXT, INTEGER, INTEGER, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.claim_receptionist_jobs(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_receptionist_jobs(TEXT, INTEGER, INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.complete_receptionist_job(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fail_receptionist_job(UUID, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_receptionist_job(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_receptionist_job(UUID, TEXT, TEXT, INTEGER) TO service_role;

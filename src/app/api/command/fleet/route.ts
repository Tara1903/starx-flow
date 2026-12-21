import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Remediates F-01: queries canonical `public.receptionist_jobs` (job_type = 'agent_execution')
 * instead of nonexistent `ai_fleet_jobs` table.
 */
export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'fleet.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const { data, error } = await supabaseAdmin
    .from('receptionist_jobs')
    .select(
      'id, organization_id, target_id, job_type, status, attempts, max_attempts, fleet_trigger, fleet_outcome, last_error, created_at, updated_at'
    )
    .eq('job_type', 'agent_execution')
    .order('created_at', { ascending: false })
    .limit(80);

  if (error) {
    return commandOk(
      { jobs: [], statusCounts: {}, sourceTable: 'receptionist_jobs', unavailable: true },
      { correlationId: actor.correlationId, freshness: 'unavailable' }
    );
  }

  const statusCounts: Record<string, number> = {};
  for (const job of data || []) {
    const st = String(job.status || 'unknown');
    statusCounts[st] = (statusCounts[st] || 0) + 1;
  }

  return commandOk(
    { jobs: data || [], statusCounts, sourceTable: 'receptionist_jobs', unavailable: false },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === 'string' ? body.action.trim() : '';
  const jobId = typeof body?.jobId === 'string' ? body.jobId.trim() : '';

  if (action === 'cancel' || action === 'retry') {
    const auth = await verifyCommandPermission(req, 'fleet.execute', {
      stepUpScope: action === 'cancel' ? 'fleet.cancel' : undefined,
    });
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    if (!UUID_RE.test(jobId)) {
      return commandError(400, 'INVALID_JOB_ID', 'Valid jobId UUID required.', actor.correlationId);
    }

    const now = new Date().toISOString();
    const nextPatch =
      action === 'cancel'
        ? {
            status: 'cancelled',
            fleet_cancel_requested_at: now,
            fleet_cancel_requested_by: actor.userId,
            completed_at: now,
            updated_at: now,
          }
        : {
            status: 'pending',
            last_error: null,
            scheduled_for: now,
            updated_at: now,
          };

    const { data, error } = await supabaseAdmin
      .from('receptionist_jobs')
      .update(nextPatch)
      .eq('id', jobId)
      .eq('job_type', 'agent_execution')
      .select('id, status, updated_at')
      .maybeSingle();

    if (error || !data) {
      return commandError(
        error ? 500 : 404,
        'FLEET_UPDATE_FAILED',
        'Fleet job not found or update failed.',
        actor.correlationId
      );
    }

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: `fleet.job.${action}`,
      targetType: 'receptionist_job',
      targetId: jobId,
      outcome: 'succeeded',
      after: data,
      correlationId: actor.correlationId,
    });

    return commandOk({ job: data, sourceTable: 'receptionist_jobs' }, { correlationId: actor.correlationId });
  }

  return commandError(400, 'INVALID_ACTION', 'Supported actions: retry, cancel.', req.headers.get('x-correlation-id') || 'unknown');
}

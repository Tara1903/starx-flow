import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { getPlanById, normalizePlanId } from '@/lib/plans';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const PatchJobActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.enum(['cancel', 'retry', 'approve', 'reject']),
    executionId: z.string().uuid(),
  }),
  z.object({
    action: z.enum(['stop', 'clear_stop']),
    agentId: z.string().uuid().optional(),
  }),
]);

function mapDisplayStatus(job: any) {
  if (job.status === 'pending' && job.fleet_approval_status === 'pending') {
    if (job.fleet_approval_expires_at && Date.parse(job.fleet_approval_expires_at) <= Date.now()) {
      return 'expired' as const;
    }
    return 'waiting_for_approval' as const;
  }
  if (job.status === 'processing' && job.fleet_cancel_requested_at) {
    return 'cancellation_requested' as const;
  }
  if (job.status === 'processing') return 'running' as const;
  if (job.status === 'failed') {
    return job.fleet_outcome === 'timed_out' ? ('timed_out' as const) : ('failed' as const);
  }
  if (job.status === 'cancelled') return 'cancelled' as const;
  if (job.status === 'completed') return 'completed' as const;
  if (job.status === 'pending' && Number(job.attempts || 0) > 0) return 'retry_scheduled' as const;
  return Date.parse(job.scheduled_for) > Date.now() ? ('scheduled' as const) : ('queued' as const);
}

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    if (!isSupabaseAdminConfigured) {
      return apiErrorResponse(503, 'FLEET_UNAVAILABLE', 'Fleet queue unavailable.');
    }

    const orgId =
      (await lookupExistingOrganizationId(auth.session.user.id, auth.session.organizationId)) ||
      auth.session.organizationId;

    if (!isValidUuid(orgId)) {
      return apiErrorResponse(403, 'FORBIDDEN', 'Workspace scope is invalid.');
    }

    const { searchParams } = new URL(req.url);
    const agentIdFilter = searchParams.get('agentId')?.trim() || '';
    const executionIdFilter = searchParams.get('executionId')?.trim() || '';

    if (agentIdFilter && !isValidUuid(agentIdFilter)) {
      return apiErrorResponse(422, 'VALIDATION_ERROR', 'Invalid agentId parameter.');
    }
    if (executionIdFilter && !isValidUuid(executionIdFilter)) {
      return apiErrorResponse(422, 'VALIDATION_ERROR', 'Invalid executionId parameter.');
    }

    const canManage = auth.session.role === 'owner' || auth.session.role === 'admin';

    let jobsQuery = supabaseAdmin
      .from('receptionist_jobs')
      .select(
        'id,target_id,status,scheduled_for,attempts,max_attempts,last_error,created_at,updated_at,completed_at,payload,fleet_trigger,fleet_scheduled_for,fleet_started_at,fleet_cancel_requested_at,fleet_retry_of,fleet_outcome,fleet_result,fleet_attempt_history,fleet_approval_status,fleet_approval_expires_at'
      )
      .eq('organization_id', orgId)
      .eq('job_type', 'agent_execution');

    if (agentIdFilter) {
      jobsQuery = jobsQuery.eq('target_id', agentIdFilter);
    }
    if (executionIdFilter) {
      jobsQuery = jobsQuery.eq('id', executionIdFilter);
    }

    const [{ data, error }, { data: orgRow }, { data: activeStops }, { data: traces }] =
      await Promise.all([
        jobsQuery.order('created_at', { ascending: false }).limit(executionIdFilter ? 1 : 50),
        supabaseAdmin.from('organizations').select('settings').eq('id', orgId).maybeSingle(),
        supabaseAdmin
          .from('fleet_emergency_stops')
          .select('scope')
          .eq('organization_id', orgId)
          .is('cleared_at', null),
        supabaseAdmin
          .from('ai_intelligence_traces')
          .select(
            'id,agent_id,provider,model,tool_names_used,latency_ms,estimated_cost_usd,execution_mode,status,metadata,created_at'
          )
          .eq('organization_id', orgId)
          .order('created_at', { ascending: false })
          .limit(60),
      ]);

    if (error) throw error;

    const traceByJobId = new Map<string, any>();
    for (const tr of traces || []) {
      const durableId = tr?.metadata?.durableJobId;
      if (typeof durableId === 'string' && durableId) {
        traceByJobId.set(durableId, tr);
      }
    }

    const settings = (orgRow?.settings || {}) as Record<string, unknown>;
    const activeStopScopes = new Set((activeStops || []).map((s: any) => String(s.scope)));
    const workspaceStopped =
      settings.aiFleetStopped === true || activeStopScopes.has('workspace');

    const jobs = (data || []).map((job: any) => {
      const trace = traceByJobId.get(job.id);
      const fleetRes =
        job.fleet_result && typeof job.fleet_result === 'object' ? job.fleet_result : null;
      const displayStatus = mapDisplayStatus(job);
      const durationMs =
        typeof fleetRes?.latencyMs === 'number'
          ? fleetRes.latencyMs
          : typeof trace?.latency_ms === 'number'
            ? trace.latency_ms
            : job.completed_at && job.fleet_started_at
              ? Math.max(0, Date.parse(job.completed_at) - Date.parse(job.fleet_started_at))
              : null;

      const rawTools = Array.isArray(fleetRes?.toolOutcomes)
        ? fleetRes.toolOutcomes.map((t: any) => ({
            tool: String(t?.tool || 'tool'),
            success: t?.outcome === 'succeeded' || t?.success === true,
          }))
        : Array.isArray(trace?.tool_names_used)
          ? trace.tool_names_used.map((t: string) => ({ tool: t, success: true }))
          : [];

      const replyRaw =
        fleetRes?.replyText ||
        fleetRes?.reply ||
        trace?.metadata?.replyText ||
        null;

      const canCancel =
        canManage && (job.status === 'pending' || job.status === 'processing');
      const canRetry =
        canManage &&
        job.status === 'failed' &&
        !job.fleet_retry_of &&
        (job.fleet_outcome === 'retry' ||
          job.fleet_outcome === 'timed_out' ||
          !job.fleet_outcome);
      const canApprove =
        canManage &&
        job.status === 'pending' &&
        job.fleet_approval_status === 'pending' &&
        (!job.fleet_approval_expires_at ||
          Date.parse(job.fleet_approval_expires_at) > Date.now());

      return {
        id: job.id,
        target_id: job.target_id,
        status: job.status,
        display_status: displayStatus,
        scheduled_for: job.scheduled_for,
        started_at: job.fleet_started_at || null,
        completed_at: job.completed_at || null,
        cancellation_requested_at: job.fleet_cancel_requested_at || null,
        approval_status: job.fleet_approval_status || null,
        approval_expires_at: job.fleet_approval_expires_at || null,
        duration_ms: durationMs,
        attempts: job.attempts,
        max_attempts: job.max_attempts,
        last_error: job.last_error || null,
        trigger: job.fleet_trigger || 'manual',
        provider: fleetRes?.provider || trace?.provider || null,
        model: fleetRes?.model || trace?.model || null,
        estimated_cost_usd:
          typeof trace?.estimated_cost_usd === 'number' ? trace.estimated_cost_usd : null,
        execution_mode:
          trace?.execution_mode ||
          (displayStatus === 'waiting_for_approval'
            ? 'proposed'
            : displayStatus === 'failed' || displayStatus === 'timed_out'
              ? 'failed'
              : 'live'),
        reply: executionIdFilter && typeof replyRaw === 'string' ? replyRaw.slice(0, 4000) : null,
        payload: { message: String(job.payload?.message || '').slice(0, 500) },
        tool_executions: rawTools,
        attemptHistory: Array.isArray(job.fleet_attempt_history) ? job.fleet_attempt_history : [],
        canCancel,
        canRetry,
        canApprove,
      };
    });

    return NextResponse.json(
      {
        jobs,
        canManage,
        workspaceStopped,
        overview: {
          queued: jobs.filter((j) => j.display_status === 'queued').length,
          scheduled: jobs.filter((j) => j.display_status === 'scheduled').length,
          running: jobs.filter(
            (j) =>
              j.display_status === 'running' ||
              j.display_status === 'cancellation_requested'
          ).length,
          completed: jobs.filter((j) => j.display_status === 'completed').length,
          failed: jobs.filter(
            (j) =>
              j.display_status === 'failed' ||
              j.display_status === 'timed_out'
          ).length,
          pendingApprovals: jobs.filter(
            (j) => j.display_status === 'waiting_for_approval'
          ).length,
        },
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    return internalErrorResponse(error, 'Could not load Fleet execution jobs');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    if (!isSupabaseAdminConfigured) {
      return apiErrorResponse(503, 'FLEET_UNAVAILABLE', 'Fleet queue unavailable.');
    }

    const canManage = auth.session.role === 'owner' || auth.session.role === 'admin';
    if (!canManage) {
      return apiErrorResponse(
        403,
        'FORBIDDEN',
        'Workspace owners and administrators manage Fleet executions.'
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = PatchJobActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid Fleet control payload');
    }

    const orgId =
      (await lookupExistingOrganizationId(auth.session.user.id, auth.session.organizationId)) ||
      auth.session.organizationId;

    if (!isValidUuid(orgId) || !isValidUuid(auth.session.user.id)) {
      return apiErrorResponse(403, 'FORBIDDEN', 'Workspace scope is invalid.');
    }

    const payload = parsed.data;

    if (payload.action === 'retry') {
      const { data: prior } = await supabaseAdmin
        .from('receptionist_jobs')
        .select('id,target_id,status,payload,fleet_outcome,fleet_retry_of')
        .eq('id', payload.executionId)
        .eq('organization_id', orgId)
        .eq('job_type', 'agent_execution')
        .maybeSingle();

      if (!prior) {
        return apiErrorResponse(404, 'NOT_FOUND', 'Execution job not found.');
      }
      if (prior.status !== 'failed' || prior.fleet_retry_of) {
        return apiErrorResponse(409, 'INVALID_STATE', 'Only unretried failed executions can be retried.');
      }

      const { data: orgRow } = await supabaseAdmin
        .from('organizations')
        .select('plan')
        .eq('id', orgId)
        .maybeSingle();
      const planId = normalizePlanId(orgRow?.plan);
      const plan = getPlanById(planId);
      const usePriorRetry =
        prior.fleet_outcome === 'retry' || prior.fleet_outcome === 'timed_out';

      const { data: rpcRes, error: rpcErr } = await supabaseAdmin.rpc('enqueue_fleet_execution', {
        p_organization_id: orgId,
        p_agent_id: prior.target_id,
        p_actor_id: auth.session.user.id,
        p_message: String(prior.payload?.message || 'Retry Fleet execution'),
        p_scheduled_for: new Date().toISOString(),
        p_idempotency_key: usePriorRetry ? null : `retry-${prior.id}`.slice(0, 64),
        p_expected_plan: orgRow?.plan || 'trial',
        p_workflow_limit: plan.limits.workflow_executions,
        p_occurrence: null,
        p_retry_of: usePriorRetry ? prior.id : null,
      });

      if (rpcErr) throw rpcErr;
      const code = (rpcRes as any)?.code || 'invalid';
      if (code !== 'queued' && code !== 'duplicate') {
        return apiErrorResponse(409, 'RETRY_REJECTED', `Retry rejected: ${code}`);
      }
      return NextResponse.json({ success: true, result: rpcRes });
    }

    const { data: outcome, error: controlErr } = await supabaseAdmin.rpc(
      'control_fleet_execution',
      {
        p_organization_id: orgId,
        p_actor_id: auth.session.user.id,
        p_action: payload.action,
        p_agent_id: 'agentId' in payload && payload.agentId ? payload.agentId : null,
        p_job_id: 'executionId' in payload ? payload.executionId : null,
      }
    );

    if (controlErr) throw controlErr;

    if (
      (payload.action === 'stop' || payload.action === 'clear_stop') &&
      !payload.agentId &&
      outcome === 'ok'
    ) {
      const { data: orgRow } = await supabaseAdmin
        .from('organizations')
        .select('settings')
        .eq('id', orgId)
        .maybeSingle();
      const nextSettings = {
        ...((orgRow?.settings || {}) as Record<string, unknown>),
        aiFleetStopped: payload.action === 'stop',
      };
      await supabaseAdmin
        .from('organizations')
        .update({ settings: nextSettings, updated_at: new Date().toISOString() })
        .eq('id', orgId);
    }

    if (outcome !== 'ok') {
      const statusMap: Record<string, number> = {
        forbidden: 403,
        not_found: 404,
        expired: 409,
        stopped: 409,
        invalid_state: 409,
        invalid: 400,
      };
      return apiErrorResponse(
        statusMap[String(outcome)] || 409,
        'FLEET_CONTROL_REJECTED',
        `Execution update rejected (${String(outcome)}).`
      );
    }

    return NextResponse.json({ success: true, outcome });
  } catch (error) {
    return internalErrorResponse(error, 'Failed to update Fleet execution');
  }
}

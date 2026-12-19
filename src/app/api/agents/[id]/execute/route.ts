import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { FleetEnqueueError, ReceptionistJobScheduler } from '@/lib/jobs/receptionistJobScheduler';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const ExecuteSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  scheduledFor: z.iso.datetime({ offset: true }).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
}).strict();

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    const entCheck = await enforceEntitlement({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      category: 'ai_requests_per_min',
      requiredFeature: 'ai_workforce',
      requireWriteAccess: true,
      requireConfirmedRead: true,
    });
    if (!entCheck.allowed) return entCheck.response;
    if (!isSupabaseAdminConfigured) return apiErrorResponse(503, 'FLEET_UNAVAILABLE', 'Durable Fleet execution is unavailable.');
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) return apiErrorResponse(400, 'INVALID_ID', 'Invalid agent identifier.');
    const parsed = ExecuteSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return zodValidationError(parsed.error, 'Invalid Fleet execution request');
    const { data: agent, error } = await supabaseAdmin.from('agents').select('id,is_active')
      .eq('id', id).eq('organization_id', auth.session.organizationId).maybeSingle();
    if (error) throw error;
    if (!agent) return apiErrorResponse(404, 'AGENT_NOT_FOUND', 'Agent not found in selected workspace.');
    if (!agent.is_active) return apiErrorResponse(409, 'AGENT_INACTIVE', 'Activate this agent before scheduling execution.');
    const scheduledFor = parsed.data.scheduledFor ? new Date(parsed.data.scheduledFor) : new Date();
    if (scheduledFor.getTime() < Date.now() - 60_000) return apiErrorResponse(422, 'INVALID_SCHEDULE', 'Scheduled time must be in the future.');
    const { job, duplicate } = await ReceptionistJobScheduler.scheduleAgentExecution({
      organizationId: auth.session.organizationId, agentId: id, requestedBy: auth.session.user.id,
      message: parsed.data.message, scheduledFor, idempotencyKey: parsed.data.idempotencyKey,
    });
    return NextResponse.json({ success: true, job: { id: job.id, status: job.status, scheduledFor: job.scheduledFor }, duplicate: Boolean(duplicate) }, { status: duplicate ? 200 : 202 });
  } catch (error) {
    if (error instanceof FleetEnqueueError) return apiErrorResponse(error.status, error.code.toUpperCase(), error.message);
    return internalErrorResponse(error, 'Could not schedule Fleet execution');
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { queueAndroidAlert } from '@/lib/mobile/androidPushDelivery';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';

const PatchTask = z.object({
  status: z.enum(['todo', 'in_progress', 'completed']).optional(),
  assigneeId: z.uuid().nullable().optional(),
}).strict().refine(value => value.status !== undefined || value.assigneeId !== undefined);

async function loadScopedTask(req: NextRequest, id: string) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) return { response: apiErrorResponse(auth.status, 'TASK_ACCESS_DENIED', auth.error) };
  if (!isSupabaseAdminConfigured) return { response: apiErrorResponse(503, 'TASKS_UNAVAILABLE', 'Task storage is unavailable.') };
  const isWorkspace = auth.session.memberships?.some(m => m.organization_id === auth.session.organizationId) ?? false;
  const query = supabaseAdmin.from('tasks').select('id, user_id, organization_id, assignee_id').eq('id', id);
  const { data, error } = await (isWorkspace
    ? query.eq('organization_id', auth.session.organizationId)
    : query.is('organization_id', null).eq('user_id', auth.session.user.id)).maybeSingle();
  if (error) return { response: internalErrorResponse(error, 'Could not load task') };
  if (!data) return { response: apiErrorResponse(404, 'TASK_NOT_FOUND', 'Task not found in this workspace.') };
  return { auth: auth.session, task: data, isWorkspace };
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return apiErrorResponse(422, 'TASK_ID_INVALID', 'Invalid task id.');
  const scoped = await loadScopedTask(req, id);
  if (scoped.response) return scoped.response;
  const restrictedDenial = await guardRestrictedSalesAccess(req, scoped.auth!, 'routine_crm');
  if (restrictedDenial) return restrictedDenial;
  const parsed = PatchTask.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return zodValidationError(parsed.error, 'Invalid task update');
  const { auth, task, isWorkspace } = scoped;
  if (!auth || !task) return apiErrorResponse(503, 'TASKS_UNAVAILABLE', 'Task storage is unavailable.');
  const entitlement = await enforceEntitlement({ organizationId: auth.organizationId, userId: auth.user.id,
    category: 'api_requests_per_min', requireWriteAccess: true, requireConfirmedRead: isWorkspace });
  if (!entitlement.allowed) return entitlement.response;
  const canManage = auth.role !== 'agent' || task.user_id === auth.user.id || task.assignee_id === auth.user.id;
  if (!canManage) return apiErrorResponse(403, 'TASK_ACCESS_DENIED', 'This task is assigned to another staff member.');
  if (parsed.data.assigneeId !== undefined) {
    if (!isWorkspace || auth.role === 'agent') return apiErrorResponse(403, 'TASK_ACCESS_DENIED', 'Only a workspace manager can reassign tasks.');
    if (parsed.data.assigneeId) {
      const { data: member, error } = await supabaseAdmin.from('organization_members')
        .select('user_id').eq('organization_id', auth.organizationId).eq('user_id', parsed.data.assigneeId).maybeSingle();
      if (error) return internalErrorResponse(error, 'Could not verify task assignee');
      if (!member) return apiErrorResponse(422, 'TASK_ASSIGNEE_INVALID', 'Assignee is not in this workspace.');
    }
  }
  const query = supabaseAdmin.from('tasks').update({
    ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
    ...(parsed.data.assigneeId !== undefined ? { assignee_id: parsed.data.assigneeId } : {}),
    updated_at: new Date().toISOString(),
  }).eq('id', id);
  const { data, error } = await (isWorkspace
    ? query.eq('organization_id', auth.organizationId)
    : query.is('organization_id', null).eq('user_id', auth.user.id))
    .select('*').maybeSingle();
  if (error) return internalErrorResponse(error, 'Could not update task');
  if (!data) return apiErrorResponse(404, 'TASK_NOT_FOUND', 'Task not found in this workspace.');
  if (isWorkspace && parsed.data.assigneeId && parsed.data.assigneeId !== task.assignee_id) {
    await queueAndroidAlert({
      organizationId: auth.organizationId,
      entityId: id,
      eventId: `${id}:${parsed.data.assigneeId}`,
      eventType: 'task_assigned',
      targetUserId: parsed.data.assigneeId,
    }).catch(() => {});
  }
  return NextResponse.json({ task: data }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return apiErrorResponse(422, 'TASK_ID_INVALID', 'Invalid task id.');
  const scoped = await loadScopedTask(req, id);
  if (scoped.response) return scoped.response;
  const restrictedDenial = await guardRestrictedSalesAccess(req, scoped.auth!, 'destructive_crm');
  if (restrictedDenial) return restrictedDenial;
  const { auth, task, isWorkspace } = scoped;
  if (!auth || !task) return apiErrorResponse(503, 'TASKS_UNAVAILABLE', 'Task storage is unavailable.');
  const entitlement = await enforceEntitlement({ organizationId: auth.organizationId, userId: auth.user.id,
    category: 'api_requests_per_min', requireWriteAccess: true, requireConfirmedRead: isWorkspace });
  if (!entitlement.allowed) return entitlement.response;
  if (auth.role === 'agent' && task.user_id !== auth.user.id) {
    return apiErrorResponse(403, 'TASK_ACCESS_DENIED', 'Only the creator or a workspace manager can delete this task.');
  }
  const query = supabaseAdmin.from('tasks').delete().eq('id', id);
  const { data, error } = await (isWorkspace
    ? query.eq('organization_id', auth.organizationId)
    : query.is('organization_id', null).eq('user_id', auth.user.id)).select('id').maybeSingle();
  if (error) return internalErrorResponse(error, 'Could not delete task');
  if (!data) return apiErrorResponse(404, 'TASK_NOT_FOUND', 'Task not found in this workspace.');
  return NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'private, no-store' } });
}

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { queueAndroidAlert } from '@/lib/mobile/androidPushDelivery';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';

const CreateTask = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().max(4000).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  dueDate: z.iso.datetime({ offset: true }).nullable().optional(),
  assigneeId: z.uuid().nullable().optional(),
  leadId: z.uuid().nullable().optional(),
  dealId: z.uuid().nullable().optional(),
}).strict();

const noStore = { 'Cache-Control': 'private, no-store' };

export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) return apiErrorResponse(auth.status, 'TASK_ACCESS_DENIED', auth.error);
  const salesGuard = await guardRestrictedSalesAccess(req, auth.session, 'routine_crm');
  if (salesGuard) return salesGuard;
  if (!isSupabaseAdminConfigured) return apiErrorResponse(503, 'TASKS_UNAVAILABLE', 'Task storage is unavailable.');

  const { organizationId, user } = auth.session;
  const entCheck = await enforceEntitlement({
    organizationId,
    userId: user.id,
    category: 'api_requests_per_min',
    requireWriteAccess: false,
  });
  if (!entCheck.allowed) return entCheck.response;
  const isWorkspace = auth.session.memberships?.some(m => m.organization_id === organizationId) ?? false;
  const pageResult = z.coerce.number().int().min(1).max(10000).safeParse(req.nextUrl.searchParams.get('page') ?? '1');
  if (!pageResult.success) return apiErrorResponse(422, 'TASK_PAGE_INVALID', 'Invalid task page.');
  const page = pageResult.data;
  const pageSize = 100;
  const query = supabaseAdmin.from('tasks').select('*', { count: 'exact' });
  const { data, error, count } = await (isWorkspace
    ? query.eq('organization_id', organizationId)
    : query.is('organization_id', null).eq('user_id', user.id))
    .order('created_at', { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (error) return internalErrorResponse(error, 'Could not load tasks');
  const leadIds = [...new Set((data ?? []).map(task => task.lead_id).filter((id): id is string => typeof id === 'string'))];
  let leadNames = new Map<string, string>();
  if (leadIds.length > 0) {
    const leadQuery = supabaseAdmin.from('leads').select('id, name').in('id', leadIds);
    const { data: leads, error: leadError } = await (isWorkspace
      ? leadQuery.eq('organization_id', organizationId)
      : leadQuery.is('organization_id', null).eq('user_id', user.id));
    if (leadError) return internalErrorResponse(leadError, 'Could not load linked task customers');
    leadNames = new Map((leads ?? []).map(lead => [lead.id, lead.name]));
  }
  return NextResponse.json({
    tasks: (data ?? []).map(task => ({ ...task, customer_name: task.lead_id ? leadNames.get(task.lead_id) ?? null : null })),
    organizationId, total: count ?? 0,
    nextPage: page * pageSize < (count ?? 0) ? page + 1 : null,
  }, { headers: noStore });
}

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) return apiErrorResponse(auth.status, 'TASK_ACCESS_DENIED', auth.error);
  const salesGuard = await guardRestrictedSalesAccess(req, auth.session, 'routine_crm');
  if (salesGuard) return salesGuard;
  if (!isSupabaseAdminConfigured) return apiErrorResponse(503, 'TASKS_UNAVAILABLE', 'Task storage is unavailable.');
  const parsed = CreateTask.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return zodValidationError(parsed.error, 'Invalid task');

  const { organizationId, user } = auth.session;
  const isWorkspace = auth.session.memberships?.some(m => m.organization_id === organizationId) ?? false;
  const entCheck = await enforceEntitlement({
    organizationId,
    userId: user.id,
    category: 'api_requests_per_min',
    requireWriteAccess: true,
    requireConfirmedRead: isWorkspace,
  });
  if (!entCheck.allowed) return entCheck.response;
  const { assigneeId, leadId, dealId, dueDate, ...fields } = parsed.data;
  if (!isWorkspace && (assigneeId || leadId || dealId)) {
    return apiErrorResponse(422, 'TASK_SCOPE_INVALID', 'A workspace is required for assigned or linked tasks.');
  }
  if (assigneeId && auth.session.role === 'agent' && assigneeId !== user.id) {
    return apiErrorResponse(403, 'TASK_ACCESS_DENIED', 'Only a workspace manager can assign tasks to another staff member.');
  }
  if (isWorkspace && assigneeId) {
    const { data: member, error } = await supabaseAdmin.from('organization_members')
      .select('user_id').eq('organization_id', organizationId).eq('user_id', assigneeId).maybeSingle();
    if (error) return internalErrorResponse(error, 'Could not verify task assignee');
    if (!member) return apiErrorResponse(422, 'TASK_ASSIGNEE_INVALID', 'Assignee is not in this workspace.');
  }
  if (isWorkspace && leadId) {
    const { data: lead, error } = await supabaseAdmin.from('leads')
      .select('id').eq('id', leadId).eq('organization_id', organizationId).maybeSingle();
    if (error) return internalErrorResponse(error, 'Could not verify task customer');
    if (!lead) return apiErrorResponse(422, 'TASK_LEAD_INVALID', 'Customer is not in this workspace.');
  }
  if (isWorkspace && dealId) {
    const { data: deal, error } = await supabaseAdmin.from('crm_deals')
      .select('id, lead_id').eq('id', dealId).eq('organization_id', organizationId).maybeSingle();
    if (error) return internalErrorResponse(error, 'Could not verify task deal');
    if (!deal) return apiErrorResponse(422, 'TASK_DEAL_INVALID', 'Deal is not in this workspace.');
    if (leadId && deal.lead_id !== leadId) {
      return apiErrorResponse(422, 'TASK_LINK_INVALID', 'Deal does not belong to this customer.');
    }
  }

  const { data, error } = await supabaseAdmin.from('tasks').insert({
    ...fields,
    user_id: user.id,
    organization_id: isWorkspace ? organizationId : null,
    assignee_id: assigneeId ?? null,
    lead_id: leadId ?? null,
    deal_id: dealId ?? null,
    due_date: dueDate ?? null,
    status: 'todo',
  }).select('*').single();
  if (error) return internalErrorResponse(error, 'Could not create task');
  if (isWorkspace && assigneeId && data?.id) {
    await queueAndroidAlert({
      organizationId,
      entityId: data.id,
      eventId: `${data.id}:${assigneeId}`,
      eventType: 'task_assigned',
      targetUserId: assigneeId,
    }).catch(() => {});
  }
  return NextResponse.json({ task: data }, { status: 201, headers: noStore });
}

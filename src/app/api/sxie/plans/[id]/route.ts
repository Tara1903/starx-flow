import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { parseJsonBody, resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { PlanningEngine } from '@/lib/sxie/runtime/planningEngine';
import { ActionRegistry } from '@/lib/sxie/runtime/actionRegistry';

const PlanControlSchema = z
  .object({
    operation: z.enum(['cancel', 'approve_action', 'reject_action']),
    actionId: z.string().uuid().optional(),
    reason: z.string().trim().max(300).optional(),
  })
  .strict();

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const correlationId = resolveCorrelationId(req);
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return sxieError(
      auth.status,
      auth.status === 401 ? 'UNAUTHORIZED' : 'WORKSPACE_FORBIDDEN',
      auth.error,
      correlationId
    );
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return sxieError(400, 'INVALID_PLAN_ID', 'Invalid execution plan identifier.', correlationId);
  }

  const { user, organizationId, memberships } = auth.session;
  if (!isValidUuid(organizationId) || !memberships?.some((m) => m.organization_id === organizationId)) {
    return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Active workspace membership required.', correlationId);
  }

  const body = await parseJsonBody(req, PlanControlSchema, correlationId);
  if (!body.ok) return body.response;

  const entitlement = await enforceEntitlement({
    organizationId,
    userId: user.id,
    category: 'db_writes_per_min',
    requireWriteAccess: true,
  });
  if (!entitlement.allowed) return entitlement.response;

  if (body.data.operation === 'cancel') {
    const cancelled = await PlanningEngine.cancelPlan(organizationId, id, body.data.reason);
    if (!cancelled) {
      return sxieError(404, 'PLAN_NOT_FOUND', 'Execution plan not found in selected workspace.', correlationId);
    }
    return sxieJson({ success: true, plan: cancelled }, { correlationId });
  }

  if (!body.data.actionId) {
    return sxieError(400, 'ACTION_ID_REQUIRED', 'actionId is required to review a pending action.', correlationId);
  }

  const decision = body.data.operation === 'approve_action' ? 'approved' : 'rejected';
  const action = await ActionRegistry.reviewPendingAction({
    organizationId,
    actionId: body.data.actionId,
    planId: id,
    reviewerUserId: user.id,
    decision,
  });
  if (!action) {
    return sxieError(404, 'ACTION_NOT_FOUND', 'Pending action not found in selected workspace.', correlationId);
  }

  return sxieJson({ success: true, action }, { correlationId });
}

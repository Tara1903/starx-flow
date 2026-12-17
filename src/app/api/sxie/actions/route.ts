import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { parseJsonBody, resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { ActionRegistry } from '@/lib/sxie/runtime/actionRegistry';
import { unsealApprovalSnapshot } from '@/lib/sxie/runtime/approvalSnapshot';

const requestSchema = z.discriminatedUnion('operation', [
  z.strictObject({ operation: z.enum(['approve', 'reject']), actionId: z.uuid() }),
  z.strictObject({
    operation: z.literal('reconcile'),
    actionId: z.uuid(),
    outcome: z.enum(['succeeded', 'failed']),
    reference: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9:_./-]{2,119}$/),
  }),
]);

async function authorize(req: NextRequest) {
  const correlationId = resolveCorrelationId(req);
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) return { correlationId, response: sxieError(
    auth.status, auth.status === 401 ? 'UNAUTHORIZED' : 'WORKSPACE_FORBIDDEN', auth.error, correlationId,
  ) };
  const { organizationId, user, memberships } = auth.session;
  if (!memberships?.some(member => member.organization_id === organizationId)) {
    return { correlationId, response: sxieError(403, 'WORKSPACE_FORBIDDEN', 'Active workspace membership required.', correlationId) };
  }
  if (!isSupabaseAdminConfigured) {
    return { correlationId, response: sxieError(503, 'ACTION_LEDGER_UNAVAILABLE', 'The durable action ledger is unavailable.', correlationId) };
  }
  return { correlationId, organizationId, reviewerId: user.id };
}

export async function GET(req: NextRequest) {
  const auth = await authorize(req);
  if ('response' in auth && auth.response) return auth.response;
  const actionId = req.nextUrl.searchParams.get('actionId');
  if (actionId !== null) {
    if (!z.uuid().safeParse(actionId).success) return sxieError(400, 'INVALID_ACTION_ID', 'Invalid action identifier.', auth.correlationId);
    const { data: row, error } = await supabaseAdmin.from('sxie_action_executions')
      .select('action_name,approval_payload,approval_expires_at,requested_by,risk_tier')
      .eq('organization_id', auth.organizationId).eq('id', actionId)
      .eq('status', 'awaiting_approval').gt('approval_expires_at', new Date().toISOString()).maybeSingle();
    if (error) return sxieError(503, 'ACTION_LEDGER_UNAVAILABLE', 'The durable action ledger is unavailable.', auth.correlationId);
    const snapshot = unsealApprovalSnapshot(row?.approval_payload ?? null);
    if (!row || !snapshot || snapshot.organizationId !== auth.organizationId || snapshot.actionId !== actionId
      || snapshot.actionName !== row.action_name || snapshot.requestedBy !== row.requested_by) {
      return sxieError(404, 'ACTION_NOT_REVIEWABLE', 'An active approval could not be found.', auth.correlationId);
    }
    return sxieJson({ success: true, actionId, actionName: snapshot.actionName,
      risk: row.risk_tier, expiresAt: row.approval_expires_at, proposedParameters: snapshot.params },
    { correlationId: auth.correlationId });
  }
  const { data, error } = await supabaseAdmin.from('sxie_action_executions')
    .select('id,plan_id,action_name,risk_tier,status,approval_status,created_at,approval_expires_at,reconciliation_due_at')
    .eq('organization_id', auth.organizationId).in('status', ['awaiting_approval', 'uncertain'])
    .order('created_at', { ascending: false }).limit(50);
  if (error) return sxieError(503, 'ACTION_LEDGER_UNAVAILABLE', 'The durable action ledger is unavailable.', auth.correlationId);
  return sxieJson({ success: true, actions: data ?? [] }, { correlationId: auth.correlationId });
}

export async function POST(req: NextRequest) {
  const auth = await authorize(req);
  if ('response' in auth && auth.response) return auth.response;
  const { organizationId, reviewerId, correlationId } = auth;
  const body = await parseJsonBody(req, requestSchema, correlationId);
  if (!body.ok) return body.response;
  const entitlement = await enforceEntitlement({
    organizationId, userId: reviewerId, category: 'db_writes_per_min', requireWriteAccess: true,
  });
  if (!entitlement.allowed) return entitlement.response;
  const { actionId, operation } = body.data;
  if (operation === 'reconcile') {
    const { data, error } = await supabaseAdmin.rpc('sxie_reconcile_action_receipt', {
      p_org: organizationId, p_action: actionId, p_reviewer: reviewerId,
      p_outcome: body.data.outcome, p_reference: body.data.reference,
    });
    if (error) return sxieError(503, 'ACTION_LEDGER_UNAVAILABLE', 'Could not confirm reconciliation.', correlationId);
    if (data === true) return sxieJson({ success: true, actionId, status: body.data.outcome }, { correlationId });
  } else {
    const action = await ActionRegistry.reviewPendingAction({
      organizationId, actionId, reviewerUserId: reviewerId,
      decision: operation === 'approve' ? 'approved' : 'rejected',
    });
    if (action) return sxieJson({ success: true, action }, { correlationId });
  }
  return sxieError(409, 'ACTION_NOT_REVIEWABLE', 'The action could not be reviewed in its current state.', correlationId);
}

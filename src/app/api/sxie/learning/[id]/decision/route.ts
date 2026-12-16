import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { parseJsonBody, resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { LearningEngine } from '@/lib/sxie/intelligence/learningEngine';

const DecisionSchema = z
  .object({
    decision: z.enum(['approved', 'rejected', 'rolled_back']),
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
    return sxieError(400, 'INVALID_PROPOSAL_ID', 'Invalid learning proposal identifier.', correlationId);
  }

  const { user, organizationId, memberships } = auth.session;
  if (!isValidUuid(organizationId) || !memberships?.some((m) => m.organization_id === organizationId)) {
    return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Active workspace membership required.', correlationId);
  }

  const body = await parseJsonBody(req, DecisionSchema, correlationId);
  if (!body.ok) return body.response;

  const entitlement = await enforceEntitlement({
    organizationId,
    userId: user.id,
    category: 'db_writes_per_min',
    requireWriteAccess: true,
  });
  if (!entitlement.allowed) return entitlement.response;

  const updated = await LearningEngine.reviewProposal({
    organizationId,
    proposalId: id,
    reviewerUserId: user.id,
    decision: body.data.decision,
  });
  if (!updated) {
    return sxieError(404, 'PROPOSAL_NOT_FOUND', 'Learning proposal not found in selected workspace.', correlationId);
  }

  return sxieJson({ success: true, proposal: updated }, { correlationId });
}

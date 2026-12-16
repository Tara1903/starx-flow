import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { parseJsonBody, resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { ProactiveInsightsEngine } from '@/lib/sxie/intelligence/proactiveInsightsEngine';

const InsightUpdateSchema = z
  .object({
    status: z.enum(['dismissed', 'resolved']),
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
    return sxieError(400, 'INVALID_INSIGHT_ID', 'Invalid insight identifier.', correlationId);
  }

  const { user, organizationId, memberships } = auth.session;
  if (!isValidUuid(organizationId) || !memberships?.some((m) => m.organization_id === organizationId)) {
    return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Active workspace membership required.', correlationId);
  }

  const body = await parseJsonBody(req, InsightUpdateSchema, correlationId);
  if (!body.ok) return body.response;

  const updated = await ProactiveInsightsEngine.updateStatus(
    organizationId,
    id,
    user.id,
    body.data.status
  );
  if (!updated) {
    return sxieError(404, 'INSIGHT_NOT_FOUND', 'Insight not found in selected workspace.', correlationId);
  }

  return sxieJson({ success: true, insight: updated }, { correlationId });
}

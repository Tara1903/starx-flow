import type { NextRequest } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { LearningEngine } from '@/lib/sxie/intelligence/learningEngine';

export async function GET(req: NextRequest) {
  const correlationId = resolveCorrelationId(req);
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return sxieError(
      auth.status,
      auth.status === 401 ? 'UNAUTHORIZED' : 'WORKSPACE_FORBIDDEN',
      auth.error,
      correlationId
    );
  }

  const { organizationId, memberships } = auth.session;
  if (!isValidUuid(organizationId) || !memberships?.some((m) => m.organization_id === organizationId)) {
    return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Active workspace membership required.', correlationId);
  }

  const proposals = await LearningEngine.listProposals(organizationId);
  return sxieJson({ success: true, proposals }, { correlationId });
}

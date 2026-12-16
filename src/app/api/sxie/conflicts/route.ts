import type { NextRequest } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { KnowledgeConflictDetector } from '@/lib/sxie/knowledge/conflictDetector';
import { isValidUuid } from '@/lib/crm/organizationHelper';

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

  const filter = req.nextUrl.searchParams.get('status') === 'all' ? 'all' : 'open';
  const conflicts = await KnowledgeConflictDetector.listConflicts(organizationId, filter);
  return sxieJson({ success: true, conflicts }, { correlationId });
}

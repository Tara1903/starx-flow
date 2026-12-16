import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { parseJsonBody, resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { knowledgePublicationError, publishWorkspaceKnowledge, replayKnowledgePublication } from '@/lib/sxie/knowledge/publication';

const publishSchema = z.strictObject({
  documentId: z.uuid(),
  previousDocumentId: z.uuid().optional(),
});
const replaySchema = z.strictObject({
  action: z.literal('replay'),
  eventId: z.uuid(),
  requestId: z.uuid(),
});

export async function POST(req: NextRequest) {
  const correlationId = resolveCorrelationId(req);
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return sxieError(auth.status, auth.status === 401 ? 'UNAUTHORIZED' : 'WORKSPACE_FORBIDDEN', auth.error, correlationId);
  }
  const { user, organizationId, memberships } = auth.session;
  if (!memberships?.some((membership) => membership.organization_id === organizationId)) {
    return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Select a workspace with an active membership.', correlationId);
  }

  const body = await parseJsonBody(req, z.union([publishSchema, replaySchema]), correlationId);
  if (!body.ok) return body.response;
  try {
    const entitlement = await enforceEntitlement({
      organizationId,
      userId: user.id,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entitlement.allowed) return entitlement.response;
    const actor = { organizationId, userId: user.id, correlationId };
    const publication = 'eventId' in body.data
      ? await replayKnowledgePublication({ ...body.data, ...actor })
      : await publishWorkspaceKnowledge({ ...body.data, ...actor });
    return sxieJson({ success: true, ...publication }, { correlationId });
  } catch (error) {
    return knowledgePublicationError(error, correlationId);
  }
}

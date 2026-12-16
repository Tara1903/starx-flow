import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { parseJsonBody, resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { KnowledgeConflictDetector } from '@/lib/sxie/knowledge/conflictDetector';

const ConflictActionSchema = z
  .object({
    action: z.enum(['under_review', 'resolved', 'dismissed', 'rollback']),
    authoritativeDocId: z.string().uuid().optional().nullable(),
    authoritativeValue: z.string().trim().max(500).optional().nullable(),
    notes: z.string().trim().max(1000).optional().nullable(),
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

  const { id: conflictId } = await context.params;
  if (!isValidUuid(conflictId)) {
    return sxieError(400, 'INVALID_CONFLICT_ID', 'Invalid knowledge conflict identifier.', correlationId);
  }

  const { user, organizationId, memberships } = auth.session;
  if (!isValidUuid(organizationId) || !memberships?.some((m) => m.organization_id === organizationId)) {
    return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Active workspace membership required.', correlationId);
  }

  const body = await parseJsonBody(req, ConflictActionSchema, correlationId);
  if (!body.ok) return body.response;

  const entitlement = await enforceEntitlement({
    organizationId,
    userId: user.id,
    category: 'db_writes_per_min',
    requireWriteAccess: true,
  });
  if (!entitlement.allowed) return entitlement.response;

  const updated = await KnowledgeConflictDetector.resolveConflict(
    organizationId,
    conflictId,
    user.id,
    body.data.action,
    {
      authoritativeDocId: body.data.authoritativeDocId ?? null,
      authoritativeValue: body.data.authoritativeValue ?? null,
      notes: body.data.notes ?? null,
      correlationId,
    }
  );

  if (!updated) {
    return sxieError(404, 'CONFLICT_NOT_FOUND', 'Knowledge conflict not found in selected workspace.', correlationId);
  }

  return sxieJson({ success: true, conflict: updated }, { correlationId });
}

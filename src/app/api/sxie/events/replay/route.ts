import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { parseJsonBody, resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { EventOutboxService, OutboxStorageError } from '@/lib/sxie/events/eventOutbox';
import { knowledgePublicationError, replayKnowledgePublication } from '@/lib/sxie/knowledge/publication';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

const EventActionSchema = z
  .object({
    action: z.enum(['replay', 'cancel']),
    eventId: z.string().uuid(),
    requestId: z.string().uuid(),
    eventType: z.string().trim().max(96).optional(),
    reason: z.string().trim().max(240).optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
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

  const { user, organizationId, memberships } = auth.session;
  if (!isValidUuid(organizationId) || !memberships?.some((m) => m.organization_id === organizationId)) {
    return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Active workspace membership required.', correlationId);
  }

  const body = await parseJsonBody(req, EventActionSchema, correlationId);
  if (!body.ok) return body.response;

  const entitlement = await enforceEntitlement({
    organizationId,
    userId: user.id,
    category: 'db_writes_per_min',
    requireWriteAccess: true,
  });
  if (!entitlement.allowed) return entitlement.response;

  const { action, eventId, requestId, reason } = body.data;
  try {
    if (action === 'cancel') {
      const res = await EventOutboxService.cancelEvent({
        organizationId, actorUserId: user.id, eventId, reason,
      });
      if (!res.ok) {
        return sxieError(409, 'EVENT_CANCEL_CONFLICT', res.error || 'Could not cancel outbox event.', correlationId);
      }
      return sxieJson({ success: true, eventId, status: res.status }, { correlationId });
    }

    if (!isSupabaseAdminConfigured) throw new OutboxStorageError();
    const { data: event, error } = await supabaseAdmin.from('workspace_event_outbox')
      .select('event_type').eq('organization_id', organizationId).eq('id', eventId).maybeSingle();
    if (error) throw new OutboxStorageError();
    if (!event) return sxieError(404, 'EVENT_NOT_FOUND', 'Dead-letter event not found.', correlationId);

    if (event.event_type === 'knowledge.published') {
      try {
        const receipt = await replayKnowledgePublication({
          organizationId, userId: user.id, correlationId, eventId, requestId,
        });
        return sxieJson({ success: true, ...receipt }, { correlationId });
      } catch (err) {
        return knowledgePublicationError(err, correlationId);
      }
    }

    const result = await EventOutboxService.replayDeadLetterEvent({
      organizationId,
      actorUserId: user.id,
      eventId,
    });
    if (!result.ok) {
      return sxieError(404, 'EVENT_NOT_FOUND', result.error || 'Dead-letter event not found.', correlationId);
    }
    return sxieJson({ success: true, eventId, status: result.status }, { correlationId });
  } catch {
    return sxieError(503, 'OUTBOX_STORAGE_UNAVAILABLE', 'Could not confirm the durable outbox operation.', correlationId);
  }
}

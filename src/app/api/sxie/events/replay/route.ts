import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { parseJsonBody, resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { EventOutboxService } from '@/lib/sxie/events/eventOutbox';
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

  if (body.data.action === 'cancel') {
    const res = await EventOutboxService.cancelEvent({
      organizationId,
      actorUserId: user.id,
      eventId: body.data.eventId,
      reason: body.data.reason,
    });
    if (!res.ok) {
      return sxieError(409, 'EVENT_CANCEL_CONFLICT', res.error || 'Could not cancel outbox event.', correlationId);
    }
    return sxieJson({ success: true, eventId: body.data.eventId, status: res.status }, { correlationId });
  }

  if (body.data.eventType === 'knowledge.published' && isSupabaseAdminConfigured) {
    try {
      const receipt = await replayKnowledgePublication({
        organizationId,
        userId: user.id,
        correlationId,
        eventId: body.data.eventId,
        requestId: body.data.requestId,
      });
      return sxieJson({ success: true, ...receipt }, { correlationId });
    } catch (err) {
      return knowledgePublicationError(err, correlationId);
    }
  }

  if (isSupabaseAdminConfigured) {
    try {
      const { data, error } = await supabaseAdmin
        .from('workspace_event_outbox')
        .update({
          status: 'pending',
          attempts: 0,
          dead_letter_reason: null,
          next_attempt_at: new Date().toISOString(),
        })
        .eq('organization_id', organizationId)
        .eq('id', body.data.eventId)
        .eq('status', 'dead_letter')
        .select('id, status')
        .maybeSingle();
      if (!error && data) {
        return sxieJson({ success: true, eventId: data.id, status: data.status }, { correlationId });
      }
    } catch {
      // Fallback below
    }
  }

  const fallback = await EventOutboxService.replayDeadLetterEvent({
    organizationId,
    actorUserId: user.id,
    eventId: body.data.eventId,
  });
  if (!fallback.ok) {
    return sxieError(404, 'EVENT_NOT_FOUND', fallback.error || 'Dead-letter event not found.', correlationId);
  }
  return sxieJson({ success: true, eventId: body.data.eventId, status: fallback.status }, { correlationId });
}

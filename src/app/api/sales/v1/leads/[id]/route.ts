import { NextRequest } from 'next/server';
import { z } from 'zod';
import { extractIdempotencyKey } from '@/lib/idempotency';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { patchSalesLeadDirect, runDurableSalesIdempotency } from '@/lib/sales/salesApiService';
import { salesError, salesOk } from '@/lib/sales/schemas';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const gate = await requireSalesActor(req, {
    requiredScope: 'crm.apply',
    requiredCapability: 'routine_crm',
    isMutation: true,
    checkQuota: true,
  });
  if (!gate.ok) return gate.response;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return salesError(400, 'INVALID_LEAD_ID', 'Lead ID must be a valid UUID.', gate.actor.requestId);
  }

  try {
    const body = await req.json().catch(() => null);
    const ifMatch = req.headers.get('if-match');
    const idempotencyKey = extractIdempotencyKey(req, body && typeof body === 'object' ? (body as Record<string, unknown>) : undefined);
    const { statusCode, body: payload } = await runDurableSalesIdempotency({
      organizationId: gate.actor.organizationId,
      actorUserId: gate.actor.userId,
      operation: `sales.lead.patch:${id}`,
      idempotencyKey,
      payload: { ifMatch, body },
      execute: async () => {
        const lead = await patchSalesLeadDirect(gate.actor, id, body, ifMatch);
        return { statusCode: 200, body: { lead } };
      },
    });
    return salesOk(payload, gate.actor.requestId, statusCode);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

import { NextRequest } from 'next/server';
import { z } from 'zod';
import { extractIdempotencyKey } from '@/lib/idempotency';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { patchSalesFollowUp, runDurableSalesIdempotency } from '@/lib/sales/salesApiService';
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
    return salesError(400, 'INVALID_TASK_ID', 'Follow-up task ID must be a valid UUID.', gate.actor.requestId);
  }

  try {
    const body = await req.json().catch(() => null);
    const idempotencyKey = extractIdempotencyKey(
      req,
      body && typeof body === 'object' ? (body as Record<string, unknown>) : undefined
    );
    const { statusCode, body: payload } = await runDurableSalesIdempotency({
      organizationId: gate.actor.organizationId,
      actorUserId: gate.actor.userId,
      operation: `sales.follow_up.patch:${id}`,
      idempotencyKey,
      payload: body,
      execute: async () => {
        const follow_up = await patchSalesFollowUp(gate.actor, id, body);
        return { statusCode: 200, body: { follow_up } };
      },
    });
    return salesOk(payload, gate.actor.requestId, statusCode);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

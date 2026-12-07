import { NextRequest } from 'next/server';
import { z } from 'zod';
import { extractIdempotencyKey } from '@/lib/idempotency';
import { revokeFounding100Offer } from '@/lib/sales/founding100Engine';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { runDurableSalesIdempotency } from '@/lib/sales/salesApiService';
import { OfferRevokeSchema, salesError, salesOk } from '@/lib/sales/schemas';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const gate = await requireSalesActor(req, {
    requiredScope: 'offers.revoke',
    requiredCapability: 'offer_revoke',
    isMutation: true,
    checkQuota: true,
  });
  if (!gate.ok) return gate.response;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return salesError(400, 'INVALID_OFFER_ID', 'Offer ID must be a valid UUID.', gate.actor.requestId);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = OfferRevokeSchema.safeParse(body);
    if (!parsed.success) {
      return salesError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid revoke payload', gate.actor.requestId);
    }

    const idempotencyKey = extractIdempotencyKey(req, body && typeof body === 'object' ? (body as Record<string, unknown>) : undefined);
    const { statusCode, body: payload } = await runDurableSalesIdempotency({
      organizationId: gate.actor.organizationId,
      actorUserId: gate.actor.userId,
      operation: `founding100.offer.revoke:${id}`,
      idempotencyKey,
      payload: parsed.data,
      execute: async () => {
        const res = await revokeFounding100Offer({
          actor: gate.actor,
          offerId: id,
          reason: parsed.data.reason,
        });
        return { statusCode: 200, body: res };
      },
    });
    return salesOk(payload, gate.actor.requestId, statusCode);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

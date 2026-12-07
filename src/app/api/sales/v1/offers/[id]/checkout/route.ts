import { NextRequest } from 'next/server';
import { z } from 'zod';
import { extractIdempotencyKey } from '@/lib/idempotency';
import { createFounding100CheckoutForOffer } from '@/lib/sales/founding100Engine';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { runDurableSalesIdempotency } from '@/lib/sales/salesApiService';
import { OfferCheckoutSchema, salesError, salesOk } from '@/lib/sales/schemas';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const gate = await requireSalesActor(req, {
    requiredScope: 'offers.issue',
    requiredCapability: 'billing_checkout',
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
    const parsed = OfferCheckoutSchema.safeParse(body);
    if (!parsed.success) {
      return salesError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid checkout request', gate.actor.requestId);
    }

    const originUrl = req.nextUrl.origin;
    const idempotencyKey = extractIdempotencyKey(req, body && typeof body === 'object' ? (body as Record<string, unknown>) : undefined);
    const { statusCode, body: payload } = await runDurableSalesIdempotency({
      organizationId: gate.actor.organizationId,
      actorUserId: gate.actor.userId,
      operation: `founding100.offer.checkout:${id}`,
      idempotencyKey,
      payload: parsed.data,
      execute: async () => {
        const session = await createFounding100CheckoutForOffer({
          actor: gate.actor,
          offerId: id,
          originUrl,
          successUrl: parsed.data.success_url,
        });
        return { statusCode: 201, body: session };
      },
    });
    return salesOk(payload, gate.actor.requestId, statusCode);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

import { NextRequest } from 'next/server';
import { extractIdempotencyKey } from '@/lib/idempotency';
import {
  issueFounding100OfferHold,
  listFounding100Offers,
  sanitizeOfferSummaryForActor,
} from '@/lib/sales/founding100Engine';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { runDurableSalesIdempotency } from '@/lib/sales/salesApiService';
import { IssueOfferSchema, salesError, salesOk } from '@/lib/sales/schemas';

export async function GET(req: NextRequest) {
  const gate = await requireSalesActor(req, { requiredScope: 'offers.read', requiredCapability: 'offer_preview' });
  if (!gate.ok) return gate.response;

  try {
    const offers = await listFounding100Offers(gate.actor.organizationId);
    const includeCheckoutDetails = Boolean(gate.actor.capabilities.offer_issuance);
    return salesOk(
      {
        items: offers.map((o) => sanitizeOfferSummaryForActor(o, includeCheckoutDetails)),
      },
      gate.actor.requestId
    );
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

export async function POST(req: NextRequest) {
  const gate = await requireSalesActor(req, {
    requiredScope: 'offers.issue',
    requiredCapability: 'offer_issuance',
    isMutation: true,
    checkQuota: true,
  });
  if (!gate.ok) return gate.response;

  try {
    const body = await req.json().catch(() => null);
    const parsed = IssueOfferSchema.safeParse(body);
    if (!parsed.success) {
      return salesError(422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid offer issuance payload', gate.actor.requestId);
    }

    const idempotencyKey = extractIdempotencyKey(req, body && typeof body === 'object' ? (body as Record<string, unknown>) : undefined);
    const { statusCode, body: payload } = await runDurableSalesIdempotency({
      organizationId: gate.actor.organizationId,
      actorUserId: gate.actor.userId,
      operation: 'founding100.offer.issue',
      idempotencyKey,
      payload: parsed.data,
      execute: async () => {
        const offer = await issueFounding100OfferHold({
          actor: gate.actor,
          approvalId: parsed.data.approval_id,
          termsHash: parsed.data.terms_hash,
          addonIds: parsed.data.addon_ids,
          couponCode: parsed.data.coupon_code,
        });
        return {
          statusCode: 201,
          body: { offer: sanitizeOfferSummaryForActor(offer, true) },
        };
      },
    });
    return salesOk(payload, gate.actor.requestId, statusCode);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

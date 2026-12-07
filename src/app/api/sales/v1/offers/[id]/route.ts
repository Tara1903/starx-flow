import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getOfferForOrganization, sanitizeOfferSummaryForActor } from '@/lib/sales/founding100Engine';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { salesError, salesOk } from '@/lib/sales/schemas';

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const gate = await requireSalesActor(req, { requiredScope: 'offers.read', requiredCapability: 'offer_preview' });
  if (!gate.ok) return gate.response;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return salesError(400, 'INVALID_OFFER_ID', 'Offer ID must be a valid UUID.', gate.actor.requestId);
  }

  try {
    const offer = await getOfferForOrganization(gate.actor.organizationId, id);
    if (!offer) {
      return salesError(404, 'OFFER_NOT_FOUND', 'Offer not found in this workspace.', gate.actor.requestId);
    }
    return salesOk(
      { offer: sanitizeOfferSummaryForActor(offer, Boolean(gate.actor.capabilities.offer_issuance)) },
      gate.actor.requestId
    );
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

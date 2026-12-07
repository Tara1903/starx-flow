import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { getReviewBatch } from '@/lib/sales/salesApiService';
import { salesError, salesOk } from '@/lib/sales/schemas';

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const gate = await requireSalesActor(req, { requiredScope: 'crm.read', requiredCapability: 'crm_read' });
  if (!gate.ok) return gate.response;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return salesError(400, 'INVALID_BATCH_ID', 'Batch ID must be a valid UUID.', gate.actor.requestId);
  }

  try {
    const batch = await getReviewBatch(gate.actor, id);
    return salesOk({ batch }, gate.actor.requestId);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

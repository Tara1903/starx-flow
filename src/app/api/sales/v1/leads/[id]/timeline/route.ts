import { NextRequest } from 'next/server';
import { z } from 'zod';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { getLeadTimeline } from '@/lib/sales/salesApiService';
import { salesError, salesOk } from '@/lib/sales/schemas';

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const gate = await requireSalesActor(req, { requiredScope: 'crm.read', requiredCapability: 'crm_read' });
  if (!gate.ok) return gate.response;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return salesError(400, 'INVALID_LEAD_ID', 'Lead ID must be a valid UUID.', gate.actor.requestId);
  }

  try {
    const query: Record<string, unknown> = { lead_id: id };
    const cursor = req.nextUrl.searchParams.get('cursor');
    const limit = req.nextUrl.searchParams.get('limit');
    if (cursor) query.cursor = cursor;
    if (limit) query.limit = limit;
    const result = await getLeadTimeline(gate.actor, query);
    return salesOk(result, gate.actor.requestId);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

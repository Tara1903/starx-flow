import { NextRequest } from 'next/server';
import { extractIdempotencyKey } from '@/lib/idempotency';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { createSalesLeadDirect, listSalesLeads, runDurableSalesIdempotency } from '@/lib/sales/salesApiService';
import { salesOk } from '@/lib/sales/schemas';

export async function GET(req: NextRequest) {
  const gate = await requireSalesActor(req, { requiredScope: 'crm.read', requiredCapability: 'crm_read' });
  if (!gate.ok) return gate.response;

  try {
    const query: Record<string, unknown> = {};
    for (const [k, v] of req.nextUrl.searchParams.entries()) {
      query[k] = v;
    }
    const result = await listSalesLeads(gate.actor, query);
    return salesOk(result, gate.actor.requestId);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

export async function POST(req: NextRequest) {
  const gate = await requireSalesActor(req, {
    requiredScope: 'crm.apply',
    requiredCapability: 'routine_crm',
    isMutation: true,
    checkQuota: true,
  });
  if (!gate.ok) return gate.response;

  try {
    const body = await req.json().catch(() => null);
    const idempotencyKey = extractIdempotencyKey(req, body && typeof body === 'object' ? (body as Record<string, unknown>) : undefined);
    const { statusCode, body: payload } = await runDurableSalesIdempotency({
      organizationId: gate.actor.organizationId,
      actorUserId: gate.actor.userId,
      operation: 'sales.lead.create',
      idempotencyKey,
      payload: body,
      execute: async () => {
        const lead = await createSalesLeadDirect(gate.actor, body);
        return { statusCode: 201, body: { lead } };
      },
    });
    return salesOk(payload, gate.actor.requestId, statusCode);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

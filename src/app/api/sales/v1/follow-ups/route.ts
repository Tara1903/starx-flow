import { NextRequest } from 'next/server';
import { extractIdempotencyKey } from '@/lib/idempotency';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { createSalesFollowUp, listSalesFollowUps, runDurableSalesIdempotency } from '@/lib/sales/salesApiService';
import { salesOk } from '@/lib/sales/schemas';

export async function GET(req: NextRequest) {
  const gate = await requireSalesActor(req, { requiredScope: 'tasks.read', requiredCapability: 'crm_read' });
  if (!gate.ok) return gate.response;

  try {
    const leadId = req.nextUrl.searchParams.get('lead_id') || undefined;
    const items = await listSalesFollowUps(gate.actor, leadId);
    return salesOk({ items }, gate.actor.requestId);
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
      operation: 'sales.follow_up.create',
      idempotencyKey,
      payload: body,
      execute: async () => {
        const follow_up = await createSalesFollowUp(gate.actor, body);
        return { statusCode: 201, body: { follow_up } };
      },
    });
    return salesOk(payload, gate.actor.requestId, statusCode);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

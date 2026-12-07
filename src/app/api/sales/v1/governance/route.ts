import { NextRequest } from 'next/server';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { getSalesGovernanceSnapshot, mutateSalesGovernance } from '@/lib/sales/salesApiService';
import { salesOk } from '@/lib/sales/schemas';

export async function GET(req: NextRequest) {
  const gate = await requireSalesActor(req, { requiredScope: 'sales.read', requiredCapability: 'crm_read' });
  if (!gate.ok) return gate.response;

  try {
    const snapshot = await getSalesGovernanceSnapshot(gate.actor);
    return salesOk(snapshot, gate.actor.requestId);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

export async function POST(req: NextRequest) {
  const gate = await requireSalesActor(req, { isMutation: true });
  if (!gate.ok) return gate.response;

  try {
    const body = await req.json().catch(() => null);
    const updated = await mutateSalesGovernance(gate.actor, body);
    return salesOk(updated, gate.actor.requestId);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

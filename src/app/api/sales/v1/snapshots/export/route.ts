import { NextRequest } from 'next/server';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { exportSalesSnapshot } from '@/lib/sales/salesApiService';
import { salesOk } from '@/lib/sales/schemas';

export async function POST(req: NextRequest) {
  const gate = await requireSalesActor(req, {
    requiredScope: 'crm.read',
    requiredCapability: 'crm_read',
    isMutation: true,
  });
  if (!gate.ok) return gate.response;

  try {
    const snapshot = await exportSalesSnapshot(gate.actor);
    return salesOk(snapshot, gate.actor.requestId);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

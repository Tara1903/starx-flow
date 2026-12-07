import { NextRequest } from 'next/server';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { getSalesReportSummary } from '@/lib/sales/salesApiService';
import { salesOk } from '@/lib/sales/schemas';

export async function GET(req: NextRequest) {
  const gate = await requireSalesActor(req, { requiredScope: 'sales.report.read', requiredCapability: 'report_read' });
  if (!gate.ok) return gate.response;

  try {
    const now = new Date();
    const defaultFrom = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const defaultTo = now.toISOString();
    const from = req.nextUrl.searchParams.get('from') || defaultFrom;
    const to = req.nextUrl.searchParams.get('to') || defaultTo;
    const summary = await getSalesReportSummary(gate.actor, { from, to });
    return salesOk(summary, gate.actor.requestId);
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}

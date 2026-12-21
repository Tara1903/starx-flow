import { NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { summarizeWorkspaceImpact, DEFAULT_MINUTES_SAVED_ASSUMPTIONS } from '@/lib/autopilot/impactEngine';

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const url = new URL(req.url);
  const windowDays = Number(url.searchParams.get('windowDays') || '30');
  const summary = await summarizeWorkspaceImpact(auth.session.organizationId, Number.isFinite(windowDays) ? windowDays : 30);
  return NextResponse.json(
    { ok: true, data: { ...summary, assumptions: DEFAULT_MINUTES_SAVED_ASSUMPTIONS } },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

import { NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { discoverCapabilitiesForActor } from '@/lib/autopilot/capabilityRegistry';
import { buildWorkspaceAutopilotContext } from '@/lib/autopilot/workspaceContext';

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const url = new URL(req.url);
  const domain = url.searchParams.get('domain') || undefined;
  const ctx = buildWorkspaceAutopilotContext(auth.session, req);
  const capabilities = discoverCapabilitiesForActor(ctx, domain);
  return NextResponse.json(
    { ok: true, data: { scope: 'workspace', role: auth.session.role, count: capabilities.length, capabilities } },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

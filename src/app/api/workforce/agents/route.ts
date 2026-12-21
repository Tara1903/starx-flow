import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { createWorkforceAgent, getWorkspaceSlotSummary, listWorkforceAgents } from '@/lib/workforce/registry';

export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const includeArchived = req.nextUrl.searchParams.get('includeArchived') === 'true';
  const [agents, slots] = await Promise.all([
    listWorkforceAgents({
      domainScope: 'workspace',
      organizationId: auth.session.organizationId,
      includeArchived,
    }),
    getWorkspaceSlotSummary(auth.session.organizationId),
  ]);
  return NextResponse.json(
    { ok: true, data: { agents, slots } },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const body = await req.json().catch(() => null);
  const res = await createWorkforceAgent({
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
    actorUserId: auth.session.user.id,
    definition: body?.definition ?? body,
    correlationId: req.headers.get('x-correlation-id') || undefined,
  });
  if (!res.ok) {
    return NextResponse.json(
      { ok: false, code: res.code, error: res.error, validation: res.validation },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return NextResponse.json(
    { ok: true, data: { agent: res.agent, versionNum: res.versionNum, validation: res.validation } },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}

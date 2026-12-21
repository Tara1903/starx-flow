import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import {
  createAgentRevision,
  getWorkforceAgentById,
  listAgentConnectionGrants,
  listAgentVersions,
  transitionAgentLifecycle,
} from '@/lib/workforce/registry';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ ok: false, error: 'Invalid agent ID.' }, { status: 400 });
  }
  const agent = await getWorkforceAgentById({ id, domainScope: 'workspace', organizationId: auth.session.organizationId });
  if (!agent) {
    return NextResponse.json({ ok: false, error: 'Agent not found.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  const [versions, grants] = await Promise.all([
    listAgentVersions({ agentId: id, domainScope: 'workspace', organizationId: auth.session.organizationId }),
    listAgentConnectionGrants({ agentId: id, domainScope: 'workspace', organizationId: auth.session.organizationId }),
  ]);
  return NextResponse.json({ ok: true, data: { agent, versions, grants } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ ok: false, error: 'Invalid agent ID.' }, { status: 400 });
  }
  const body = await req.json().catch(() => null);
  const res = await createAgentRevision({
    agentId: id,
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
    actorUserId: auth.session.user.id,
    updates: body?.updates ?? body ?? {},
    changeNote: typeof body?.changeNote === 'string' ? body.changeNote : undefined,
  });
  if (!res.ok) {
    return NextResponse.json({ ok: false, code: res.code, error: res.error }, { status: res.status, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data: { version: res.version, materialChange: res.materialChange } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ ok: false, error: 'Invalid agent ID.' }, { status: 400 });
  }
  const res = await transitionAgentLifecycle({
    agentId: id,
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
    actorUserId: auth.session.user.id,
    action: 'archive',
    reason: 'Archived via Workforce API',
  });
  if (!res.ok) {
    return NextResponse.json({ ok: false, code: res.code, error: res.error }, { status: res.status, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data: { agent: res.agent } }, { headers: { 'Cache-Control': 'no-store' } });
}

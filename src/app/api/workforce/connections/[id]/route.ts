import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { revokeOrPauseExternalConnection } from '@/lib/workforce/connections';

const ActionSchema = z.object({ action: z.enum(['pause', 'resume', 'revoke']) }).strict();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ ok: false, error: 'Invalid connection ID.' }, { status: 400 });
  const parsed = ActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Invalid action.' }, { status: 400 });
  const res = await revokeOrPauseExternalConnection({
    connectionId: id,
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
    actorUserId: auth.session.user.id,
    action: parsed.data.action,
  });
  return NextResponse.json({ ok: res.ok, error: res.error }, { status: res.ok ? 200 : 400, headers: { 'Cache-Control': 'no-store' } });
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ ok: false, error: 'Invalid connection ID.' }, { status: 400 });
  const res = await revokeOrPauseExternalConnection({
    connectionId: id,
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
    actorUserId: auth.session.user.id,
    action: 'revoke',
  });
  return NextResponse.json({ ok: res.ok, error: res.error }, { status: res.ok ? 200 : 400, headers: { 'Cache-Control': 'no-store' } });
}

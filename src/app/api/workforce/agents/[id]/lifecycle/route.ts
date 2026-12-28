import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { transitionAgentLifecycle } from '@/lib/workforce/registry';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LifecycleSchema = z
  .object({
    action: z.enum(['validate', 'test', 'request_approval', 'activate', 'pause', 'suspend', 'archive', 'rollback', 'duplicate']),
    versionId: z.string().uuid().optional(),
    reason: z.string().max(300).optional(),
  })
  .strict();

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ ok: false, error: 'Invalid agent ID.' }, { status: 400 });
  }
  const parsed = LifecycleSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid lifecycle action.' }, { status: 400 });
  }
  // Workspace owner or admin may activate/rollback permissions-bearing agent versions
  if ((parsed.data.action === 'activate' || parsed.data.action === 'rollback') && !['owner', 'admin'].includes(auth.session.role)) {
    return NextResponse.json({ ok: false, error: 'Owner or admin required to activate agents.' }, { status: 403 });
  }
  const res = await transitionAgentLifecycle({
    agentId: id,
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
    actorUserId: auth.session.user.id,
    action: parsed.data.action,
    versionId: parsed.data.versionId,
    reason: parsed.data.reason,
    correlationId: req.headers.get('x-correlation-id') || undefined,
  });
  if (!res.ok) {
    return NextResponse.json({ ok: false, code: res.code, error: res.error }, { status: res.status, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data: { agent: res.agent, detail: res.detail } }, { headers: { 'Cache-Control': 'no-store' } });
}

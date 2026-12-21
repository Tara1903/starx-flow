import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { buildWorkspaceAutopilotContext } from '@/lib/autopilot/workspaceContext';
import { controlWorkforceTaskGraph, runWorkforceStepBatch } from '@/lib/workforce/runtime';

const ActionSchema = z.object({ action: z.enum(['pause', 'resume', 'cancel', 'step']) }).strict();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ ok: false, error: 'Invalid graph ID.' }, { status: 400 });
  const parsed = ActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Invalid action.' }, { status: 400 });

  if (parsed.data.action === 'step') {
    const ctx = buildWorkspaceAutopilotContext(auth.session, req);
    const step = await runWorkforceStepBatch({ ctx, maxNodes: 5, deadlineMs: 18_000 });
    return NextResponse.json({ ok: true, data: step }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const res = await controlWorkforceTaskGraph({
    graphId: id,
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
    action: parsed.data.action,
  });
  return NextResponse.json({ ok: res.ok, error: res.error }, { status: res.ok ? 200 : 400, headers: { 'Cache-Control': 'no-store' } });
}

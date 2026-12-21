import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { GovernedMemoryEngine } from '@/lib/sxie/memory/memoryEngine';
import { storeVerifiedOutcomeMemory, invalidateAutopilotMemory } from '@/lib/autopilot/contextAndMemory';

const createSchema = z.object({
  key: z.string().min(2).max(80),
  content: z.string().min(2).max(1000),
  retentionDays: z.number().int().min(1).max(365).default(90),
});

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const url = new URL(req.url);
  const query = url.searchParams.get('q') || '';
  const memories = await GovernedMemoryEngine.queryMemories({
    organizationId: auth.session.organizationId,
    query: query.slice(0, 200),
    limit: 25,
  });
  return NextResponse.json({ ok: true, data: { memories } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid memory entry.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const res = await storeVerifiedOutcomeMemory({
    organizationId: auth.session.organizationId,
    key: parsed.data.key,
    content: parsed.data.content,
    sourceRef: `user:${auth.session.user.id}`,
    retentionDays: parsed.data.retentionDays,
  });
  return NextResponse.json({ ok: res.stored, data: res }, { status: res.stored ? 201 : 400, headers: { 'Cache-Control': 'no-store' } });
}

export async function DELETE(req: Request) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const url = new URL(req.url);
  const memoryId = url.searchParams.get('id');
  if (!memoryId) {
    return NextResponse.json({ ok: false, error: 'Memory id required.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const res = await invalidateAutopilotMemory({
    organizationId: auth.session.organizationId,
    memoryId,
  });
  return NextResponse.json({ ok: res.ok, data: res }, { status: res.ok ? 200 : 404, headers: { 'Cache-Control': 'no-store' } });
}

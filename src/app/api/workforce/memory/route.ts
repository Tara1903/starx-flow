import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { deleteScopedAgentMemory, listScopedAgentMemories, writeScopedAgentMemory } from '@/lib/workforce/memory';

const WriteMemSchema = z
  .object({
    agentId: z.string().uuid(),
    teamId: z.string().uuid().optional().nullable(),
    objectiveId: z.string().uuid().optional().nullable(),
    tier: z.enum(['semantic', 'operational', 'episodic', 'working']).default('operational'),
    memoryKey: z.string().trim().min(2).max(120),
    content: z.string().trim().min(2).max(1500),
    sourceRef: z.string().trim().min(2).max(200).default('manual_staff_entry'),
    retentionDays: z.number().int().min(1).max(365).default(90),
  })
  .strict();

export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const agentId = req.nextUrl.searchParams.get('agentId') || undefined;
  const teamId = req.nextUrl.searchParams.get('teamId') || undefined;
  const memories = await listScopedAgentMemories({ organizationId: auth.session.organizationId, agentId, teamId });
  return NextResponse.json({ ok: true, data: { memories } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = WriteMemSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid memory payload.' }, { status: 400 });
  }
  const res = await writeScopedAgentMemory({ organizationId: auth.session.organizationId, ...parsed.data });
  return NextResponse.json({ ok: res.stored, data: res }, { status: res.stored ? 201 : 400, headers: { 'Cache-Control': 'no-store' } });
}

export async function DELETE(req: NextRequest) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ ok: false, error: 'Memory id required.' }, { status: 400 });
  const ok = await deleteScopedAgentMemory({ organizationId: auth.session.organizationId, memoryId: id });
  return NextResponse.json({ ok }, { status: ok ? 200 : 404, headers: { 'Cache-Control': 'no-store' } });
}

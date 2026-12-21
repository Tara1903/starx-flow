import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { createWorkforceTeam } from '@/lib/workforce/supervisor';

const CreateTeamSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    description: z.string().max(400).optional(),
    departmentKey: z.string().max(48).optional().nullable(),
    industryTemplateKey: z.string().max(64).optional().nullable(),
    supervisorAgentId: z.string().uuid().optional().nullable(),
    memberAgentIds: z.array(z.object({ agentId: z.string().uuid(), role: z.enum(['supervisor', 'specialist', 'reviewer']) })).max(20).default([]),
    allowedCapabilities: z.array(z.string().max(120)).max(40).optional(),
    deniedCapabilities: z.array(z.string().max(120)).max(40).optional(),
    maxDelegationDepth: z.number().int().min(1).max(5).optional(),
    maxTasksPerRun: z.number().int().min(1).max(100).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) return NextResponse.json({ ok: true, data: { teams: [], members: [] } });
  const [teamsRes, memRes] = await Promise.all([
    supabaseAdmin.from('workforce_teams').select('*').eq('domain_scope', 'workspace').eq('organization_id', auth.session.organizationId).order('created_at', { ascending: false }),
    supabaseAdmin.from('workforce_team_members').select('*').eq('domain_scope', 'workspace').eq('organization_id', auth.session.organizationId),
  ]);
  return NextResponse.json({ ok: true, data: { teams: teamsRes.data || [], members: memRes.data || [] } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = CreateTeamSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid team payload.' }, { status: 400 });
  }
  const res = await createWorkforceTeam({
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
    actorUserId: auth.session.user.id,
    ...parsed.data,
  });
  return NextResponse.json(res.ok ? { ok: true, data: { team: res.team } } : { ok: false, error: res.error }, {
    status: res.ok ? 201 : 400,
    headers: { 'Cache-Control': 'no-store' },
  });
}

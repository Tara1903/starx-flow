import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { buildWorkspaceAutopilotContext } from '@/lib/autopilot/workspaceContext';
import { enqueueWorkforceTaskGraph, runWorkforceStepBatch } from '@/lib/workforce/runtime';

const RunGraphSchema = z
  .object({
    title: z.string().trim().min(2).max(160),
    teamId: z.string().uuid().optional().nullable(),
    rootAgentId: z.string().uuid().optional().nullable(),
    objectiveId: z.string().uuid().optional().nullable(),
    idempotencyKey: z.string().min(6).max(128),
    runImmediately: z.boolean().default(true),
    nodes: z.array(
      z.object({
        nodeKey: z.string().min(1).max(48),
        title: z.string().min(2).max(160),
        agentId: z.string().uuid(),
        capabilityId: z.string().min(3).max(120),
        isExternalMutation: z.boolean().default(false),
        dependsOnKeys: z.array(z.string()).max(10).default([]),
        input: z.record(z.string(), z.unknown()).default({}),
      })
    ).min(1).max(25),
  })
  .strict();

export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) return NextResponse.json({ ok: true, data: { graphs: [], nodes: [], messages: [] } });
  const graphId = req.nextUrl.searchParams.get('id');
  if (graphId) {
    const [gRes, nRes, mRes] = await Promise.all([
      supabaseAdmin.from('workforce_task_graphs').select('*').eq('id', graphId).eq('organization_id', auth.session.organizationId).maybeSingle(),
      supabaseAdmin.from('workforce_task_nodes').select('*').eq('graph_id', graphId).eq('organization_id', auth.session.organizationId).order('created_at', { ascending: true }),
      supabaseAdmin.from('workforce_agent_messages').select('*').eq('graph_id', graphId).eq('organization_id', auth.session.organizationId).order('created_at', { ascending: true }),
    ]);
    if (!gRes.data) return NextResponse.json({ ok: false, error: 'Task graph not found.' }, { status: 404 });
    return NextResponse.json({ ok: true, data: { graph: gRes.data, nodes: nRes.data || [], messages: mRes.data || [] } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const { data } = await supabaseAdmin
    .from('workforce_task_graphs')
    .select('*')
    .eq('domain_scope', 'workspace')
    .eq('organization_id', auth.session.organizationId)
    .order('created_at', { ascending: false })
    .limit(50);
  return NextResponse.json({ ok: true, data: { graphs: data || [] } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = RunGraphSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid task graph payload.' }, { status: 400 });
  }
  const enq = await enqueueWorkforceTaskGraph({
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
    actorUserId: auth.session.user.id,
    ...parsed.data,
  });
  if (!enq.ok) {
    return NextResponse.json({ ok: false, code: enq.code, error: enq.error }, { status: enq.code.includes('BUDGET') ? 402 : 400, headers: { 'Cache-Control': 'no-store' } });
  }

  let stepResult: Awaited<ReturnType<typeof runWorkforceStepBatch>> | null = null;
  if (parsed.data.runImmediately && !enq.deduplicated) {
    const ctx = buildWorkspaceAutopilotContext(auth.session, req, {
      objectiveId: parsed.data.objectiveId ?? undefined,
    });
    stepResult = await runWorkforceStepBatch({ ctx, maxNodes: 5, deadlineMs: 18_000 });
  }
  return NextResponse.json({ ok: true, data: { graphId: enq.graphId, deduplicated: enq.deduplicated, stepResult } }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}

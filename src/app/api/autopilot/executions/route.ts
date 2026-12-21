import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { executeCapability } from '@/lib/autopilot/gateway';
import { buildWorkspaceAutopilotContext } from '@/lib/autopilot/workspaceContext';

const executeSchema = z.object({
  capabilityId: z.string().min(3).max(120),
  input: z.record(z.string(), z.unknown()).default({}),
  idempotencyKey: z.string().min(4).max(180).optional(),
  approvalId: z.string().uuid().optional(),
  planId: z.string().uuid().optional(),
  planVersion: z.number().int().positive().optional(),
  objectiveId: z.string().uuid().optional(),
  simulationOnly: z.boolean().optional(),
});

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: true, data: { executions: [], events: [], unavailable: true } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const url = new URL(req.url);
  const execId = url.searchParams.get('id');
  if (execId) {
    const { data: exec } = await supabaseAdmin
      .from('autopilot_executions')
      .select('*')
      .eq('id', execId)
      .eq('domain_scope', 'workspace')
      .eq('organization_id', auth.session.organizationId)
      .maybeSingle();
    if (!exec) {
      return NextResponse.json({ ok: false, error: 'Execution not found.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    const { data: events } = await supabaseAdmin
      .from('autopilot_execution_events')
      .select('*')
      .eq('execution_id', exec.id)
      .order('created_at', { ascending: true })
      .limit(100);
    return NextResponse.json({ ok: true, data: { execution: exec, events: events || [] } }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const { data, error } = await supabaseAdmin
    .from('autopilot_executions')
    .select('id, capability_id, state, result_status, risk_class, attempts, max_attempts, verification_json, error_code, error_message, created_at, completed_at')
    .eq('domain_scope', 'workspace')
    .eq('organization_id', auth.session.organizationId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ ok: true, data: { executions: [], unavailable: true } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data: { executions: data || [] } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = executeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid execution request.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const ctx = buildWorkspaceAutopilotContext(auth.session, req, {
    objectiveId: parsed.data.objectiveId,
    simulationOnly: parsed.data.simulationOnly,
  });
  const result = await executeCapability(ctx, parsed.data.capabilityId, parsed.data.input, {
    idempotencyKey: parsed.data.idempotencyKey,
    approvalId: parsed.data.approvalId,
    planId: parsed.data.planId,
    planVersion: parsed.data.planVersion,
  });
  const status =
    result.status === 'authorization_failure'
      ? 403
      : result.status === 'validation_failure'
      ? 400
      : result.status === 'budget_exceeded'
      ? 402
      : result.status === 'conflict'
      ? 409
      : result.status === 'approval_required'
      ? 202
      : 200;
  return NextResponse.json({ ok: result.ok, data: result }, { status, headers: { 'Cache-Control': 'no-store' } });
}

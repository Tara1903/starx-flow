import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { createAutopilotObjective } from '@/lib/autopilot/objectiveManager';
import { CUSTOMER_OBJECTIVE_TEMPLATES } from '@/lib/autopilot/rolesAndIndustries';
import { buildWorkspaceAutopilotContext } from '@/lib/autopilot/workspaceContext';

const createSchema = z.object({
  templateKey: z.string().max(80).optional(),
  name: z.string().min(2).max(140).optional(),
  naturalGoal: z.string().max(2000).optional(),
  metricKey: z.string().max(80).optional(),
  targetValue: z.number().optional(),
  unit: z.string().max(32).optional(),
  direction: z.enum(['increase', 'decrease', 'maintain']).optional(),
  monitoringIntervalMinutes: z.number().int().min(15).max(10080).optional(),
  autonomyLevel: z.number().int().min(1).max(5).optional(),
  budgetCredits: z.number().int().min(0).max(10000).optional(),
  executionLimit: z.number().int().min(0).max(500).optional(),
  deadlineAt: z.string().nullable().optional(),
});

const patchSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['active', 'paused', 'cancelled']),
});

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: true, data: { objectives: [], observations: [], templates: CUSTOMER_OBJECTIVE_TEMPLATES, unavailable: true } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const url = new URL(req.url);
  const objId = url.searchParams.get('id');
  if (objId) {
    const { data: obj } = await supabaseAdmin
      .from('autopilot_objectives')
      .select('*')
      .eq('id', objId)
      .eq('domain_scope', 'workspace')
      .eq('organization_id', auth.session.organizationId)
      .maybeSingle();
    if (!obj) {
      return NextResponse.json({ ok: false, error: 'Objective not found.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    const { data: obs } = await supabaseAdmin
      .from('autopilot_objective_observations')
      .select('*')
      .eq('objective_id', obj.id)
      .order('observed_at', { ascending: false })
      .limit(30);
    return NextResponse.json({ ok: true, data: { objective: obj, observations: obs || [] } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const { data, error } = await supabaseAdmin
    .from('autopilot_objectives')
    .select('*')
    .eq('domain_scope', 'workspace')
    .eq('organization_id', auth.session.organizationId)
    .order('created_at', { ascending: false })
    .limit(50);

  return NextResponse.json(
    { ok: true, data: { objectives: error ? [] : data || [], templates: CUSTOMER_OBJECTIVE_TEMPLATES, unavailable: Boolean(error) } },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: Request) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid objective.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const ctx = buildWorkspaceAutopilotContext(auth.session, req);
  const res = await createAutopilotObjective({
    ctx,
    ...parsed.data,
    autonomyLevel: parsed.data.autonomyLevel as 1 | 2 | 3 | 4 | 5 | undefined,
  });
  return NextResponse.json(res, { status: res.ok ? 201 : 400, headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(req: Request) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid status update.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: false, error: 'Database unavailable.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  const { data, error } = await supabaseAdmin
    .from('autopilot_objectives')
    .update({ status: parsed.data.status, updated_at: new Date().toISOString() })
    .eq('id', parsed.data.id)
    .eq('domain_scope', 'workspace')
    .eq('organization_id', auth.session.organizationId)
    .select('id, status')
    .maybeSingle();
  if (error || !data) {
    return NextResponse.json({ ok: false, error: 'Objective not found.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data }, { headers: { 'Cache-Control': 'no-store' } });
}

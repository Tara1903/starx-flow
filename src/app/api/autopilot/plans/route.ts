import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { discoverCapabilitiesForActor } from '@/lib/autopilot/capabilityRegistry';
import { persistAutopilotPlan, replanAutopilotPlan, validatePlanDag } from '@/lib/autopilot/planningEngine';
import { buildWorkspaceAutopilotContext } from '@/lib/autopilot/workspaceContext';
import type { PlanStepDraft } from '@/lib/autopilot/types';

const stepSchema = z.object({
  id: z.string().min(1).max(60),
  title: z.string().min(2).max(160),
  capabilityId: z.string().min(3).max(120),
  input: z.record(z.string(), z.unknown()).default({}),
  dependsOn: z.array(z.string()).default([]),
  expectedEffect: z.string().max(300).default(''),
  riskClass: z.enum(['class_a_read', 'class_b_draft', 'class_c_approval', 'class_d_prohibited']),
  requiresApproval: z.boolean().default(false),
  estimatedCredits: z.number().int().min(0).default(0),
});

const createPlanSchema = z.object({
  objectiveSummary: z.string().min(3).max(600),
  objectiveId: z.string().uuid().optional(),
  constraints: z.array(z.string()).default([]),
  steps: z.array(stepSchema).min(1).max(12),
});

const replanSchema = z.object({
  planId: z.string().uuid(),
  newSteps: z.array(stepSchema).min(1).max(12),
  preservedCompletedStepIds: z.array(z.string()).default([]),
});

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: true, data: { plans: [], unavailable: true } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const { data, error } = await supabaseAdmin
    .from('autopilot_plans')
    .select('*')
    .eq('domain_scope', 'workspace')
    .eq('organization_id', auth.session.organizationId)
    .order('created_at', { ascending: false })
    .limit(40);
  if (error) {
    return NextResponse.json({ ok: true, data: { plans: [], unavailable: true } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data: { plans: data || [] } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = createPlanSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid plan.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const ctx = buildWorkspaceAutopilotContext(auth.session, req);
  const allowed = new Set(discoverCapabilitiesForActor(ctx).map((c) => c.id));
  const validation = validatePlanDag(parsed.data.steps as PlanStepDraft[], (id) => allowed.has(id));
  if (!validation.valid) {
    return NextResponse.json({ ok: false, error: validation.errors.join('; '), validation }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const persisted = await persistAutopilotPlan({
    ctx,
    objectiveId: parsed.data.objectiveId,
    objectiveSummary: parsed.data.objectiveSummary,
    constraints: parsed.data.constraints,
    steps: parsed.data.steps as PlanStepDraft[],
    validation,
  });
  return NextResponse.json({ ok: true, data: { plan: persisted, validation } }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(req: Request) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = replanSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid replan.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const ctx = buildWorkspaceAutopilotContext(auth.session, req);
  const allowed = new Set(discoverCapabilitiesForActor(ctx).map((c) => c.id));
  const validation = validatePlanDag(parsed.data.newSteps as PlanStepDraft[], (id) => allowed.has(id));
  if (!validation.valid) {
    return NextResponse.json({ ok: false, error: validation.errors.join('; '), validation }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const res = await replanAutopilotPlan({
    planId: parsed.data.planId,
    ctx,
    newSteps: parsed.data.newSteps as PlanStepDraft[],
    validation,
    preservedCompletedStepIds: parsed.data.preservedCompletedStepIds,
  });
  return NextResponse.json(res, { status: res.ok ? 200 : 400, headers: { 'Cache-Control': 'no-store' } });
}

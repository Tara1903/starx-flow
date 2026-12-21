import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { AUTONOMY_LEVEL_META } from '@/lib/autopilot/types';
import { resolveEffectiveAutonomy } from '@/lib/autopilot/policyEngine';
import { buildWorkspaceAutopilotContext } from '@/lib/autopilot/workspaceContext';

const policySchema = z.object({
  maxAutonomyLevel: z.number().int().min(1).max(5),
  emergencyPaused: z.boolean().default(false),
  financialLimitCents: z.number().int().min(0).nullable().optional(),
  budgetCreditsMonthly: z.number().int().min(0).nullable().optional(),
  prohibitedCapabilities: z.array(z.string().max(120)).max(50).optional(),
  retryLimit: z.number().int().min(0).max(5).optional(),
  operatingHours: z
    .object({
      timezone: z.string().max(64).default('UTC'),
      startHour: z.number().int().min(0).max(23),
      endHour: z.number().int().min(0).max(23),
      days: z.array(z.number().int().min(0).max(6)).optional(),
    })
    .nullable()
    .optional(),
  explicitOptInConfirmed: z.boolean().optional(),
});

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const ctx = buildWorkspaceAutopilotContext(auth.session, req);
  const effective = await resolveEffectiveAutonomy(ctx, 'business.crm.list_leads', 'class_a_read', 1);

  if (!isSupabaseAdminConfigured) {
    return NextResponse.json(
      { ok: true, data: { policies: [], effective, levels: AUTONOMY_LEVEL_META, unavailable: true } },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { data } = await supabaseAdmin
    .from('autopilot_policies')
    .select('*')
    .or(`scope_level.eq.platform,organization_id.eq.${auth.session.organizationId}`)
    .order('created_at', { ascending: false })
    .limit(40);

  return NextResponse.json(
    { ok: true, data: { policies: data || [], effective, levels: AUTONOMY_LEVEL_META } },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: Request) {
  // Strictly OWNER role required to raise/modify organization autonomy policy
  const auth = await authenticateStaffRequest(req, { requiredRole: 'owner' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = policySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid policy.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  if (parsed.data.maxAutonomyLevel >= 3 && !parsed.data.explicitOptInConfirmed) {
    return NextResponse.json(
      { ok: false, error: 'Explicit activation confirmation required for Autonomy Level 3, 4, or 5.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: false, error: 'Database unavailable.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  const { data: existing } = await supabaseAdmin
    .from('autopilot_policies')
    .select('id, version')
    .eq('scope_level', 'organization')
    .eq('scope_ref', auth.session.organizationId)
    .eq('name', 'workspace_default_policy')
    .maybeSingle();

  const payload = {
    scope_level: 'organization',
    scope_ref: auth.session.organizationId,
    organization_id: auth.session.organizationId,
    name: 'workspace_default_policy',
    max_autonomy_level: parsed.data.maxAutonomyLevel,
    emergency_paused: parsed.data.emergencyPaused,
    financial_limit_cents: parsed.data.financialLimitCents ?? null,
    budget_credits_monthly: parsed.data.budgetCreditsMonthly ?? null,
    prohibited_capabilities: parsed.data.prohibitedCapabilities ?? [],
    retry_limit: parsed.data.retryLimit ?? 3,
    operating_hours_json: parsed.data.operatingHours ?? null,
    status: 'active',
    version: existing ? Number(existing.version || 1) + 1 : 1,
    updated_by: auth.session.user.id,
    updated_at: new Date().toISOString(),
  };

  const result = existing
    ? await supabaseAdmin.from('autopilot_policies').update(payload).eq('id', existing.id).select('*').single()
    : await supabaseAdmin.from('autopilot_policies').insert({ ...payload, created_by: auth.session.user.id }).select('*').single();

  if (result.error) {
    return NextResponse.json({ ok: false, error: result.error.message }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data: result.data }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(req: Request) {
  return POST(req);
}

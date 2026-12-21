import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { INDUSTRY_INTELLIGENCE_TEMPLATES, INTERNAL_AI_ROLE_TEMPLATES } from '@/lib/autopilot/rolesAndIndustries';

const roleSchema = z.object({
  roleKey: z.string().min(2).max(80),
  name: z.string().min(2).max(100),
  description: z.string().max(400).optional(),
  instructions: z.string().max(2000).optional(),
  industryTemplateKey: z.string().max(80).optional().nullable(),
  allowedCapabilities: z.array(z.string().max(120)).default([]),
  prohibitedCapabilities: z.array(z.string().max(120)).default([]),
  autonomyLevel: z.number().int().min(1).max(5).default(2),
  budgetCreditsMonthly: z.number().int().min(0).max(50000).default(100),
  status: z.enum(['active', 'paused', 'revoked']).default('paused'),
});

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  let profiles: unknown[] = [];
  if (isSupabaseAdminConfigured) {
    const { data } = await supabaseAdmin
      .from('autopilot_role_profiles')
      .select('*')
      .eq('organization_id', auth.session.organizationId)
      .order('created_at', { ascending: false });
    profiles = data || [];
  }
  return NextResponse.json(
    {
      ok: true,
      data: {
        roleTemplates: INTERNAL_AI_ROLE_TEMPLATES,
        industryTemplates: INDUSTRY_INTELLIGENCE_TEMPLATES,
        configuredProfiles: profiles,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: Request) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = roleSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid role profile.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: false, error: 'Database unavailable.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  const { data, error } = await supabaseAdmin
    .from('autopilot_role_profiles')
    .upsert(
      {
        organization_id: auth.session.organizationId,
        role_key: parsed.data.roleKey,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        instructions: parsed.data.instructions ?? null,
        industry_template_key: parsed.data.industryTemplateKey ?? null,
        allowed_capabilities: parsed.data.allowedCapabilities,
        prohibited_capabilities: parsed.data.prohibitedCapabilities,
        autonomy_level: parsed.data.autonomyLevel,
        budget_credits_monthly: parsed.data.budgetCreditsMonthly,
        status: parsed.data.status,
        updated_by: auth.session.user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id,role_key' }
    )
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data }, { headers: { 'Cache-Control': 'no-store' } });
}

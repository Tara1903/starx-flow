import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { ADDON_PRODUCTS, CANONICAL_PLANS, getConfiguredCreemProductId, PLAN_CATALOG_VERSION } from '@/lib/plans';

const OverrideSchema = z.object({
  action: z.enum(['grant_override', 'revoke_override']),
  organizationId: z.string().uuid(),
  resource: z.string().min(1).max(80).optional(),
  overrideValue: z.number().int().min(0).optional(),
  reason: z.string().min(3).max(300).optional(),
  expiresInDays: z.number().int().min(1).max(365).optional(),
  overrideId: z.string().uuid().optional(),
});

async function verifyPlatformAdmin(req: NextRequest): Promise<{ ok: true; userId: string } | { ok: false; res: NextResponse }> {
  if (!isSupabaseAdminConfigured) {
    return { ok: false, res: NextResponse.json({ error: 'Database unavailable' }, { status: 503 }) };
  }
  const token = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) {
    return { ok: false, res: NextResponse.json({ error: 'Administrator sign-in required' }, { status: 401 }) };
  }
  const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !user) {
    return { ok: false, res: NextResponse.json({ error: 'Administrator sign-in required' }, { status: 401 }) };
  }
  const { data: profile } = await supabaseAdmin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || profile.role !== 'admin') {
    return { ok: false, res: NextResponse.json({ error: 'Platform administrator role required' }, { status: 403 }) };
  }
  return { ok: true, userId: user.id };
}

export async function GET(req: NextRequest) {
  const admin = await verifyPlatformAdmin(req);
  if (!admin.ok) return admin.res;

  const creemMappings = (['single_platform', 'starter', 'growth', 'pro'] as const).map((tier) => ({
    planId: tier,
    monthlyConfigured: Boolean(getConfiguredCreemProductId(tier, 'monthly')),
    annualConfigured: Boolean(getConfiguredCreemProductId(tier, 'annual')),
  }));

  const [{ data: overrides }, { data: recentAddons }] = await Promise.all([
    supabaseAdmin.from('entitlement_overrides').select('*').order('created_at', { ascending: false }).limit(50),
    supabaseAdmin.from('subscription_addons').select('*').order('created_at', { ascending: false }).limit(50),
  ]);

  return NextResponse.json({
    success: true,
    catalogVersion: PLAN_CATALOG_VERSION,
    plans: Object.values(CANONICAL_PLANS),
    addons: ADDON_PRODUCTS,
    creemMappings,
    overrides: overrides || [],
    recentAddons: recentAddons || [],
  });
}

export async function POST(req: NextRequest) {
  const admin = await verifyPlatformAdmin(req);
  if (!admin.ok) return admin.res;

  const parsed = OverrideSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid commercial admin payload' }, { status: 400 });
  }

  const data = parsed.data;
  if (data.action === 'grant_override') {
    if (!data.resource || data.overrideValue === undefined || !data.reason) {
      return NextResponse.json({ error: 'resource, overrideValue, and reason are required' }, { status: 400 });
    }
    const expiresAt = data.expiresInDays
      ? new Date(Date.now() + data.expiresInDays * 86400_000).toISOString()
      : null;

    const { data: created, error } = await supabaseAdmin
      .from('entitlement_overrides')
      .insert({
        organization_id: data.organizationId,
        resource: data.resource,
        override_value: data.overrideValue,
        reason: data.reason,
        granted_by: admin.userId,
        expires_at: expiresAt,
      })
      .select('*')
      .single();
    if (error) {
      return NextResponse.json({ error: 'Failed to create entitlement override' }, { status: 500 });
    }
    return NextResponse.json({ success: true, override: created }, { status: 201 });
  }

  if (!data.overrideId) {
    return NextResponse.json({ error: 'overrideId is required to revoke' }, { status: 400 });
  }
  const { error } = await supabaseAdmin
    .from('entitlement_overrides')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', data.overrideId);
  if (error) {
    return NextResponse.json({ error: 'Failed to revoke override' }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}

import { NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { resolveEffectiveEntitlements } from '@/lib/entitlements/entitlementEngine';
import { ADDON_PRODUCTS, CANONICAL_PLANS, PLAN_CATALOG_VERSION, PLATFORM_CHANNELS } from '@/lib/plans';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET(request: Request) {
  const auth = await authenticateStaffRequest(request);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { organizationId } = auth.session;
  const supabase = supabaseAdmin;

  const { data: sub } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('organization_id', organizationId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: addons } = await supabase
    .from('subscription_addons')
    .select('addon_id, kind, resource, remaining_quantity, expires_at, status')
    .eq('organization_id', organizationId)
    .eq('status', 'active');

  const entitlements = resolveEffectiveEntitlements({
    organizationId,
    planId: sub?.plan_id ?? 'trial',
    selectedPlatform: sub?.selected_platform ?? null,
    status: sub?.status ?? 'trialing',
    trialEndsAt: sub?.trial_ends_at ?? null,
    gracePeriodEndsAt: sub?.grace_period_ends_at ?? null,
    currentPeriodEnd: sub?.current_period_end ?? null,
    isReviewerExempt: Boolean(sub?.is_reviewer_exempt),
    addons: (addons || []).map((a: any) => ({
      addonId: a.addon_id,
      kind: a.kind,
      resource: a.resource,
      remainingQuantity: a.remaining_quantity,
      expiresAt: a.expires_at,
      status: a.status,
    })),
  });

  return NextResponse.json({
    success: true,
    catalogVersion: PLAN_CATALOG_VERSION,
    entitlements,
    availablePlans: Object.values(CANONICAL_PLANS),
    availableAddons: ADDON_PRODUCTS,
    supportedPlatforms: PLATFORM_CHANNELS,
  });
}

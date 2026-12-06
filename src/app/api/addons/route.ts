import { NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { ADDON_PRODUCTS, ADDONS_CATALOG_VERSION, MIN_STANDALONE_PURCHASE_CENTS } from '@/lib/addonsCatalog';
import { quoteAddonCart } from '@/lib/entitlements/upgradeRecommender';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET(request: Request) {
  const auth = await authenticateStaffRequest(request);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  return NextResponse.json({
    success: true,
    version: ADDONS_CATALOG_VERSION,
    minStandalonePurchaseCents: MIN_STANDALONE_PURCHASE_CENTS,
    products: ADDON_PRODUCTS,
  });
}

export async function POST(request: Request) {
  const auth = await authenticateStaffRequest(request, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => ({}));
  const lines = Array.isArray(body?.lines) ? body.lines : [];

  const { data: sub } = await supabaseAdmin
    .from('subscriptions')
    .select('plan_id, selected_platform, status')
    .eq('organization_id', auth.session.organizationId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const quote = quoteAddonCart(
    lines,
    sub?.plan_id ?? 'trial',
    sub?.selected_platform ?? null,
    sub?.status === 'read_only' || sub?.status === 'expired',
  );

  return NextResponse.json({ success: quote.valid, ...quote }, { status: quote.valid ? 200 : 400 });
}

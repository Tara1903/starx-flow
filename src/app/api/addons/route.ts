import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { ADDON_PRODUCTS, ADDONS_CATALOG_VERSION, MIN_STANDALONE_PURCHASE_CENTS } from '@/lib/addonsCatalog';
import { quoteAddonCart } from '@/lib/entitlements/upgradeRecommender';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const CartSchema = z.object({
  lines: z.array(z.object({ productId: z.string().min(1).max(100), quantity: z.number().int().positive() }).strict())
    .min(1).max(ADDON_PRODUCTS.length),
}).strict();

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

  const cart = CartSchema.safeParse(await request.json().catch(() => null));
  if (!cart.success) return NextResponse.json({ error: 'Invalid add-on cart.' }, { status: 400 });

  const { data: sub, error } = await supabaseAdmin
    .from('subscriptions')
    .select('plan_id, selected_platform, status')
    .eq('organization_id', auth.session.organizationId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return NextResponse.json({ error: 'Billing eligibility is temporarily unavailable.' }, { status: 503 });

  const quote = quoteAddonCart(
    cart.data.lines,
    sub?.plan_id ?? 'trial',
    sub?.selected_platform ?? null,
    sub?.status !== 'active',
  );

  return NextResponse.json({ success: quote.valid, ...quote }, { status: quote.valid ? 200 : 400 });
}

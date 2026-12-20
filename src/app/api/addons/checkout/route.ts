import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { ADDON_PRODUCTS_BY_ID } from '@/lib/addonsCatalog';
import { quoteAddonCart } from '@/lib/entitlements/upgradeRecommender';
import { isCreemHostedUrl, resolveCreemConfig } from '@/lib/billing/creemClient';
import { loadOrganizationEntitlements } from '@/lib/entitlements/enforceEntitlement';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { normalizeBillingCycle } from '@/lib/plans';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';

export async function POST(request: Request) {
  try {
    const auth = await authenticateStaffRequest(request, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { user, organizationId, role } = auth.session;
    const salesGuard = await guardRestrictedSalesAccess(request, auth.session, 'billing_checkout');
    if (salesGuard) return salesGuard;
    if (role !== 'owner' || organizationId === user.id) {
      return NextResponse.json(
        { error: 'A workspace owner must select a verified workspace for add-on checkout.' },
        { status: 403 },
      );
    }
    if (!user.emailConfirmed) {
      return NextResponse.json({ error: 'Verify your account email before opening checkout.' }, { status: 403 });
    }

    const [{ data: sub }, entitlements] = await Promise.all([
      supabaseAdmin
        .from('subscriptions')
        .select('plan_id, billing_cycle, selected_platform, status')
        .eq('organization_id', organizationId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      loadOrganizationEntitlements(organizationId, { requireConfirmedRead: true }),
    ]);

    if (!entitlements.canPurchaseAddons) {
      return NextResponse.json(
        {
          error: 'An active paid subscription is required before purchasing add-ons.',
          code: 'ADDON_INELIGIBLE',
          lifecycleState: entitlements.lifecycleState,
        },
        { status: 403 },
      );
    }

    if (process.env.CREEM_ADDONS_LIVE_ENABLED !== 'true') {
      return NextResponse.json(
        { error: 'Add-on checkout is currently gated pending owner activation.' },
        { status: 503 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const lines = Array.isArray(body?.lines) ? body.lines : [];
    if (lines.length !== 1) {
      return NextResponse.json(
        { error: 'Select one eligible add-on SKU per checkout session (quantity controls supported).' },
        { status: 400 },
      );
    }

    const quote = quoteAddonCart(
      lines,
      entitlements.planId,
      entitlements.selectedPlatform,
      entitlements.isReadOnly,
    );
    if (!quote.valid) {
      return NextResponse.json({ error: quote.errors[0] || 'Add-on checkout validation failed.' }, { status: 400 });
    }

    const line = lines[0];
    const product = ADDON_PRODUCTS_BY_ID[String(line.productId)];
    const quantity = Number(line.quantity);
    const billingCycle = normalizeBillingCycle(sub?.billing_cycle);
    const creemProductId =
      product?.kind === 'recurring_capacity' && billingCycle === 'annual'
        ? product.creemAnnualProductId
        : product?.creemProductId;

    if (!product || !product.enabled || !creemProductId) {
      return NextResponse.json(
        { error: 'Selected add-on is not enabled or mapped for live checkout.' },
        { status: 400 },
      );
    }

    const config = resolveCreemConfig();
    if (config.mode === 'test') {
      return NextResponse.json(
        { error: 'Live add-on product IDs cannot be sent to Creem test mode. Configure dedicated test add-on products first.' },
        { status: 400 },
      );
    }
    const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://starx-flow.runs-on.dev').replace(/\/+$/, '');
    const res = await fetch(`${config.baseUrl}/v1/checkouts`, {
      method: 'POST',
      headers: {
        'x-api-key': config.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        product_id: creemProductId,
        units: quantity,
        request_id: `sxf-addon:${organizationId}:${product.id}:${crypto.randomUUID()}`,
        customer: { email: user.email },
        success_url: `${appUrl}/dashboard?section=settings&addon_checkout=success`,
        metadata: {
          organization_id: organizationId,
          user_id: user.id,
          addon_id: product.id,
          quantity: String(quantity),
          billing_cycle: product.kind === 'consumption_pack' ? 'one_time' : billingCycle,
        },
      }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !isCreemHostedUrl(json?.checkout_url) || !json?.id) {
      return NextResponse.json(
        { error: json?.message || 'Failed to initiate Creem add-on checkout.' },
        { status: 502 },
      );
    }

    return NextResponse.json({
      success: true,
      checkoutId: json.id,
      url: json.checkout_url,
      productId: creemProductId,
      addonId: product.id,
      quantity,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to initiate add-on checkout.' },
      { status: err?.status || 500 },
    );
  }
}

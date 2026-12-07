import { NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import {
  isPaidPlan,
  isSinglePlatformChannelAvailable,
  normalizePlanId,
  PLATFORM_CHANNEL_LABELS,
  PLATFORM_CHANNELS,
  type PlatformChannel,
} from '@/lib/plans';
import { BillingAccessError, startWorkspaceCheckout } from '@/lib/billing/billingService';
import { CreemApiError } from '@/lib/billing/creemClient';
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
        { error: 'A workspace owner must select a verified workspace for billing.' },
        { status: 403 },
      );
    }

    const body: unknown = await request.json().catch(() => null);
    const bodyObj = body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};

    const planIdRaw = typeof bodyObj.planId === 'string' ? bodyObj.planId : null;
    const normalizedPlan = normalizePlanId(planIdRaw);
    if (!isPaidPlan(normalizedPlan)) {
      return NextResponse.json(
        { error: 'Select a valid paid subscription plan.' },
        { status: 400 },
      );
    }

    if (!user.emailConfirmed) {
      return NextResponse.json({ error: 'Verify your account email before opening checkout.' }, { status: 403 });
    }

    const billingCycleRaw = bodyObj.billingCycle === undefined ? 'monthly' : bodyObj.billingCycle;
    if (billingCycleRaw !== 'monthly' && billingCycleRaw !== 'annual') {
      return NextResponse.json({ error: 'Select monthly or annual billing.' }, { status: 400 });
    }
    let selectedPlatform: PlatformChannel | undefined;
    if (normalizedPlan === 'single_platform') {
      const rawPlatform = typeof bodyObj.selectedPlatform === 'string' ? bodyObj.selectedPlatform.trim().toLowerCase() : '';
      if (!PLATFORM_CHANNELS.includes(rawPlatform as PlatformChannel)) {
        return NextResponse.json(
          { error: 'Select one valid communication platform (whatsapp, instagram, messenger, email, or web_chat).' },
          { status: 400 },
        );
      }
      selectedPlatform = rawPlatform as PlatformChannel;
      if (!isSinglePlatformChannelAvailable(selectedPlatform)) {
        return NextResponse.json(
          {
            error: `${PLATFORM_CHANNEL_LABELS[selectedPlatform]} is awaiting Meta provider approval and cannot be purchased for Single Platform yet. Select Web Chat or Email, or choose Starter, Growth, or Pro.`,
          },
          { status: 409 },
        );
      }
    }
    const discountCode = typeof bodyObj.discountCode === 'string' ? bodyObj.discountCode : undefined;
    const appUrl = (
      process.env.APP_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'https://starx-flow.runs-on.dev'
    ).replace(/\/+$/, '');

    const session = await startWorkspaceCheckout({
      actor: {
        userId: user.id,
        email: user.email || '',
        organizationId,
        role,
      },
      planId: normalizedPlan,
      billingCycle: billingCycleRaw,
      selectedPlatform,
      originUrl: appUrl,
      successUrl: `${appUrl}/dashboard?payment=success&provider=creem`,
      discountCode,
    });

    return NextResponse.json({
      url: session.url,
      checkoutId: session.checkoutId,
      productId: session.productId,
      planId: session.planId,
      billingCycle: session.billingCycle,
      mode: session.mode,
    });
  } catch (err: unknown) {
    if (err instanceof BillingAccessError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof CreemApiError) {
      return NextResponse.json(
        { error: sanitizeClientError(err, 'Failed to initiate Creem checkout') },
        { status: err.status >= 400 && err.status < 600 ? err.status : 502 },
      );
    }
    console.error('[Creem Checkout Error]:', err);
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to initiate Creem checkout') },
      { status: 500 },
    );
  }
}

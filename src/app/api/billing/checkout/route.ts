import { NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { isPaidPlan, normalizePlanId } from '@/lib/plans';
import { BillingAccessError, startWorkspaceCheckout } from '@/lib/billing/billingService';
import { CreemApiError } from '@/lib/billing/creemClient';

export async function POST(request: Request) {
  try {
    const auth = await authenticateStaffRequest(request, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { user, organizationId, role } = auth.session;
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
        { error: 'Invalid plan selected. Must be one of: starter, growth, pro' },
        { status: 400 },
      );
    }

    if (!user.emailConfirmed) {
      return NextResponse.json({ error: 'Verify your account email before opening checkout.' }, { status: 403 });
    }

    const billingCycleRaw = typeof bodyObj.billingCycle === 'string' ? bodyObj.billingCycle : 'monthly';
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

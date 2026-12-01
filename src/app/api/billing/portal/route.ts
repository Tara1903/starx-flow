import { NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { BillingAccessError, openWorkspaceBillingPortal } from '@/lib/billing/billingService';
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

    const portal = await openWorkspaceBillingPortal({
      userId: user.id,
      email: user.email || '',
      organizationId,
      role,
    });

    return NextResponse.json({ url: portal.url, mode: portal.mode });
  } catch (err: unknown) {
    if (err instanceof BillingAccessError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof CreemApiError) {
      return NextResponse.json(
        { error: sanitizeClientError(err, 'Failed to open customer billing portal') },
        { status: err.status >= 400 && err.status < 600 ? err.status : 502 },
      );
    }
    console.error('[Creem Customer Portal Error]:', err);
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to open customer billing portal') },
      { status: 500 },
    );
  }
}

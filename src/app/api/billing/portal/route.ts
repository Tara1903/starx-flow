import { NextResponse } from 'next/server';
import { polar } from '@/lib/polar';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function POST(request: Request) {
  try {
    const auth = await authenticateStaffRequest(request, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { user, organizationId, role } = auth.session;
    if (role !== 'owner' || organizationId === user.id) {
      return NextResponse.json({ error: 'Select a verified owner workspace for billing.' }, { status: 403 });
    }
    const { data: subscription, error: subscriptionError } = await supabaseAdmin.from('subscriptions')
      .select('id').eq('organization_id', organizationId).eq('user_id', user.id)
      .eq('billing_provider', 'polar').order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (subscriptionError) throw subscriptionError;
    if (!subscription) return NextResponse.json({ error: 'No billing record for this workspace.' }, { status: 404 });

    const appUrl = (
      process.env.APP_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'https://starx-flow.runs-on.dev'
    ).replace(/\/+$/, '');

    try {
      const session = await polar.customerSessions.create({
        external_customer_id: user.id,
        return_url: `${appUrl}/dashboard`,
      });

      return NextResponse.json({ url: session.customer_portal_url });
    } catch (portalErr: any) {
      console.warn('[Polar Customer Portal] Session creation notice:', portalErr?.message);

      if (
        portalErr?.message?.includes('not found') ||
        portalErr?.message?.includes('does not exist') ||
        portalErr?.status === 404 ||
        portalErr?.status === 422
      ) {
        return NextResponse.json(
          {
            error:
              'No active billing record found in Polar yet. Please subscribe to a plan first to access the billing portal.',
          },
          { status: 404 }
        );
      }

      throw portalErr;
    }
  } catch (err: unknown) {
    console.error('[Polar Customer Portal Error]:', err);
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to open customer billing portal') },
      { status: 500 }
    );
  }
}

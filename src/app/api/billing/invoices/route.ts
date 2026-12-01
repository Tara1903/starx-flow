import { NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { BillingAccessError, listWorkspaceInvoices } from '@/lib/billing/billingService';

export async function GET(request: Request) {
  try {
    const auth = await authenticateStaffRequest(request, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { user, organizationId, role } = auth.session;
    if (organizationId === user.id) {
      return NextResponse.json({ invoices: [] });
    }
    const invoices = await listWorkspaceInvoices({
      userId: user.id,
      email: user.email || '',
      organizationId,
      role,
    });

    return NextResponse.json({ invoices });
  } catch (err: unknown) {
    if (err instanceof BillingAccessError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('[Billing Invoices Error]:', err);
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to load workspace invoices') },
      { status: 500 },
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { InstagramAdapter } from '@/lib/integrations/instagram/instagramAdapter';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { organizationId } = auth.session;
  const salesGuard = await guardRestrictedSalesAccess(req, auth.session, 'outbound_messaging');
  if (salesGuard) return salesGuard;
  const body = await req.json().catch(() => ({}));

  const { recipientIgsid, text, messageTag, isInternal, role } = body;

  if (isInternal === true) {
    return NextResponse.json(
      { error: 'Security Violation: Internal notes must never be dispatched to external Instagram customers.' },
      { status: 400 }
    );
  }

  if (messageTag === 'HUMAN_AGENT' && role && role !== 'human') {
    return NextResponse.json(
      { error: 'Security Violation: Meta HUMAN_AGENT tag is restricted to human staff replies only.' },
      { status: 403 }
    );
  }

  if (!recipientIgsid || !text) {
    return NextResponse.json(
      { error: 'Recipient IGSID and message text are required.' },
      { status: 400 }
    );
  }

  try {
    const adapter = new InstagramAdapter();
    const result = await adapter.sendMessage({
      organizationId,
      recipientIgsid,
      text,
      messageTag,
      actorRole: 'human',
      isInternal: false,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    const msg = String(err?.message || 'Failed to send Instagram message');
    const status = msg.includes('SECURITY VIOLATION')
      ? 403
      : msg.includes('Policy Violation')
        ? 409
        : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

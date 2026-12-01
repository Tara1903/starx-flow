import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { ResendEmailAdapter } from '@/lib/integrations/email/resendEmailAdapter';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { organizationId } = auth.session;
  if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) {
    return NextResponse.json({ error: 'Email delivery is unavailable' }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));

  const { to, subject, html, text, inReplyTo, conversationId, leadId, isInternal } = body;

  if (isInternal === true) {
    return NextResponse.json(
      { error: 'Security Violation: Internal notes must never be dispatched to external email recipients.' },
      { status: 400 }
    );
  }

  if (!to || !subject || (!html && !text)) {
    return NextResponse.json(
      { error: 'Missing required email fields (to, subject, and html or text)' },
      { status: 400 }
    );
  }

  if (conversationId) {
    if (!isValidUuid(conversationId) || typeof to !== 'string') {
      return NextResponse.json({ error: 'Invalid email conversation reference' }, { status: 400 });
    }
    const { data: conversation, error } = await supabaseAdmin.from('conversations')
      .select('id, customer_email, channel').eq('id', conversationId)
      .eq('organization_id', organizationId).maybeSingle();
    if (error || !conversation || conversation.channel !== 'Email'
      || conversation.customer_email?.toLowerCase() !== to.toLowerCase()) {
      return NextResponse.json({ error: 'Email conversation does not belong to this workspace or recipient' }, { status: 403 });
    }
  }
  if (leadId) {
    if (!isValidUuid(leadId)) return NextResponse.json({ error: 'Invalid lead reference' }, { status: 400 });
    const { data: lead, error } = await supabaseAdmin.from('leads')
      .select('id').eq('id', leadId).eq('organization_id', organizationId).maybeSingle();
    if (error || !lead) return NextResponse.json({ error: 'Lead does not belong to this workspace' }, { status: 403 });
  }

  try {
    const adapter = new ResendEmailAdapter();
    const result = await adapter.sendEmail({
      organizationId,
      to,
      subject,
      html,
      text,
      inReplyTo,
      conversationId,
      leadId,
      isInternal: false,
      requireProvider: true,
    });

    return NextResponse.json(result);
  } catch (err: unknown) {
    return NextResponse.json({ error: sanitizeClientError(err, 'Email delivery failed') }, { status: 502 });
  }
}

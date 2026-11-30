import { NextRequest, NextResponse } from 'next/server';
import { ResendEmailAdapter } from '@/lib/integrations/email/resendEmailAdapter';
import { receiveResendEmail } from '@/lib/integrations/email/receiveResendEmail';

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const adapter = new ResendEmailAdapter();

  const isValidSignature = adapter.verifyWebhookSignature(rawBody, req.headers);
  if (!isValidSignature) {
    return NextResponse.json({ error: 'Invalid Svix webhook signature' }, { status: 401 });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Malformed JSON payload' }, { status: 400 });
  }

  try {
    if (payload?.type === 'email.received') {
      const status = await receiveResendEmail(payload.data, rawBody);
      return NextResponse.json({ status }, { status: status === 'quarantined' ? 202 : 200 });
    }
    if (payload?.type === 'email.bounced' || payload?.type === 'email.complained') {
      const result = await adapter.processInboundWebhook(payload);
      return NextResponse.json({ status: result.status }, { status: result.status === 'quarantined' ? 202 : 200 });
    }
    return NextResponse.json({ status: 'acknowledged' });
  } catch {
    console.error('[Resend Webhook] Processing failed.');
    return NextResponse.json({ error: 'Email webhook processing failed' }, { status: 500 });
  }
}

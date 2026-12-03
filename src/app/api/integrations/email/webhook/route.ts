import { NextRequest, NextResponse } from 'next/server';
import { ResendEmailAdapter } from '@/lib/integrations/email/resendEmailAdapter';
import { receiveResendEmail } from '@/lib/integrations/email/receiveResendEmail';
import { readEmailPayload } from '@/lib/integrations/email/readEmailPayload';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

const maxNotificationBytes = 256 * 1024;

const deliveryRank: Record<string, number> = { sent: 1, delayed: 2, delivered: 3, bounced: 4, failed: 5 };

async function reconcileDeliveryStatus(payload: any) {
  if (!isSupabaseAdminConfigured) return 0;
  const emailId = typeof payload?.data?.email_id === 'string'
    ? payload.data.email_id
    : typeof payload?.data?.id === 'string' ? payload.data.id : '';
  if (!emailId) return 0;
  const nextStatus = payload.type === 'email.delivered'
    ? 'delivered'
    : payload.type === 'email.delivery_delayed'
      ? 'delayed'
      : payload.type === 'email.bounced'
        ? 'bounced'
        : payload.type === 'email.complained'
          ? 'failed'
          : 'sent';
  const { data: rows, error } = await supabaseAdmin.from('messages')
    .select('id,status').eq('external_message_id', emailId).limit(25);
  // Delivery webhooks are acknowledgements from Resend; an unavailable inbox
  // projection must not cause repeated provider retries. The next status event
  // can reconcile the row once the database is available again.
  if (error) {
    console.warn('[Resend Webhook] Delivery status could not be reconciled.');
    return 0;
  }
  let updated = 0;
  for (const row of rows ?? []) {
    if ((deliveryRank[nextStatus] || 0) <= (deliveryRank[String(row.status)] || 0)) continue;
    const { error: updateError } = await supabaseAdmin.from('messages').update({ status: nextStatus })
      .eq('id', row.id).eq('external_message_id', emailId);
    if (updateError) {
      console.warn('[Resend Webhook] Delivery status update failed.');
      continue;
    }
    updated++;
  }
  const { data: sequenceRows, error: sequenceError } = await supabaseAdmin.from('crm_sequence_email_deliveries')
    .select('id,status').eq('provider_message_id', emailId).limit(25);
  if (!sequenceError) {
    for (const row of sequenceRows || []) {
      if ((deliveryRank[nextStatus] || 0) <= (deliveryRank[String(row.status)] || 0)) continue;
      const { error: updateError } = await supabaseAdmin.from('crm_sequence_email_deliveries')
        .update({ status: nextStatus, status_updated_at: new Date().toISOString() })
        .eq('id', row.id).eq('provider_message_id', emailId);
      if (!updateError) updated++;
    }
  }
  return updated;
}

export async function POST(req: NextRequest) {
  if (!['svix-id', 'svix-timestamp', 'svix-signature'].every(header => req.headers.get(header))) {
    return NextResponse.json({ error: 'Invalid Svix webhook signature' }, { status: 401 });
  }
  let rawBody: string | null;
  try {
    rawBody = await readEmailPayload(req.body, maxNotificationBytes);
  } catch {
    return NextResponse.json({ error: 'Unable to read email notification' }, { status: 400 });
  }
  if (rawBody === null) return NextResponse.json({ error: 'Email notification is too large' }, { status: 413 });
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
      if (status === 'quarantined') console.warn('[Resend Webhook] Received email did not pass intake validation.');
      return NextResponse.json({ status }, { status: status === 'quarantined' ? 202 : 200 });
    }
    if (payload?.type === 'email.sent' || payload?.type === 'email.delivered' || payload?.type === 'email.delivery_delayed') {
      const updated = await reconcileDeliveryStatus(payload);
      return NextResponse.json({ status: 'delivery_reconciled', updated });
    }
    if (payload?.type === 'email.bounced' || payload?.type === 'email.complained') {
      await reconcileDeliveryStatus(payload);
      const result = await adapter.processInboundWebhook(payload);
      return NextResponse.json({ status: result.status }, { status: result.status === 'quarantined' ? 202 : 200 });
    }
    return NextResponse.json({ status: 'acknowledged' });
  } catch {
    console.error('[Resend Webhook] Processing failed.');
    return NextResponse.json({ error: 'Email webhook processing failed' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { FacebookMessengerAdapter } from '@/lib/ingestion/adapters/facebookMessengerAdapter';
import { IngestionGateway } from '@/lib/ingestion';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

const STATUS_RANK: Record<string, number> = {
  sending: 1,
  sent: 2,
  delivered: 3,
  read: 4,
  failed: 5,
};

async function syncMessengerReceiptStatuses(payload: any): Promise<number> {
  if (!isSupabaseAdminConfigured || payload?.object !== 'page' || !Array.isArray(payload?.entry)) {
    return 0;
  }

  let updated = 0;
  for (const entry of payload.entry) {
    const pageId = String(entry?.id || '').trim();
    const events = Array.isArray(entry?.messaging) ? entry.messaging : [];
    if (!pageId || events.length === 0) continue;

    // Only apply receipt updates inside the tenant that owns this Page
    const hasReceipt = events.some((ev: any) => ev?.delivery || ev?.read);
    if (!hasReceipt) continue;

    const { data: account } = await supabaseAdmin
      .from('connected_accounts')
      .select('organization_id')
      .eq('provider', 'messenger')
      .eq('account_identifier', pageId)
      .eq('status', 'connected')
      .maybeSingle();

    const organizationId = account?.organization_id;
    if (!organizationId) continue;

    for (const ev of events) {
      if (ev?.delivery?.mids && Array.isArray(ev.delivery.mids) && ev.delivery.mids.length > 0) {
        const ts = ev.delivery.watermark
          ? new Date(Number(ev.delivery.watermark)).toISOString()
          : new Date().toISOString();

        const { data: rows } = await supabaseAdmin
          .from('messages')
          .select('id, status')
          .eq('organization_id', organizationId)
          .in('external_message_id', ev.delivery.mids);

        for (const row of rows || []) {
          if ((STATUS_RANK[row.status || 'sent'] || 0) >= STATUS_RANK.delivered) continue;
          const { error } = await supabaseAdmin
            .from('messages')
            .update({ status: 'delivered', status_updated_at: ts })
            .eq('id', row.id);
          if (!error) updated++;
        }
      }

      if (ev?.read?.watermark && ev?.sender?.id) {
        const psid = String(ev.sender.id).trim();
        const readIso = new Date(Number(ev.read.watermark)).toISOString();

        const { data: conv } = await supabaseAdmin
          .from('conversations')
          .select('id')
          .eq('organization_id', organizationId)
          .eq('channel', 'Messenger')
          .eq('customer_phone', psid)
          .maybeSingle();

        if (conv?.id) {
          const { error } = await supabaseAdmin
            .from('messages')
            .update({ status: 'read', status_updated_at: readIso })
            .eq('conversation_id', conv.id)
            .eq('direction', 'outbound')
            .in('status', ['sending', 'sent', 'delivered'])
            .lte('created_at', readIso);
          if (!error) updated++;
        }
      }
    }
  }

  return updated;
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');

  const adapter = new FacebookMessengerAdapter();
  const challengeRes = adapter.verifyWebhookChallenge({ mode, token, challenge });

  if (challengeRes.isValid && challengeRes.challenge) {
    return new NextResponse(challengeRes.challenge, {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    });
  }

  return NextResponse.json({ error: 'Forbidden: Verification token mismatch' }, { status: 403 });
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const adapter = new FacebookMessengerAdapter();

  const auth = await adapter.authenticate(req as any, rawBody);
  if (!auth.authorized) {
    return NextResponse.json({ error: 'Unauthorized: Invalid HMAC signature' }, { status: 401 });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Malformed JSON' }, { status: 400 });
  }

  try {
    const statusesUpdated = await syncMessengerReceiptStatuses(payload);

    const canonicalEvent = await adapter.normalize(payload);
    if (!canonicalEvent) {
      return NextResponse.json({ ok: true, statusesUpdated }, { status: 200 });
    }

    // Record interaction to open 24h Meta window
    if (canonicalEvent.organizationId && canonicalEvent.sender.externalUserId) {
      await FacebookMessengerAdapter.recordCustomerInteraction(
        canonicalEvent.organizationId,
        canonicalEvent.sender.externalUserId
      );
    }

    const result = await IngestionGateway.process(canonicalEvent);

    // If an AI reply was generated and external delivery is needed:
    if (result.success && result.replyText && canonicalEvent.organizationId && canonicalEvent.sender.externalUserId) {
      try {
        const sendRes = await adapter.sendMessage({
          organizationId: canonicalEvent.organizationId,
          recipientPsid: canonicalEvent.sender.externalUserId,
          text: result.replyText,
        });
        if (sendRes?.success && sendRes?.messageId && result.conversationId && isSupabaseAdminConfigured) {
          const { data: latestOutbound } = await supabaseAdmin
            .from('messages')
            .select('id')
            .eq('conversation_id', result.conversationId)
            .eq('direction', 'outbound')
            .is('external_message_id', null)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

          if (latestOutbound?.id) {
            await supabaseAdmin
              .from('messages')
              .update({
                external_message_id: sendRes.messageId,
                status: 'sent',
                status_updated_at: new Date().toISOString(),
              })
              .eq('id', latestOutbound.id);
          }
        }
      } catch (err: any) {
        console.warn('[Facebook Messenger Outbound Send Warning]:', err.message);
      }
    }

    return NextResponse.json({ ...result, statusesUpdated }, { status: 200 });
  } catch (err: any) {
    console.error('[Facebook Messenger Webhook Error]:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { IngestionGateway } from '@/lib/ingestion';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { AIProvider } from '@/lib/ai/provider';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

export async function OPTIONS() {
  return new NextResponse('ok', { headers: corsHeaders });
}

/**
 * 1. Meta Webhook Verification (GET)
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const VERIFY_TOKEN = process.env.META_VERIFY_TOKEN;
  if (!VERIFY_TOKEN || !token) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const expectedBuf = Buffer.from(VERIFY_TOKEN, 'utf8');
  const providedBuf = Buffer.from(token, 'utf8');
  const tokensMatch =
    expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (mode === 'subscribe' && tokensMatch) {
    console.log('[WhatsApp Webhook] Verification successful');
    return new NextResponse(challenge || '', { status: 200 });
  }

  return new NextResponse('Forbidden', { status: 403 });
}

/**
 * 2. Inbound WhatsApp Message Handler (POST)
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const adapter = IngestionGateway.getAdapter('whatsapp');

    if (!adapter) {
      console.error('[WhatsApp Webhook] Critical: WhatsApp adapter unavailable in IngestionGateway');
      return new NextResponse('Service Unavailable', { status: 503, headers: corsHeaders });
    }

    // Authenticate HMAC signature with strict fail-closed enforcement
    const auth = await adapter.authenticate(request, rawBody);
    if (!auth.authorized) {
      console.warn('[WhatsApp Webhook Security] Authentication rejected:', auth.reason);
      return new NextResponse('Forbidden: Invalid signature or missing configuration', {
        status: 403,
        headers: corsHeaders,
      });
    }

    let body: any;
    try {
      body = JSON.parse(rawBody);
    } catch {
      console.warn('[WhatsApp Webhook] Malformed non-JSON payload received');
      return new NextResponse('Bad Request: Malformed JSON', { status: 400, headers: corsHeaders });
    }

    const canonicalEvent = await adapter.normalize(body);

    if (!canonicalEvent) {
      // Event may be a delivery receipt or status update, acknowledge with 200 OK
      return new NextResponse('ok', { status: 200, headers: corsHeaders });
    }

    // Optional zero-telephony-cost WhatsApp voice note transcription before AI orchestration
    const audioAttachment = canonicalEvent.message.attachments?.find(
      (att) => att.type === 'audio' && String(att.url || '').startsWith('meta-media://')
    );
    if (audioAttachment) {
      const mediaId = String(audioAttachment.url).replace('meta-media://', '').trim();
      const mediaPhoneId = canonicalEvent.metadata?.phoneNumberId;
      let mediaToken = process.env.META_ACCESS_TOKEN;

      if (isSupabaseAdminConfigured && mediaPhoneId) {
        const { data: chRows } = await supabaseAdmin
          .from('connected_channels')
          .select('credentials')
          .eq('channel_key', 'WhatsApp')
          .eq('is_connected', true)
          .eq('credentials->>phone_number_id', mediaPhoneId)
          .limit(1);
        if (chRows?.[0]?.credentials?.access_token) {
          mediaToken = chRows[0].credentials.access_token;
        }
      }

      if (mediaId && mediaToken && !mediaToken.includes('your_')) {
        try {
          const metaRes = await fetch(`https://graph.facebook.com/v19.0/${encodeURIComponent(mediaId)}`, {
            headers: { Authorization: `Bearer ${mediaToken}` },
            signal: AbortSignal.timeout(4000),
          });
          if (metaRes.ok) {
            const metaJson = await metaRes.json();
            if (metaJson?.url) {
              const binRes = await fetch(metaJson.url, {
                headers: { Authorization: `Bearer ${mediaToken}` },
                signal: AbortSignal.timeout(6000),
              });
              if (binRes.ok) {
                const buf = Buffer.from(await binRes.arrayBuffer());
                if (buf.length > 0 && buf.length <= 4 * 1024 * 1024) {
                  const transcript = await AIProvider.transcribeAudio(
                    buf.toString('base64'),
                    audioAttachment.mimeType || 'audio/ogg'
                  );
                  if (transcript) {
                    canonicalEvent.message.text = `[Voice Note Transcript]: ${transcript}`;
                  }
                }
              }
            }
          }
        } catch {
          // Non-blocking fallback to default audio attachment text
        }
      }
    }

    // Process through central Ingestion Gateway (handles idempotency, CRM resolution, and AI)
    const result = await IngestionGateway.process(canonicalEvent);

    if (!result.success && result.status !== 'duplicate') {
      console.error('[WhatsApp Webhook] Ingestion failed:', result.error);
    }

    // Outbound reply back to customer via Meta Graph API if active credentials available
    const phoneNumberId = canonicalEvent.metadata?.phoneNumberId;
    const from = canonicalEvent.sender.phone?.replace('+', '') || canonicalEvent.sender.identifier.replace('+', '');
    const replyText = result.replyText;

    if (replyText && phoneNumberId && from) {
      const { data: channelData } = await supabaseAdmin
        .from('connected_channels')
        .select('user_id, credentials')
        .eq('channel_key', 'WhatsApp')
        .eq('is_connected', true)
        .eq('credentials->>phone_number_id', phoneNumberId)
        .limit(1);

      let matchedChannelToken: string | undefined;
      let matchedUserId: string | undefined;
      if (channelData && channelData.length > 0) {
        matchedUserId = channelData[0].user_id;
        if (channelData[0].credentials?.access_token) {
          matchedChannelToken = channelData[0].credentials.access_token;
        }
      }

      const candidateTokens = Array.from(
        new Set([matchedChannelToken, process.env.META_ACCESS_TOKEN].filter((t): t is string => Boolean(t && !t.includes('your_'))))
      );

      let delivered = false;
      let lastGraphError: string | null = null;

      for (const token of candidateTokens) {
        try {
          const sendRes = await fetch(`https://graph.facebook.com/v19.0/${phoneNumberId}/messages`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: from,
              type: 'text',
              text: { body: replyText },
            }),
          });

          if (sendRes.ok) {
            delivered = true;
            break;
          }

          const errBody = await sendRes.text().catch(() => '');
          lastGraphError = `HTTP ${sendRes.status}: ${errBody.slice(0, 300)}`;
          console.error('[WhatsApp Webhook] Graph API send rejected:', lastGraphError);

          // Only retry with fallback token on auth/session expiry errors (HTTP 401 / OAuth code 190)
          if (sendRes.status !== 401 && !errBody.includes('"code":190')) {
            break;
          }
        } catch (sendErr: any) {
          lastGraphError = sendErr?.message || 'Network exception';
          console.error('[WhatsApp Webhook] Graph API send error:', sendErr);
        }
      }

      if (!delivered && lastGraphError && matchedUserId) {
        await supabaseAdmin.from('execution_logs').insert({
          user_id: matchedUserId,
          type: 'system',
          channel: 'WhatsApp',
          message: `[Outbound Delivery Failed] ${lastGraphError}`,
        });
      }
    }

    return new NextResponse('ok', { status: 200, headers: corsHeaders });
  } catch (err: any) {
    console.error('[WhatsApp Webhook error]:', err);
    return new NextResponse('Internal Server Error', { status: 500, headers: corsHeaders });
  }
}

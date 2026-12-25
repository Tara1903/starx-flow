import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { IngestionGateway } from '@/lib/ingestion';
import { WhatsAppAdapter } from '@/lib/ingestion/adapters/whatsappAdapter';
import {
  WhatsAppCloudProvider,
  normalizeWhatsAppDigits,
} from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import type { WhatsAppWebhookStatusEvent } from '@/lib/integrations/whatsapp/types';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { AIProvider } from '@/lib/ai/provider';
import { executeBundledAiOperation } from '@/lib/usage/aiTurnLifecycle';
import { loadOrganizationEntitlements } from '@/lib/entitlements/enforceEntitlement';
import { isValidUuid } from '@/lib/crm/organizationHelper';

const ALLOWED_VOICE_NOTE_MIMES = new Set([
  'audio/ogg',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/aac',
  'audio/amr',
  'audio/wav',
  'audio/webm',
]);

function normalizeAudioMime(raw?: string | null): string {
  return String(raw || 'audio/ogg').split(';')[0].trim().toLowerCase();
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-hub-signature-256',
};

const STATUS_RANK: Record<string, number> = {
  sending: 0,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: 2,
};

function hashPayload(input: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(input ?? {})).digest('hex');
}

/**
 * Atomically claims a webhook event ID in provider_webhook_events to guarantee cross-instance idempotency.
 */
async function claimDurableWebhookEvent(params: {
  provider: 'whatsapp' | 'whatsapp_status';
  eventId: string;
  organizationId: string | null;
  eventType: string;
  rawPayload: unknown;
}): Promise<{ claimed: boolean }> {
  if (!isSupabaseAdminConfigured || !params.eventId) {
    return { claimed: true };
  }

  try {
    const { error } = await supabaseAdmin.from('provider_webhook_events').insert({
      organization_id: params.organizationId && isValidUuid(params.organizationId) ? params.organizationId : null,
      provider: params.provider,
      event_id: params.eventId,
      event_type: params.eventType,
      payload_hash: hashPayload(params.rawPayload),
      status: 'processed',
      raw_payload: params.rawPayload as any,
      processed_at: new Date().toISOString(),
    });

    if (!error) return { claimed: true };
    if (error.code === '23505') return { claimed: false };
    console.warn('[WhatsApp Webhook] Durable idempotency insert warning:', error.message);
    return { claimed: true };
  } catch {
    return { claimed: true };
  }
}

async function claimVoiceNote(organizationId: string, eventId: string, payload: unknown) {
  const claimedAt = new Date().toISOString();
  const payloadHash = hashPayload(payload);
  const { data: inserted, error } = await supabaseAdmin.from('provider_webhook_events').insert({
    provider: 'whatsapp',
    event_id: eventId,
    event_type: 'voice_note',
    organization_id: organizationId,
    payload_hash: payloadHash,
    status: 'received',
    processed_at: claimedAt,
  }).select('id').single();
  if (!error && inserted) return { claimedAt, operationId: inserted.id as string };
  if (!error) throw new Error('Could not verify voice note claim.');
  if (error.code !== '23505') throw error;

  const staleBefore = new Date(Date.now() - 5 * 60_000).toISOString();
  const { data, error: retryError } = await supabaseAdmin.from('provider_webhook_events')
    .update({ status: 'received', processed_at: claimedAt, error_message: null })
    .eq('provider', 'whatsapp').eq('event_id', eventId).eq('organization_id', organizationId)
    .eq('event_type', 'voice_note').eq('payload_hash', payloadHash)
    .or(`status.eq.failed,and(status.eq.received,processed_at.lt.${staleBefore})`)
    .select('id').maybeSingle();
  if (retryError) throw retryError;
  if (data) return { claimedAt, operationId: data.id as string };
  const { data: existing, error: lookupError } = await supabaseAdmin.from('provider_webhook_events')
    .select('status').eq('provider', 'whatsapp').eq('event_id', eventId).eq('organization_id', organizationId)
    .eq('event_type', 'voice_note').eq('payload_hash', payloadHash).maybeSingle();
  if (lookupError) throw lookupError;
  // Keep provider retries enabled if the earlier processing attempt is still in flight.
  if (existing?.status === 'received') throw new Error('Voice note is being processed.');
  return null;
}

async function readPersistedVoiceNote(organizationId: string, eventId: string) {
  const { data, error } = await supabaseAdmin.from('messages')
    .select('id, conversations!inner(organization_id,channel)')
    .eq('conversations.organization_id', organizationId).eq('conversations.channel', 'WhatsApp')
    .eq('external_message_id', eventId).eq('direction', 'inbound').limit(1).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

async function finishVoiceNote(organizationId: string, eventId: string, claimedAt: string, persisted: boolean) {
  const { data, error } = await supabaseAdmin.from('provider_webhook_events')
    .update({
      status: persisted ? 'processed' : 'failed',
      error_message: persisted ? null : 'Voice note message was not persisted.',
      processed_at: new Date().toISOString(),
    })
    .eq('provider', 'whatsapp').eq('event_id', eventId).eq('organization_id', organizationId)
    .eq('event_type', 'voice_note').eq('status', 'received').eq('processed_at', claimedAt)
    .select('id').maybeSingle();
  if (error || !data) throw new Error('Could not record the voice note result.');
}

/**
 * Applies Meta delivery/read/failed status updates with monotonic ordering protection
 * against out-of-order and duplicate webhook deliveries.
 */
async function processStatusUpdate(statusEvt: WhatsAppWebhookStatusEvent): Promise<void> {
  const ws = await WhatsAppCloudProvider.resolveWebhookWorkspace(statusEvt.phoneNumberId);
  const statusEventKey = `${statusEvt.messageId}:${statusEvt.status}:${statusEvt.timestamp}`;
  const { claimed } = await claimDurableWebhookEvent({
    provider: 'whatsapp_status',
    eventId: statusEventKey,
    organizationId: ws.organizationId,
    eventType: `status_${statusEvt.status}`,
    rawPayload: statusEvt.rawPayload,
  });
  if (!claimed) return;

  if (ws.organizationId) {
    await WhatsAppCloudProvider.recordApiTelemetry(ws.organizationId, {
      ok: statusEvt.status !== 'failed',
      lastWebhookAt: new Date().toISOString(),
      ...(statusEvt.error
        ? { error: `Delivery failed (${statusEvt.error.code || 'unknown'}): ${statusEvt.error.title || statusEvt.error.message || ''}` }
        : {}),
    });
  }

  if (!isSupabaseAdminConfigured || !statusEvt.messageId) return;

  try {
    let { data: rows } = await supabaseAdmin
      .from('messages')
      .select('id, conversation_id, status')
      .eq('external_message_id', statusEvt.messageId)
      .limit(5);

    if (!rows || rows.length === 0) {
      await new Promise((r) => setTimeout(r, 800));
      const retryRes = await supabaseAdmin
        .from('messages')
        .select('id, conversation_id, status')
        .eq('external_message_id', statusEvt.messageId)
        .limit(5);
      rows = retryRes.data;
    }

    if (!rows || rows.length === 0) return;

    for (const row of rows) {
      if (ws.organizationId || ws.userId) {
        const { data: convo } = await supabaseAdmin
          .from('conversations')
          .select('user_id, organization_id')
          .eq('id', row.conversation_id)
          .maybeSingle();
        if (convo) {
          const sameTenant =
            (ws.organizationId && convo.organization_id === ws.organizationId) ||
            (ws.userId && convo.user_id === ws.userId);
          if (!sameTenant) continue;
        }
      }

      const currentRank = STATUS_RANK[String(row.status || 'sent').toLowerCase()] ?? 1;
      const incomingRank = STATUS_RANK[statusEvt.status] ?? 1;

      // Never regress a 'read' or 'delivered' receipt back to 'sent'
      if (statusEvt.status !== 'failed' && incomingRank <= currentRank && row.status === statusEvt.status) {
        continue;
      }
      if (statusEvt.status === 'sent' && currentRank >= 2) {
        continue;
      }
      if (statusEvt.status === 'delivered' && row.status === 'read') {
        continue;
      }

      const errorText = statusEvt.error
        ? [statusEvt.error.title, statusEvt.error.message, statusEvt.error.details].filter(Boolean).join(' — ').slice(0, 500)
        : null;

      await supabaseAdmin
        .from('messages')
        .update({
          status: statusEvt.status,
          status_updated_at: statusEvt.timestamp,
          ...(statusEvt.status === 'failed'
            ? {
                error_code: statusEvt.error?.code !== undefined ? String(statusEvt.error.code) : null,
                error_message: errorText,
              }
            : {}),
        })
        .eq('id', row.id);
    }
  } catch (err: any) {
    console.warn('[WhatsApp Webhook] Status update skipped:', err?.message);
  }
}

export async function OPTIONS() {
  return new NextResponse('ok', { headers: corsHeaders });
}

/**
 * 1. Meta Webhook Verification Challenge (GET)
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const verifyToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || process.env.META_VERIFY_TOKEN;
  if (!verifyToken || !token) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const expectedBuf = Buffer.from(verifyToken, 'utf8');
  const providedBuf = Buffer.from(token, 'utf8');
  const tokensMatch =
    expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (mode === 'subscribe' && tokensMatch) {
    console.log('[WhatsApp Webhook] Verification successful');
    return new NextResponse(challenge || '', {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    });
  }

  return new NextResponse('Forbidden', { status: 403 });
}

/**
 * 2. Inbound WhatsApp Messages & Delivery Status Webhook (POST)
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const adapter = (IngestionGateway.getAdapter('whatsapp') as WhatsAppAdapter | undefined) || new WhatsAppAdapter();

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

    const batch = adapter.extractBatch(body);

    // Process asynchronous delivery / read / failure statuses first
    for (const statusEvt of batch.statuses) {
      await processStatusUpdate(statusEvt);
    }

    // Process inbound customer messages
    for (const canonicalEvent of batch.messages) {
      const phoneNumberId = canonicalEvent.metadata?.phoneNumberId || null;
      const displayPhoneNumber = canonicalEvent.metadata?.displayPhoneNumber || null;

      // Loop prevention: ignore self-echo payloads where sender equals our business phone
      const fromDigits = normalizeWhatsAppDigits(canonicalEvent.sender.phone || canonicalEvent.sender.identifier);
      const businessDigits = normalizeWhatsAppDigits(displayPhoneNumber || '');
      if (businessDigits && fromDigits && fromDigits === businessDigits) {
        continue;
      }

      const ws = await WhatsAppCloudProvider.resolveWebhookWorkspace(phoneNumberId);

      const audioAttachment = canonicalEvent.message.attachments?.find(
        (att) => att.type === 'audio' && String(att.url || '').startsWith('meta-media://')
      );
      const eventId = canonicalEvent.message.messageId;
      let voiceClaim: Awaited<ReturnType<typeof claimVoiceNote>> = null;
      if (audioAttachment) {
        if (!isSupabaseAdminConfigured || !isValidUuid(ws.organizationId) || !isValidUuid(ws.userId)) {
          throw new Error('Voice note could not be routed to a connected workspace.');
        }
        voiceClaim = await claimVoiceNote(ws.organizationId, eventId, canonicalEvent.message.rawPayload);
        if (!voiceClaim) continue;
        if (await readPersistedVoiceNote(ws.organizationId, eventId)) {
          await finishVoiceNote(ws.organizationId, eventId, voiceClaim.claimedAt, true);
          continue;
        }
      } else {
        const { claimed } = await claimDurableWebhookEvent({
          provider: 'whatsapp',
          eventId,
          organizationId: ws.organizationId,
          eventType: 'inbound_message',
          rawPayload: canonicalEvent.message.rawPayload,
        });
        if (!claimed) continue;
      }

      if (ws.organizationId) {
        await WhatsAppCloudProvider.recordApiTelemetry(ws.organizationId, {
          ok: true,
          lastWebhookAt: new Date().toISOString(),
        });
      }

      // Keep audio bytes transient and persist the transcript or review status with the message.
      let voiceNoteTranscriptionFailed = false;
      if (audioAttachment) {
        audioAttachment.transcriptionStatus = 'failed';
        voiceNoteTranscriptionFailed = true;
        canonicalEvent.message.text = '[Voice Note received — staff review required]';
        const mediaId = String(audioAttachment.url).replace('meta-media://', '').trim();
        if (mediaId) {
          try {
            if (!isValidUuid(ws.organizationId)) throw new Error('Voice note requires a verified workspace.');
            const entitlements = await loadOrganizationEntitlements(ws.organizationId, { requireConfirmedRead: true });
            if (entitlements.isReadOnly) throw new Error('Voice note requires an active workspace subscription.');
            const { buffer, metadata } = await WhatsAppCloudProvider.downloadMedia({
              mediaId,
              organizationId: ws.organizationId,
              userId: ws.userId,
              phoneNumberId,
              maxBytes: 4 * 1024 * 1024,
            });
            const normalizedMime = normalizeAudioMime(metadata.mimeType || audioAttachment.mimeType);
            if (!ALLOWED_VOICE_NOTE_MIMES.has(normalizedMime)) {
              audioAttachment.transcriptionStatus = 'unsupported_format';
              canonicalEvent.metadata = {
                ...canonicalEvent.metadata,
                transcriptionStatus: 'unsupported_format',
                audioRetention: 'transient_memory_only',
              };
              canonicalEvent.message.text =
                '[Voice Note received — unsupported audio format; staff review required]';
            } else if (buffer.length > 0) {
              if (!voiceClaim || !isValidUuid(ws.userId)) throw new Error('Voice note requires a durable execution claim.');
              const transcript = await executeBundledAiOperation({
                operationId: voiceClaim.operationId, organizationId: ws.organizationId, actorId: ws.userId,
              }, 'whatsapp_voice_notes', () => AIProvider.transcribeAudio(buffer.toString('base64'), normalizedMime),
              result => result ? 'completed' : 'fallback');
              if (transcript) {
                voiceNoteTranscriptionFailed = false;
                audioAttachment.transcriptionStatus = 'transcribed';
                audioAttachment.mimeType = normalizedMime;
                audioAttachment.fileSizeBytes = buffer.length;
                canonicalEvent.message.text = `[Voice Note Transcript]: ${transcript}`;
                canonicalEvent.metadata = {
                  ...canonicalEvent.metadata,
                  transcriptionStatus: 'transcribed',
                  audioMimeType: normalizedMime,
                  audioBytes: buffer.length,
                  audioRetention: 'transient_memory_only',
                };

              } else {
                audioAttachment.transcriptionStatus = 'provider_unavailable';
                canonicalEvent.metadata = {
                  ...canonicalEvent.metadata,
                  transcriptionStatus: 'provider_unavailable',
                  audioRetention: 'transient_memory_only',
                };
                canonicalEvent.message.text =
                  '[Voice Note received — automatic transcription unavailable; review audio attachment]';
              }
            }
          } catch (voiceErr: any) {
            voiceNoteTranscriptionFailed = true;
            canonicalEvent.metadata = {
              ...canonicalEvent.metadata,
              transcriptionStatus: 'failed',
              transcriptionError: String(voiceErr?.message || 'Media retrieval failed').slice(0, 200),
              audioRetention: 'transient_memory_only',
            };
            canonicalEvent.message.text =
              '[Voice Note received — automatic transcription failed; staff review required]';
          }
        }
      }

      const normalizedTextCmd = canonicalEvent.message.text.trim().toLowerCase();
      const isOptOutKeyword = ['stop', 'unsubscribe', 'opt out', 'opt-out', 'cancel'].includes(normalizedTextCmd);
      const isOptInKeyword = ['start', 'subscribe', 'opt in', 'opt-in', 'unstop'].includes(normalizedTextCmd);
      if (isOptOutKeyword && fromDigits) {
        await WhatsAppCloudProvider.recordOptOutStatus(ws.organizationId, fromDigits, true);
      } else if (isOptInKeyword && fromDigits) {
        await WhatsAppCloudProvider.recordOptOutStatus(ws.organizationId, fromDigits, false);
      }

      canonicalEvent.userId = ws.userId || canonicalEvent.userId || null;
      canonicalEvent.organizationId = ws.organizationId || canonicalEvent.organizationId || null;
      canonicalEvent.metadata = {
        ...canonicalEvent.metadata,
        skipAiReply: !ws.autonomousAiEnabled || voiceNoteTranscriptionFailed || isOptOutKeyword,
        ...(isOptOutKeyword ? { optOutRecorded: true } : {}),
        ...(isOptInKeyword ? { optInRecorded: true } : {}),
      };

      const result = await IngestionGateway.process(canonicalEvent);
      if (voiceClaim && ws.organizationId) {
        const persisted = result.organizationId === ws.organizationId && result.success &&
          await readPersistedVoiceNote(ws.organizationId, eventId);
        await finishVoiceNote(ws.organizationId, eventId, voiceClaim.claimedAt, persisted);
        if (!persisted) throw new Error('Voice note could not be persisted.');
      }
      if (!result.success && result.status !== 'duplicate') {
        console.error('[WhatsApp Webhook] Ingestion failed:', result.error);
      }

      // Autonomous outbound reply ONLY when explicitly enabled for the workspace/env
      const replyText = result.replyText?.trim();
      if (ws.autonomousAiEnabled && replyText && fromDigits) {
        try {
          const sendRes = await WhatsAppCloudProvider.sendTextMessage({
            organizationId: result.organizationId || ws.organizationId,
            userId: ws.userId,
            to: fromDigits,
            text: replyText,
            replyToMessageId: canonicalEvent.message.messageId,
            phoneNumberIdOverride: phoneNumberId || undefined,
            requireProvider: true,
          });

          if (isSupabaseAdminConfigured && result.conversationId && sendRes.messageId) {
            const { data: latestAiMsg } = await supabaseAdmin
              .from('messages')
              .select('id')
              .eq('conversation_id', result.conversationId)
              .eq('direction', 'outbound')
              .eq('role', 'ai')
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();

            if (latestAiMsg?.id) {
              await supabaseAdmin
                .from('messages')
                .update({
                  external_message_id: sendRes.messageId,
                  status: 'sent',
                  status_updated_at: new Date().toISOString(),
                })
                .eq('id', latestAiMsg.id);
            }
          }
        } catch (sendErr: any) {
          console.error('[WhatsApp Webhook] Autonomous outbound delivery failed:', sendErr?.message);
          if (isSupabaseAdminConfigured && ws.userId && isValidUuid(ws.userId)) {
            await supabaseAdmin.from('execution_logs').insert({
              user_id: ws.userId,
              organization_id: ws.organizationId || null,
              type: 'system',
              channel: 'WhatsApp',
              message: `[Outbound Delivery Failed] ${String(sendErr?.message || 'Error').slice(0, 300)}`,
            });
          }
        }
      }
    }

    return new NextResponse('ok', { status: 200, headers: corsHeaders });
  } catch (err: any) {
    console.error('[WhatsApp Webhook error]:', err);
    return new NextResponse('Internal Server Error', { status: 500, headers: corsHeaders });
  }
}

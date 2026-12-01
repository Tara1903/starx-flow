/**
 * StarX-Flow WhatsApp Cloud API Channel Adapter
 * Authenticates Meta Webhook HMAC-SHA256 signatures and normalizes WhatsApp messages & status updates.
 */

import crypto from 'crypto';
import { ChannelAdapter, CanonicalInboundEvent, CanonicalAttachment } from '../types';
import { normalizeWhatsAppE164 } from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import type { WhatsAppWebhookStatusEvent } from '@/lib/integrations/whatsapp/types';

export interface WhatsAppWebhookBatch {
  messages: CanonicalInboundEvent[];
  statuses: WhatsAppWebhookStatusEvent[];
}

export class WhatsAppAdapter implements ChannelAdapter {
  readonly channel = 'whatsapp' as const;

  /**
   * Authenticates incoming request using Meta's HMAC-SHA256 signature header.
   * Strictly enforces cryptographic integrity with fail-closed behavior across all environments.
   */
  async authenticate(request: Request, rawBody: string): Promise<{ authorized: boolean; reason?: string }> {
    const signature = request.headers.get('x-hub-signature-256');
    const appSecret = process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET;

    if (!appSecret || typeof appSecret !== 'string' || appSecret.trim() === '') {
      console.error('[WhatsApp Webhook Security] Fail-closed: WHATSAPP_APP_SECRET / META_APP_SECRET is not configured on server.');
      return {
        authorized: false,
        reason: 'Webhook verification secret not configured (fail closed)',
      };
    }

    if (!signature || typeof signature !== 'string') {
      return {
        authorized: false,
        reason: 'Missing x-hub-signature-256 header',
      };
    }

    const trimmedSig = signature.trim();
    if (!trimmedSig.startsWith('sha256=')) {
      return {
        authorized: false,
        reason: 'Malformed signature header: missing sha256= prefix',
      };
    }

    const providedHex = trimmedSig.slice(7).trim();
    if (providedHex.length !== 64 || !/^[0-9a-fA-F]{64}$/.test(providedHex)) {
      return {
        authorized: false,
        reason: 'Malformed signature header: invalid hex digest length or characters',
      };
    }

    try {
      const expectedHex = crypto
        .createHmac('sha256', appSecret)
        .update(rawBody, 'utf8')
        .digest('hex');

      const providedBuffer = Buffer.from(providedHex.toLowerCase(), 'hex');
      const expectedBuffer = Buffer.from(expectedHex.toLowerCase(), 'hex');

      if (
        providedBuffer.length !== expectedBuffer.length ||
        !crypto.timingSafeEqual(providedBuffer, expectedBuffer)
      ) {
        return {
          authorized: false,
          reason: 'Invalid HMAC signature',
        };
      }

      return { authorized: true };
    } catch (err: any) {
      return {
        authorized: false,
        reason: `Signature verification exception: ${err.message}`,
      };
    }
  }

  private normalizeSingleMessage(
    message: any,
    value: any,
    entryId: string | undefined,
    options?: { organizationId?: string; userId?: string }
  ): CanonicalInboundEvent | null {
    if (!message || !message.from) return null;

    const fromPhone = String(message.from);
    const formattedPhone = normalizeWhatsAppE164(fromPhone) || (fromPhone.startsWith('+') ? fromPhone : `+${fromPhone}`);
    const messageId = String(message.id || `wa-msg-${Date.now()}`);
    const phoneNumberId = value?.metadata?.phone_number_id ? String(value.metadata.phone_number_id) : undefined;
    const displayPhoneNumber = value?.metadata?.display_phone_number ? String(value.metadata.display_phone_number) : undefined;
    const replyToExternalId = message.context?.id ? String(message.context.id) : undefined;

    let messageText = '';
    const attachments: CanonicalAttachment[] = [];

    switch (message.type) {
      case 'text':
        messageText = message.text?.body || '';
        break;
      case 'button':
        messageText = message.button?.text || message.button?.payload || '[Button Reply]';
        break;
      case 'interactive':
        if (message.interactive?.button_reply) {
          messageText = message.interactive.button_reply.title || message.interactive.button_reply.id || '[Interactive Reply]';
        } else if (message.interactive?.list_reply) {
          messageText = message.interactive.list_reply.title || message.interactive.list_reply.id || '[List Selection]';
        } else {
          messageText = '[Interactive Message Received]';
        }
        break;
      case 'audio':
      case 'voice': {
        const audioObj = message.audio || message.voice;
        messageText = '[Voice Message Received]';
        if (audioObj?.id) {
          attachments.push({
            type: 'audio',
            url: `meta-media://${audioObj.id}`,
            mimeType: audioObj.mime_type || 'audio/ogg',
          });
        }
        break;
      }
      case 'image': {
        messageText = message.image?.caption || '[Image Received]';
        if (message.image?.id) {
          attachments.push({
            type: 'image',
            url: `meta-media://${message.image.id}`,
            mimeType: message.image.mime_type || 'image/jpeg',
          });
        }
        break;
      }
      case 'video': {
        messageText = message.video?.caption || '[Video Received]';
        if (message.video?.id) {
          attachments.push({
            type: 'video',
            url: `meta-media://${message.video.id}`,
            mimeType: message.video.mime_type || 'video/mp4',
          });
        }
        break;
      }
      case 'document': {
        const fname = message.document?.filename || 'Document';
        messageText = message.document?.caption || `[Document: ${fname}]`;
        if (message.document?.id) {
          attachments.push({
            type: 'document',
            url: `meta-media://${message.document.id}`,
            mimeType: message.document.mime_type || 'application/pdf',
            fileName: fname,
          });
        }
        break;
      }
      case 'sticker': {
        messageText = '[Sticker Received]';
        if (message.sticker?.id) {
          attachments.push({
            type: 'image',
            url: `meta-media://${message.sticker.id}`,
            mimeType: message.sticker.mime_type || 'image/webp',
          });
        }
        break;
      }
      case 'location': {
        const loc = message.location || {};
        const label = [loc.name, loc.address].filter(Boolean).join(' - ');
        messageText = label
          ? `[Location: ${label} (${loc.latitude}, ${loc.longitude})]`
          : `[Location: ${loc.latitude}, ${loc.longitude}]`;
        attachments.push({
          type: 'location',
          url: `https://maps.google.com/?q=${encodeURIComponent(`${loc.latitude},${loc.longitude}`)}`,
        });
        break;
      }
      case 'contacts': {
        const firstContact = Array.isArray(message.contacts) ? message.contacts[0] : null;
        const cName = firstContact?.name?.formatted_name || 'Contact Card';
        const cPhone = firstContact?.phones?.[0]?.phone || '';
        messageText = cPhone ? `[Shared Contact: ${cName} (${cPhone})]` : `[Shared Contact: ${cName}]`;
        break;
      }
      default:
        messageText = `[Unsupported message type: ${message.type || 'unknown'}]`;
    }

    const matchedContact = Array.isArray(value?.contacts)
      ? value.contacts.find((c: any) => String(c.wa_id) === fromPhone) || value.contacts[0]
      : null;
    const contactName = matchedContact?.profile?.name || `WhatsApp (${formattedPhone.slice(-4)})`;

    return {
      eventId: messageId,
      channel: 'whatsapp',
      organizationId: options?.organizationId || null,
      userId: options?.userId || null,
      sender: {
        name: contactName,
        identifier: formattedPhone,
        phone: formattedPhone,
        externalUserId: fromPhone,
        metadata: {
          waid: fromPhone,
          phoneNumberId,
          displayPhoneNumber,
        },
      },
      message: {
        messageId,
        text: messageText,
        timestamp: new Date(Number(message.timestamp) * 1000 || Date.now()).toISOString(),
        attachments: attachments.length > 0 ? attachments : undefined,
        rawPayload: message,
      },
      metadata: {
        phoneNumberId,
        displayPhoneNumber,
        businessAccountId: entryId,
        replyToExternalId,
        externalMessageId: messageId,
      },
      receivedAt: new Date().toISOString(),
    };
  }

  /**
   * Extracts ALL inbound messages and status callbacks from a Meta WhatsApp webhook payload.
   */
  extractBatch(
    rawPayload: any,
    options?: { organizationId?: string; userId?: string }
  ): WhatsAppWebhookBatch {
    const messages: CanonicalInboundEvent[] = [];
    const statuses: WhatsAppWebhookStatusEvent[] = [];

    if (!rawPayload || rawPayload.object !== 'whatsapp_business_account' || !Array.isArray(rawPayload.entry)) {
      return { messages, statuses };
    }

    for (const entry of rawPayload.entry) {
      const entryId = entry?.id ? String(entry.id) : undefined;
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];

      for (const change of changes) {
        const value = change?.value;
        if (!value) continue;

        const phoneNumberId = value.metadata?.phone_number_id ? String(value.metadata.phone_number_id) : null;

        if (Array.isArray(value.messages)) {
          for (const msg of value.messages) {
            const normalized = this.normalizeSingleMessage(msg, value, entryId, options);
            if (normalized) messages.push(normalized);
          }
        }

        if (Array.isArray(value.statuses)) {
          for (const st of value.statuses) {
            const stValue = String(st?.status || '').toLowerCase();
            if (!st?.id || !['sent', 'delivered', 'read', 'failed'].includes(stValue)) continue;
            const errObj = Array.isArray(st.errors) && st.errors.length > 0 ? st.errors[0] : undefined;
            statuses.push({
              messageId: String(st.id),
              recipientId: String(st.recipient_id || ''),
              status: stValue as 'sent' | 'delivered' | 'read' | 'failed',
              timestamp: new Date(Number(st.timestamp) * 1000 || Date.now()).toISOString(),
              phoneNumberId,
              businessAccountId: entryId || null,
              conversationId: st.conversation?.id ? String(st.conversation.id) : null,
              error: errObj
                ? {
                    code: typeof errObj.code === 'number' ? errObj.code : undefined,
                    title: errObj.title ? String(errObj.title) : undefined,
                    message: errObj.message ? String(errObj.message) : undefined,
                    details: errObj.error_data?.details ? String(errObj.error_data.details) : undefined,
                  }
                : undefined,
              rawPayload: st,
            });
          }
        }
      }
    }

    return { messages, statuses };
  }

  /**
   * Normalizes the first inbound Meta WhatsApp message into a CanonicalInboundEvent.
   */
  async normalize(
    rawPayload: any,
    options?: { organizationId?: string; userId?: string }
  ): Promise<CanonicalInboundEvent | null> {
    const batch = this.extractBatch(rawPayload, options);
    return batch.messages[0] || null;
  }
}

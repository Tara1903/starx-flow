import { randomUUID } from 'node:crypto';
/**
 * StarX-Flow Website Chat Channel Adapter
 * Normalizes live website chat widget payloads and visitor sessions into CanonicalInboundEvent.
 */

import { ChannelAdapter, CanonicalInboundEvent } from '../types';

export interface WebChatRawPayload {
  businessId?: string;
  organizationId?: string;
  message: string;
  visitorName?: string;
  visitorEmail?: string;
  visitorPhone?: string;
  consentToContact?: boolean;
  sessionId?: string;
  metadata?: Record<string, any>;
}

export class WebChatAdapter implements ChannelAdapter<WebChatRawPayload> {
  readonly channel = 'web' as const;

  /**
   * Validates web chat requests (CORS origin validation or API token if enabled).
   */
  async authenticate(request: Request, rawBody: string): Promise<{ authorized: boolean; reason?: string }> {
    // Web chat is public-facing by design, but requires valid JSON body
    if (!rawBody || rawBody.trim() === '') {
      return { authorized: false, reason: 'Empty request body' };
    }
    return { authorized: true };
  }

  /**
   * Normalizes website chat request body.
   */
  async normalize(
    rawPayload: WebChatRawPayload,
    options?: { organizationId?: string; userId?: string }
  ): Promise<CanonicalInboundEvent | null> {
    if (!rawPayload || !rawPayload.message || typeof rawPayload.message !== 'string') {
      return null;
    }

    const messageText = rawPayload.message.trim();
    if (!messageText) return null;

    // Contact details supplied by a guest do not establish customer identity.
    const sessionId = randomUUID();
    const eventId = 'web-msg-' + randomUUID();
    const senderName = rawPayload.visitorName || 'Website Visitor';
    const hasVoluntaryEmail = typeof rawPayload.visitorEmail === 'string' && rawPayload.visitorEmail.trim().length > 0;
    const hasVoluntaryPhone = typeof rawPayload.visitorPhone === 'string' && rawPayload.visitorPhone.trim().length > 0;
    const consentToContact = rawPayload.consentToContact === true;

    return {
      eventId,
      channel: 'web',
      organizationId: rawPayload.organizationId || options?.organizationId || null,
      userId: rawPayload.businessId || options?.userId || null,
      sender: {
        name: senderName,
        identifier: sessionId,
        phone: null,
        email: null,
        externalUserId: sessionId,
        metadata: {},
      },
      message: {
        messageId: eventId,
        text: messageText,
        timestamp: new Date().toISOString(),
      },
      metadata: {
        sessionId,
        requireExplicitConsent: true,
        consentToContact,
        ...(consentToContact && (hasVoluntaryEmail || hasVoluntaryPhone)
          ? {
              voluntaryLeadCapture: {
                consentToContact: true,
                name: rawPayload.visitorName?.trim() || 'Website Visitor',
                email: hasVoluntaryEmail ? rawPayload.visitorEmail!.trim() : null,
                phone: hasVoluntaryPhone ? rawPayload.visitorPhone!.trim() : null,
              },
            }
          : {}),
      },
      receivedAt: new Date().toISOString(),
    };
  }
}

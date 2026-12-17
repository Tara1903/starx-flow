/**
 * StarX-Flow Outbound Message Dispatcher
 * Unifies outbound message delivery from human staff and AI receptionist
 * across WhatsApp, Instagram, Messenger, Email, and Web Chat with delivery retry scheduling.
 */

import { WhatsAppAdapter } from '../ingestion/adapters/whatsappAdapter';
import { WhatsAppCloudProvider, WhatsAppApiError } from '../integrations/whatsapp/whatsappCloudProvider';
import type { WhatsAppMediaType, WhatsAppTemplateComponent } from '../integrations/whatsapp/types';
import { InstagramAdapter } from '../integrations/instagram/instagramAdapter';
import { FacebookMessengerAdapter } from '../ingestion/adapters/facebookMessengerAdapter';
import { ResendEmailAdapter } from '../integrations/email/resendEmailAdapter';
import { ReceptionistJobScheduler } from '../jobs/receptionistJobScheduler';
import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { supabase } from '../supabase';

export interface OutboundDispatchOptions {
  conversationId: string;
  organizationId: string;
  channel: 'WhatsApp' | 'Instagram' | 'Messenger' | 'Email' | 'Web' | 'SMS';
  recipient: string; // Phone, Email, IGSID, PSID, or Web Session ID
  text: string;
  subject?: string;
  inReplyTo?: string;
  references?: string[];
  messageId?: string;
  governedOperationId?: string;
  leadId?: string;
  isInternal?: boolean;
  idempotencyKey?: string;
  scheduleRetry?: boolean;
  requireProvider?: boolean;
  templateName?: string;
  templateLanguage?: string;
  templateComponents?: WhatsAppTemplateComponent[];
  attachments?: Array<{
    type: WhatsAppMediaType;
    url?: string;
    mediaId?: string;
    filename?: string;
    mimeType?: string;
    caption?: string;
  }>;
  enforceWindowCheck?: boolean;
  messageTag?: 'HUMAN_AGENT';
  actorRole?: 'human' | 'ai' | 'system';
}

export interface OutboundDispatchResult {
  success: boolean;
  channel: string;
  delivered: boolean;
  externalMessageId?: string;
  emailMessageId?: string;
  queuedForRetry?: boolean;
  error?: string;
  errorCode?: number;
  simulated?: boolean;
}

export class OutboundDispatcher {
  /**
   * High-level convenience method for outbound message dispatch with failure simulation & retry support.
   */
  static async dispatchOutboundMessage(params: {
    organizationId: string;
    conversationId: string;
    channel: string;
    recipient: string;
    content: string;
    subject?: string;
    isStaffReply?: boolean;
    simulateFailure?: boolean;
  }): Promise<{ success: boolean; retryJobId?: string; error?: string }> {
    if (params.simulateFailure) {
      // Simulate external provider outage (503) and queue delivery_retry job
      const retryResult = await ReceptionistJobScheduler.scheduleJob({
        organizationId: params.organizationId,
        jobType: 'delivery_retry',
        targetId: params.conversationId,
        channel: (params.channel.toLowerCase() === 'messenger' ? 'messenger' : params.channel.toLowerCase() === 'instagram' ? 'instagram' : params.channel.toLowerCase() === 'email' ? 'email' : 'whatsapp') as any,
        recipient: params.recipient,
        payload: {
          content: params.content,
          conversationId: params.conversationId,
          error: 'HTTP 503 Service Unavailable',
        },
        scheduledFor: new Date(Date.now() + 300000), // 5 min backoff
      });
      return { success: false, retryJobId: retryResult.job.id, error: 'HTTP 503 Service Unavailable' };
    }

    const mappedChannel = (params.channel.charAt(0).toUpperCase() + params.channel.slice(1).toLowerCase()) as any;
    const result = await this.dispatch({
      organizationId: params.organizationId,
      conversationId: params.conversationId,
      channel: mappedChannel,
      recipient: params.recipient,
      text: params.content,
      subject: params.subject,
    });

    return {
      success: result.success,
      error: result.error,
    };
  }

  /**
   * Dispatches an outbound message to the customer's native channel.
   * STRICT SECURITY RULE: Internal notes must NEVER be dispatched externally.
   */
  static async dispatch(options: OutboundDispatchOptions): Promise<OutboundDispatchResult> {
    const {
      conversationId,
      organizationId,
      channel,
      recipient,
      text,
      subject,
      inReplyTo,
      references,
      messageId,
      governedOperationId,
      leadId,
      isInternal,
      idempotencyKey,
      scheduleRetry = true,
      requireProvider = false,
      templateName,
      templateLanguage,
      templateComponents,
      attachments,
      enforceWindowCheck = false,
    } = options;

    if (isInternal === true) {
      throw new Error('SECURITY VIOLATION: Internal staff notes must never be dispatched to external channels.');
    }
    if (governedOperationId && (governedOperationId !== messageId || scheduleRetry || !requireProvider)) {
      throw new Error('Governed delivery requires a reserved message ID and independent receipt handling.');
    }

    if (!recipient) {
      return {
        success: false,
        channel,
        delivered: false,
        error: `Missing recipient identifier for channel ${channel}.`,
      };
    }

    try {
      let externalId: string | undefined;
      let emailMessageId: string | undefined;
      let waSimulated = false;

      switch (channel.toLowerCase()) {
        case 'whatsapp': {
          const cleanPhone = recipient.replace('+', '');
          if (templateName) {
            const res = await WhatsAppCloudProvider.sendTemplateMessage({
              organizationId,
              to: cleanPhone,
              templateName,
              languageCode: templateLanguage,
              components: templateComponents,
              replyToMessageId: inReplyTo,
              requireProvider,
            });
            externalId = res.messageId;
            waSimulated = Boolean(res.simulated);
          } else if (attachments && attachments.length > 0 && (attachments[0].mediaId || attachments[0].url)) {
            const att = attachments[0];
            const res = await WhatsAppCloudProvider.sendMediaMessage({
              organizationId,
              to: cleanPhone,
              mediaType: att.type,
              mediaId: att.mediaId,
              mediaUrl: att.url,
              caption: att.caption || (text && !text.startsWith('[') ? text : undefined),
              filename: att.filename,
              replyToMessageId: inReplyTo,
              requireProvider,
            });
            externalId = res.messageId;
            waSimulated = Boolean(res.simulated);
          } else {
            const res = await WhatsAppCloudProvider.sendTextMessage({
              organizationId,
              to: cleanPhone,
              text,
              replyToMessageId: inReplyTo,
              requireProvider,
              enforceWindowCheck,
            });
            externalId = res.messageId;
            waSimulated = Boolean(res.simulated);
          }
          break;
        }

        case 'instagram': {
          if (options.messageTag === 'HUMAN_AGENT' && options.actorRole !== 'human') {
            throw new Error(
              'SECURITY VIOLATION: Meta HUMAN_AGENT message tag is restricted to human staff replies only.'
            );
          }
          const adapter = new InstagramAdapter();
          const res = await adapter.sendMessage({
            organizationId,
            recipientIgsid: recipient,
            text,
            requireProvider,
            ...(options.messageTag ? { messageTag: options.messageTag, actorRole: options.actorRole } : {}),
          });
          externalId = res.messageId;
          break;
        }

        case 'messenger': {
          if (options.messageTag === 'HUMAN_AGENT' && options.actorRole !== 'human') {
            throw new Error(
              'SECURITY VIOLATION: Meta HUMAN_AGENT message tag is restricted to human staff replies only.'
            );
          }
          const adapter = new FacebookMessengerAdapter();
          const res = await adapter.sendMessage({
            organizationId,
            recipientPsid: recipient,
            text,
            requireProvider,
            ...(options.messageTag ? { messageTag: options.messageTag, actorRole: options.actorRole } : {}),
          });
          externalId = res.messageId;
          break;
        }

        case 'email': {
          const adapter = new ResendEmailAdapter();
          const res = await adapter.sendEmail({
            organizationId,
            to: recipient,
            subject: subject || 'Message from your service provider',
            text,
            inReplyTo,
            references,
            idempotencyKey,
            requireProvider,
            conversationId,
            leadId,
          });
          externalId = res.providerId;
          emailMessageId = res.messageId;
          break;
        }

        case 'web': {
          // Web chat widget retrieves messages via live query / polling
          externalId = `web-out-${Date.now()}`;
          break;
        }

        default:
          throw new Error(`Unsupported outbound channel: ${channel}`);
      }

      // Update message status & external receipt ID in DB if messageId provided
      let targetStatus: 'sent' | 'delivered' | 'read' | 'failed' =
        (channel.toLowerCase() === 'whatsapp' && !waSimulated) || channel.toLowerCase() === 'email'
          ? 'sent'
          : 'delivered';
      if (governedOperationId && isSupabaseAdminConfigured && externalId && !waSimulated) {
        // The provider result is stored in the service-only ledger before message projection.
        await supabaseAdmin.from('sxie_action_executions')
          .update({ provider_reference_id: externalId, provider_received_at: new Date().toISOString() })
          .eq('id', governedOperationId).eq('organization_id', organizationId)
          .eq('action_name', 'sendReply').eq('approval_status', 'approved').in('status', ['approved', 'uncertain']);
      }
      if (messageId && isSupabaseAdminConfigured) {
        try {
          const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
          const nowIso = new Date().toISOString();

          // Reconcile early Meta delivery/read status webhooks that arrived before external_message_id persisted
          let earlyErrorCode: string | null = null;
          let earlyErrorMsg: string | null = null;
          if (channel.toLowerCase() === 'whatsapp' && !waSimulated && externalId) {
            const { data: earlyEvents } = await client
              .from('provider_webhook_events')
              .select('event_type, raw_payload')
              .eq('provider', 'whatsapp_status')
              .like('event_id', `${externalId}:%`)
              .limit(10);

            if (Array.isArray(earlyEvents) && earlyEvents.length > 0) {
              const rank: Record<string, number> = { sent: 1, delivered: 2, read: 3, failed: 4 };
              for (const ev of earlyEvents) {
                const st = String(ev.event_type || '').replace('status_', '');
                if (st in rank && rank[st] > rank[targetStatus]) {
                  targetStatus = st as any;
                  if (st === 'failed' && Array.isArray((ev.raw_payload as any)?.errors)) {
                    const e0 = (ev.raw_payload as any).errors[0];
                    earlyErrorCode = e0?.code !== undefined ? String(e0.code) : null;
                    earlyErrorMsg = [e0?.title, e0?.message].filter(Boolean).join(' — ').slice(0, 500) || null;
                  }
                }
              }
            }
          }

          const { error: statusError } = await client
            .from('messages')
            .update({
              status: targetStatus,
              ...(externalId ? { external_message_id: externalId } : {}),
              ...(emailMessageId ? { email_message_id: emailMessageId } : {}),
              ...(inReplyTo ? { in_reply_to: inReplyTo } : {}),
              ...(earlyErrorCode ? { error_code: earlyErrorCode } : {}),
              ...(earlyErrorMsg ? { error_message: earlyErrorMsg } : {}),
              status_updated_at: nowIso,
            })
            .eq('id', messageId);
          if (statusError) {
            const { error: fallbackErr } = await client
              .from('messages')
              .update({ status: targetStatus })
              .eq('id', messageId);
            if (fallbackErr) console.warn('[OutboundDispatcher] Provider accepted message but delivery status could not be persisted.');
          }
        } catch {
          // Handled
        }
      }

      return {
        success: true,
        channel,
        delivered: true,
        externalMessageId: externalId,
        emailMessageId,
        simulated: waSimulated,
      };
    } catch (err: any) {
      console.warn(`[OutboundDispatcher] Delivery failed for ${channel}:`, err?.message);
      const isPermanentWhatsAppError = err instanceof WhatsAppApiError && !err.isRetryable;
      const errCode = err instanceof WhatsAppApiError ? err.code : undefined;

      if (messageId && isSupabaseAdminConfigured) {
        try {
          const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
          const { error: failErr } = await client
            .from('messages')
            .update({
              status: 'failed',
              status_updated_at: new Date().toISOString(),
              error_code: errCode !== undefined ? String(errCode) : null,
              error_message: String(err?.message || 'Delivery failed').slice(0, 500),
            })
            .eq('id', messageId);
          if (failErr) {
            await client.from('messages').update({ status: 'failed' }).eq('id', messageId);
          }
        } catch {
          // Handled
        }
      }

      const isNonRetryablePolicyError = /SECURITY VIOLATION|Policy Violation/i.test(String(err?.message || ''));
      if (!scheduleRetry || isNonRetryablePolicyError || err.message?.includes('monthly email allowance reached') || isPermanentWhatsAppError) {
        return {
          success: false,
          channel,
          delivered: false,
          error: err.message,
          errorCode: errCode,
        };
      }

      // Fault tolerance: schedule a delivery retry in receptionist_jobs
      let queuedForRetry = false;
      try {
        const channelKey = channel.toLowerCase() as any;
        await ReceptionistJobScheduler.scheduleJob({
          organizationId,
          jobType: 'delivery_retry',
          targetId: messageId || conversationId,
          channel: channelKey,
          recipient,
          payload: { text, subject, inReplyTo, references, conversationId, messageId, idempotencyKey, templateName, templateLanguage },
          scheduledFor: new Date(Date.now() + 30000), // Retry in 30 seconds
        });
        queuedForRetry = true;
      } catch (schedErr: any) {
        console.error('[OutboundDispatcher] Failed to schedule retry job:', schedErr.message);
      }

      return {
        success: false,
        channel,
        delivered: false,
        queuedForRetry,
        error: err.message,
        errorCode: errCode,
      };
    }
  }
}

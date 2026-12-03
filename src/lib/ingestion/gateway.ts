/**
 * StarX-Flow Shared Ingestion Gateway
 * Central orchestration gateway for all incoming multi-channel messages and events.
 */

import {
  CanonicalInboundEvent,
  IngestionResult,
  GatewayHealthStatus,
  IngestionChannel,
  ChannelAdapter,
} from './types';
import { IdempotencyManager } from './idempotency';
import { WhatsAppAdapter } from './adapters/whatsappAdapter';
import { WebChatAdapter } from './adapters/webChatAdapter';
import { EmailAdapter } from './adapters/emailAdapter';
import { InstagramAdapter } from './adapters/instagramAdapter';
import { FacebookMessengerAdapter } from './adapters/facebookMessengerAdapter';
import { AIOrchestrator } from '../ai/orchestrator';
import { queueAndroidAlert } from '../mobile/androidPushDelivery';
import { supabaseAdmin } from '../supabaseAdmin';
import { isValidUuid, resolveValidOrganizationId } from '../crm/organizationHelper';
import { CrmService } from '../crm/crmService';
import { WhatsAppCloudProvider } from '../integrations/whatsapp/whatsappCloudProvider';

export class IngestionGateway {
  private static startTime = Date.now();
  private static totalEventsProcessed = 0;
  private static duplicateEventsDropped = 0;
  private static latencyHistory: number[] = [];

  private static channelStats: Record<IngestionChannel, { active: boolean; lastReceivedAt: string | null; errorCount: number }> = {
    whatsapp: { active: true, lastReceivedAt: null, errorCount: 0 },
    web: { active: true, lastReceivedAt: null, errorCount: 0 },
    email: { active: true, lastReceivedAt: null, errorCount: 0 },
    instagram: { active: true, lastReceivedAt: null, errorCount: 0 },
    messenger: { active: true, lastReceivedAt: null, errorCount: 0 },
    phone: { active: true, lastReceivedAt: null, errorCount: 0 },
    sms: { active: true, lastReceivedAt: null, errorCount: 0 },
  };

  private static adapters: Record<string, ChannelAdapter> = {
    whatsapp: new WhatsAppAdapter(),
    web: new WebChatAdapter(),
    email: new EmailAdapter(),
    instagram: new InstagramAdapter(),
    messenger: new FacebookMessengerAdapter(),
  };

  /**
   * Retrieves registered adapter for a given channel.
   */
  static getAdapter(channel: string): ChannelAdapter | undefined {
    return this.adapters[channel.toLowerCase()];
  }

  /**
   * Central processor for canonical inbound events.
   */
  static async process(event: CanonicalInboundEvent): Promise<IngestionResult> {
    const startMs = Date.now();
    const eventId = event.eventId || event.message?.messageId || (event as any).messageId || `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const { channel, sender, message } = event;

    // 1. Idempotency Check & Duplicate Event Detection
    if (IdempotencyManager.isDuplicate(channel, eventId)) {
      this.duplicateEventsDropped += 1;
      return {
        success: true,
        status: 'duplicate',
        eventId,
        channel,
        processingTimeMs: Date.now() - startMs,
      };
    }

    try {
      // Mark as being processed
      IdempotencyManager.markProcessed(channel, eventId);

      // 2. Organization & User Identification
      const { userId: targetUserId, organizationId: targetOrgId } = await this.resolveTargetContext(event);
      if (!targetUserId) {
        throw new Error(`Unable to resolve organization or user for incoming ${channel} event.`);
      }

      if (channel === 'whatsapp' && (sender.phone || sender.identifier)) {
        await WhatsAppCloudProvider.recordInboundWindow(
          targetOrgId || event.organizationId,
          sender.phone || sender.identifier
        );
      }

      // Update Channel Telemetry
      if (this.channelStats[channel]) {
        this.channelStats[channel].lastReceivedAt = new Date().toISOString();
      }

      // 3. Delegate to AI Orchestrator (with CRM resolution, conversation threading, RAG, and AI response)
      const orchestratorChannelMap: Record<IngestionChannel, 'WhatsApp' | 'Instagram' | 'SMS' | 'Web' | 'Email' | 'Messenger'> = {
        whatsapp: 'WhatsApp',
        web: 'Web',
        email: 'Email',
        instagram: 'Instagram',
        messenger: 'Messenger',
        phone: 'SMS',
        sms: 'SMS',
      };

      const orchestratorResult = await AIOrchestrator.handleInboundMessage({
        userId: targetUserId,
        organizationId: targetOrgId || event.organizationId,
        channel: orchestratorChannelMap[channel] || 'Web',
        senderName: sender.name,
        senderPhone: sender.phone || undefined,
        senderEmail: sender.email || undefined,
        messageText: message.text,
        skipAiReply: event.metadata?.skipAiReply === true,
        externalMessageId: event.metadata?.externalMessageId || message.messageId,
        replyToExternalId: event.metadata?.replyToExternalId,
        metadata: {
          ...(event.metadata || {}),
          eventId,
          organizationId: targetOrgId || event.organizationId,
          attachments: message.attachments,
          rawPayload: message.rawPayload,
          externalUserId: sender.externalUserId || undefined,
          senderIdentifier: sender.identifier,
        },
      });

      // 4. Update Latency & Telemetry
      const duration = Date.now() - startMs;
      this.totalEventsProcessed += 1;
      this.latencyHistory.push(duration);
      if (this.latencyHistory.length > 100) this.latencyHistory.shift();

      const crmOrgId = targetOrgId || event.organizationId;
      if (crmOrgId && orchestratorResult.conversationId) {
        await queueAndroidAlert({
          organizationId: crmOrgId,
          entityId: orchestratorResult.conversationId,
          eventId: `${channel}:${eventId}`,
          eventType: orchestratorResult.aiResponse.requiresHumanHandoff ? 'human_handoff' : 'inbox_message',
          channel: orchestratorChannelMap[channel] || 'Web',
        }).catch(() => console.warn('[Ingestion] Could not queue Android inbox alert.'));
      }
      if (crmOrgId && orchestratorResult.leadId) {
        try {
          await CrmService.advanceLeadOnEvent({
            organizationId: crmOrgId,
            leadId: orchestratorResult.leadId,
            event: 'inbound_message',
            channel,
            title: `Inbound ${channel} message from ${sender.name || 'Customer'}`,
            body: message.text ? message.text.slice(0, 200) : undefined,
          });
        } catch {
          // Non-blocking CRM stage synchronization
        }
      }

      return {
        success: true,
        status: 'processed',
        eventId,
        channel,
        organizationId: targetOrgId || event.organizationId || null,
        conversationId: orchestratorResult.conversationId,
        leadId: orchestratorResult.leadId,
        replyText: orchestratorResult.aiResponse.replyText,
        requiresHumanHandoff: orchestratorResult.aiResponse.requiresHumanHandoff,
        sources: orchestratorResult.aiResponse.sources || [],
        suggestedAction: orchestratorResult.aiResponse.suggestedAction,
        processingTimeMs: duration,
      };
    } catch (err: any) {
      if (this.channelStats[channel]) {
        this.channelStats[channel].errorCount += 1;
      }

      // Allow retry on failure
      IdempotencyManager.clear(channel, eventId);

      return {
        success: false,
        status: 'error',
        eventId,
        channel,
        error: err.message || 'Unknown ingestion failure',
        processingTimeMs: Date.now() - startMs,
      };
    }
  }

  /**
   * Resolves target business user and organization ID from event or connected channels.
   */
  private static async resolveTargetContext(
    event: CanonicalInboundEvent
  ): Promise<{ userId: string | null; organizationId: string | null }> {
    let resolvedUserId = event.userId || null;
    let resolvedOrgId = event.organizationId || null;

    if (!resolvedUserId && event.channel === 'whatsapp' && event.metadata?.phoneNumberId) {
      const ws = await WhatsAppCloudProvider.resolveWebhookWorkspace(event.metadata.phoneNumberId);
      resolvedUserId = ws.userId;
      resolvedOrgId = resolvedOrgId || ws.organizationId;
    }

    if ((!resolvedUserId || resolvedUserId === resolvedOrgId) && resolvedOrgId) {
      if (isValidUuid(resolvedOrgId)) {
        const { data: members } = await supabaseAdmin
          .from('organization_members')
          .select('user_id, role')
          .eq('organization_id', resolvedOrgId)
          .order('created_at', { ascending: true })
          .limit(10);
        const preferredMember =
          members?.find((m: any) => m.role === 'owner') ||
          members?.find((m: any) => m.role === 'admin') ||
          members?.[0];
        resolvedUserId = preferredMember?.user_id || resolvedUserId || resolvedOrgId;
      } else {
        resolvedUserId = resolvedOrgId;
      }
    }

    if (!resolvedUserId) {
      return { userId: null, organizationId: null };
    }

    const dbOrgId = await resolveValidOrganizationId(resolvedUserId, resolvedOrgId);
    return {
      userId: resolvedUserId,
      organizationId: dbOrgId || resolvedOrgId || null,
    };
  }

  /**
   * Returns live health and performance metrics for the Ingestion Gateway.
   */
  static getHealthStatus(): GatewayHealthStatus {
    const avgLatency =
      this.latencyHistory.length > 0
        ? Math.round(this.latencyHistory.reduce((a, b) => a + b, 0) / this.latencyHistory.length)
        : 0;

    return {
      status: 'healthy',
      uptimeSeconds: Math.floor((Date.now() - this.startTime) / 1000),
      eventsProcessedTotal: this.totalEventsProcessed,
      duplicateEventsDropped: this.duplicateEventsDropped,
      averageLatencyMs: avgLatency,
      lastEventProcessedAt: this.latencyHistory.length > 0 ? new Date().toISOString() : null,
      channels: this.channelStats,
    };
  }
}

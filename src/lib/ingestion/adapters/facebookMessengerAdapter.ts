/**
 * StarX-Flow Facebook Messenger Channel Adapter
 * Implements Meta Graph API Messenger Webhooks (object: "page"), HMAC signature verification,
 * 24-hour messaging window enforcement, and outbound Graph API message delivery.
 */

import crypto from 'crypto';
import { ChannelAdapter, CanonicalInboundEvent } from '../types';
import { supabaseAdmin, isSupabaseAdminConfigured } from '../../supabaseAdmin';
import { supabase } from '../../supabase';
import { CredentialEncryption } from '../../security/encryption';
import { UsageService } from '../../usage/usageService';
import { getWhatsAppGraphVersion } from '../../integrations/whatsapp/whatsappCloudProvider';
import { assertNoDevMetaTokenInProduction } from '../../meta/metaEnvGuard';
import {
  computeMetaMessagingWindowStatus,
  type MetaMessagingWindowStatus,
} from '../../meta/windowStatus';

export interface MessengerSendOptions {
  organizationId: string;
  recipientPsid: string; // Page-Scoped ID
  text: string;
  isInternal?: boolean;
  requireProvider?: boolean;
  messageTag?: 'HUMAN_AGENT';
  actorRole?: 'human' | 'ai' | 'system';
}

export interface MessengerSendResult {
  success: boolean;
  messageId: string;
  recipientPsid: string;
  messageTag?: string;
  timestamp: string;
  error?: string;
}

export class FacebookMessengerAdapter implements ChannelAdapter {
  readonly channel = 'messenger' as any;

  private appSecret: string;
  private verifyToken: string;
  private isLiveConfigured: boolean;

  // In-memory simulation registry for sandbox testing & offline test suites
  private static simulatedSentMessages: MessengerSendResult[] = [];
  private static scopedCustomerWindowMap = new Map<string, number>(); // `${orgId}:messenger:${psid}` -> timestamp
  private static inMemoryConnectedPages = new Map<
    string,
    { organizationId: string; userId?: string; pageId: string; pageAccessToken: string }
  >();

  constructor() {
    this.appSecret = process.env.META_APP_SECRET || '';
    this.verifyToken =
      process.env.META_VERIFY_TOKEN ||
      (process.env.NODE_ENV !== 'production' ? 'starx_meta_verify_token_default' : '');
    this.isLiveConfigured = Boolean(this.appSecret && !this.appSecret.includes('placeholder'));
  }

  static clearSimulated(): void {
    this.simulatedSentMessages = [];
    this.scopedCustomerWindowMap.clear();
    this.inMemoryConnectedPages.clear();
  }

  static registerConnectedPage(page: {
    organizationId: string;
    userId?: string;
    pageId: string;
    pageAccessToken: string;
  }): void {
    this.inMemoryConnectedPages.set(page.pageId, page);
    this.inMemoryConnectedPages.set(`${page.organizationId}:${page.pageId}`, page);
  }

  static getSentMessages(): MessengerSendResult[] {
    return [...this.simulatedSentMessages];
  }

  /**
   * Verifies Meta Webhook Challenge (GET /api/integrations/facebook/webhook)
   */
  verifyWebhookChallenge(params: {
    mode?: string | null;
    token?: string | null;
    challenge?: string | null;
  }): { isValid: boolean; challenge?: string } {
    const { mode, token, challenge } = params;
    if (!this.verifyToken || !token || !challenge || mode !== 'subscribe') {
      return { isValid: false };
    }
    const providedBuf = Buffer.from(token, 'utf8');
    const expectedBuf = Buffer.from(this.verifyToken, 'utf8');
    if (providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      return { isValid: true, challenge };
    }
    return { isValid: false };
  }

  /**
   * Validates Meta Webhook HMAC-SHA256 signature (x-hub-signature-256).
   * Strictly fails closed when appSecret or signature is missing/malformed.
   */
  async authenticate(request: Request, rawBody: string): Promise<{ authorized: boolean; reason?: string }> {
    const signature = request.headers.get('x-hub-signature-256');
    if (!this.appSecret || this.appSecret.trim() === '') {
      return { authorized: false, reason: 'Webhook verification secret not configured (fail closed)' };
    }

    if (!signature || !signature.trim().startsWith('sha256=')) {
      return { authorized: false, reason: 'Missing or malformed x-hub-signature-256 header' };
    }

    const cleanSignature = signature.trim().slice(7).trim();
    if (cleanSignature.length !== 64 || !/^[0-9a-fA-F]{64}$/.test(cleanSignature)) {
      return { authorized: false, reason: 'Malformed signature header: invalid hex digest' };
    }

    try {
      const expectedSignature = crypto
        .createHmac('sha256', this.appSecret)
        .update(rawBody, 'utf8')
        .digest('hex');

      const providedBuffer = Buffer.from(cleanSignature.toLowerCase(), 'hex');
      const expectedBuffer = Buffer.from(expectedSignature.toLowerCase(), 'hex');

      const isValid =
        providedBuffer.length === expectedBuffer.length &&
        crypto.timingSafeEqual(providedBuffer, expectedBuffer);
      return { authorized: isValid, reason: isValid ? undefined : 'Invalid HMAC signature' };
    } catch (err: any) {
      return { authorized: false, reason: err.message };
    }
  }

  /**
   * Normalizes Meta Facebook Messenger Webhook payload (object: "page").
   */
  async normalize(
    rawPayload: any,
    options?: { organizationId?: string; userId?: string }
  ): Promise<CanonicalInboundEvent | null> {
    if (!rawPayload || rawPayload.object !== 'page') {
      return null;
    }

    const entry = rawPayload.entry?.[0];
    const messaging = entry?.messaging?.[0];
    const message = messaging?.message;

    if (!messaging || !message || message.is_echo) {
      return null;
    }

    const senderPsid = messaging.sender?.id; // Page Scoped ID
    const pageId = entry?.id || messaging.recipient?.id;
    const messageId = message.mid || `fb-msg-${Date.now()}`;
    const text = message.text || '[Attachment or Quick Reply Received]';

    // Resolve tenant strictly by Meta Page ID (DB with ambiguity fail-closed first, then in-memory registry)
    let resolvedOrgId: string | undefined = options?.organizationId;
    let resolvedUserId: string | undefined = options?.userId;
    if ((!resolvedOrgId || !resolvedUserId) && pageId) {
      let ambiguous = false;
      if (isSupabaseAdminConfigured) {
        try {
          const { data: accs } = await supabaseAdmin
            .from('connected_accounts')
            .select('organization_id, user_id')
            .eq('provider', 'messenger')
            .eq('account_identifier', String(pageId))
            .eq('status', 'connected')
            .limit(2);
          const distinctOrgs = Array.from(
            new Set((accs || []).map((row) => row.organization_id).filter(Boolean))
          );
          if (distinctOrgs.length > 1) {
            ambiguous = true;
            resolvedOrgId = undefined;
            resolvedUserId = undefined;
            console.warn(
              `[FacebookMessengerAdapter] Ambiguous account mapping: ${distinctOrgs.length} organizations linked to page ${pageId}. Routing rejected.`
            );
          } else if (accs?.[0]?.organization_id) {
            resolvedOrgId = resolvedOrgId || accs[0].organization_id;
            resolvedUserId = resolvedUserId || accs[0].user_id || undefined;
          }
        } catch {
          // Leave unresolved if DB query fails (never fall back cross-tenant)
        }
      }
      if (!ambiguous && (!resolvedOrgId || !resolvedUserId)) {
        const memPage = FacebookMessengerAdapter.inMemoryConnectedPages.get(pageId);
        if (memPage) {
          resolvedOrgId = resolvedOrgId || memPage.organizationId;
          resolvedUserId = resolvedUserId || memPage.userId;
        }
      }
    }

    return {
      eventId: messageId,
      channel: 'messenger' as any,
      organizationId: resolvedOrgId || null,
      userId: resolvedUserId || null,
      sender: {
        name: `Messenger User (${senderPsid ? senderPsid.slice(-4) : 'Guest'})`,
        identifier: `@fb_${senderPsid}`,
        externalUserId: senderPsid,
        metadata: {
          psid: senderPsid,
          pageId,
        },
      },
      message: {
        messageId,
        text,
        timestamp: new Date(messaging.timestamp || Date.now()).toISOString(),
        rawPayload: messaging,
      },
      metadata: {
        pageId,
        senderPsid,
      },
      receivedAt: new Date().toISOString(),
    };
  }

  /**
   * Evaluates Meta 24-hour messaging policy window for Facebook Messenger.
   */
  async isWithin24HourWindow(organizationId: string, recipientPsid: string): Promise<boolean> {
    if (!organizationId || !recipientPsid) {
      throw new Error('SECURITY VIOLATION: isWithin24HourWindow requires organizationId and recipientPsid.');
    }

    // 1. Check database customer_channel_windows
    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const { data: windowRecord } = await client
          .from('customer_channel_windows')
          .select('window_expires_at')
          .eq('organization_id', organizationId)
          .eq('provider', 'messenger')
          .eq('customer_channel_id', recipientPsid)
          .maybeSingle();

        if (windowRecord && windowRecord.window_expires_at) {
          return new Date(windowRecord.window_expires_at).getTime() > Date.now();
        }
      } catch {
        // Fallback
      }
    }

    // 2. In-memory check
    const key = `${organizationId}:messenger:${recipientPsid}`;
    const windowExpiresAt = FacebookMessengerAdapter.scopedCustomerWindowMap.get(key);
    if (windowExpiresAt) {
      return windowExpiresAt > Date.now();
    }

    return false;
  }

  /**
   * Records inbound customer interaction opening the 24-hour Meta service window.
   */
  static async recordCustomerInteraction(organizationId: string, recipientPsid: string, timestamp = Date.now()): Promise<void> {
    const expiresAt = timestamp + 24 * 60 * 60 * 1000;
    const key = `${organizationId}:messenger:${recipientPsid}`;
    this.scopedCustomerWindowMap.set(key, expiresAt);

    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        await client.from('customer_channel_windows').upsert(
          {
            organization_id: organizationId,
            provider: 'messenger',
            customer_channel_id: recipientPsid,
            last_inbound_at: new Date(timestamp).toISOString(),
            window_expires_at: new Date(expiresAt).toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'organization_id,provider,customer_channel_id' }
        );
      } catch {
        // Handled
      }
    }
  }

  /**
   * Evaluates Meta 24-hour standard window and 7-day HUMAN_AGENT eligibility for Messenger.
   * Scoped strictly by organizationId and recipientPsid.
   */
  async getWindowStatus(organizationId: string, recipientPsid: string): Promise<MetaMessagingWindowStatus> {
    if (!organizationId || !recipientPsid) {
      throw new Error(
        'SECURITY VIOLATION: getWindowStatus requires organizationId and recipientPsid. Unscoped window checks are prohibited.'
      );
    }

    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const { data: windowRecord } = await client
          .from('customer_channel_windows')
          .select('last_inbound_at, window_expires_at')
          .eq('organization_id', organizationId)
          .eq('provider', 'messenger')
          .eq('customer_channel_id', recipientPsid)
          .maybeSingle();

        if (windowRecord && (windowRecord.last_inbound_at || windowRecord.window_expires_at)) {
          return computeMetaMessagingWindowStatus({
            lastInboundMs: windowRecord.last_inbound_at
              ? new Date(windowRecord.last_inbound_at).getTime()
              : null,
            windowExpiresMs: windowRecord.window_expires_at
              ? new Date(windowRecord.window_expires_at).getTime()
              : null,
          });
        }
      } catch {
        // Fallback
      }
    }

    const key = `${organizationId}:messenger:${recipientPsid}`;
    const windowExpiresAt = FacebookMessengerAdapter.scopedCustomerWindowMap.get(key);
    return computeMetaMessagingWindowStatus({
      windowExpiresMs: typeof windowExpiresAt === 'number' ? windowExpiresAt : null,
    });
  }

  /**
   * Dispatches an outbound Facebook Messenger message.
   */
  async sendMessage(options: MessengerSendOptions): Promise<MessengerSendResult> {
    const { organizationId, recipientPsid, text, isInternal, requireProvider, messageTag, actorRole } = options;

    if (isInternal === true) {
      throw new Error('SECURITY VIOLATION: Internal staff notes must never be dispatched to external Messenger customers.');
    }

    if (messageTag === 'HUMAN_AGENT' && actorRole !== 'human') {
      throw new Error(
        'SECURITY VIOLATION: Meta HUMAN_AGENT message tag is restricted strictly to authenticated human staff replies. Automated AI or system replies are prohibited.'
      );
    }

    if (!recipientPsid || !organizationId) {
      throw new Error('organizationId and recipientPsid are required.');
    }

    // 1. Resolve workspace-scoped Page Access Token (never use global dev/customer fallback)
    assertNoDevMetaTokenInProduction();
    let pageAccessToken: string | undefined;
    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const { data: account } = await client
          .from('connected_accounts')
          .select('encrypted_credentials')
          .eq('organization_id', organizationId)
          .eq('provider', 'messenger')
          .eq('status', 'connected')
          .maybeSingle();

        if (account?.encrypted_credentials) {
          const creds = CredentialEncryption.decrypt(account.encrypted_credentials);
          pageAccessToken = creds.pageAccessToken || creds.accessToken;
        }
      } catch {
        // Handled
      }
    }

    if (!pageAccessToken) {
      for (const p of FacebookMessengerAdapter.inMemoryConnectedPages.values()) {
        if (p.organizationId === organizationId) {
          pageAccessToken = p.pageAccessToken;
          break;
        }
      }
    }

    if (!pageAccessToken) {
      throw new Error(`No connected Facebook Page found for organization "${organizationId}".`);
    }

    // 2. Check 24-hour standard / 7-day HUMAN_AGENT messaging window
    const windowStatus = await this.getWindowStatus(organizationId, recipientPsid);
    const inWindow = windowStatus.isOpen;
    if (messageTag === 'HUMAN_AGENT') {
      if (!inWindow && !windowStatus.humanAgentEligible) {
        throw new Error(
          'Meta Messaging Policy Violation: Both the 24-hour standard window and 7-day HUMAN_AGENT support window have elapsed for Facebook Messenger.'
        );
      }
    } else if (!inWindow) {
      throw new Error('Meta Messaging Policy Violation: 24-hour messaging window has elapsed for Facebook Messenger.');
    }

    const appliedTag = messageTag === 'HUMAN_AGENT' && !inWindow ? 'HUMAN_AGENT' : undefined;

    // 3. Dispatch (Mock vs Real API)
    if (!this.isLiveConfigured || pageAccessToken.startsWith('fb_simulated') || pageAccessToken.startsWith('EAA_test')) {
      if (requireProvider) throw new Error('Messenger provider is unavailable.');
      const simulatedResult: MessengerSendResult = {
        success: true,
        messageId: `fb-mid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        recipientPsid,
        ...(appliedTag ? { messageTag: appliedTag } : {}),
        timestamp: new Date().toISOString(),
      };
      FacebookMessengerAdapter.simulatedSentMessages.push(simulatedResult);

      await UsageService.recordUsage({
        userId: organizationId,
        organizationId,
        metricType: 'messenger_messages' as any,
        quantity: 1,
      });

      return simulatedResult;
    }

    // Real Meta Call (normalized Graph API version + Bearer Authorization header)
    const graphVer = getWhatsAppGraphVersion();
    const graphPayload: Record<string, any> = {
      recipient: { id: recipientPsid },
      message: { text },
    };
    if (appliedTag) {
      graphPayload.messaging_type = 'MESSAGE_TAG';
      graphPayload.tag = appliedTag;
    }

    const res = await fetch(`https://graph.facebook.com/${graphVer}/me/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${pageAccessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(graphPayload),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Facebook Messenger dispatch failed (${res.status}): ${err}`);
    }

    const data = await res.json();
    if (requireProvider && !data.message_id) throw new Error('Messenger did not return a message receipt.');
    const result: MessengerSendResult = {
      success: true,
      messageId: data.message_id || `fb-mid-${Date.now()}`,
      recipientPsid,
      ...(appliedTag ? { messageTag: appliedTag } : {}),
      timestamp: new Date().toISOString(),
    };

    await UsageService.recordUsage({
      userId: organizationId,
      organizationId,
      metricType: 'messenger_messages' as any,
      quantity: 1,
    });

    return result;
  }
}

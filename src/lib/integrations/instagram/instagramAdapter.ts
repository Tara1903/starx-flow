/**
 * StarX-Flow Instagram Messaging Adapter (WS-08)
 * Implements Meta Graph API messaging, webhook verification challenge, HMAC signature validation,
 * 24-hour customer messaging window enforcement, and unified inbox ingestion.
 */

import crypto from 'crypto';
import { supabaseAdmin, isSupabaseAdminConfigured } from '../../supabaseAdmin';
import { supabase } from '../../supabase';
import { UsageService } from '../../usage/usageService';
import { IdentityResolver } from '../../crm/identityResolver';
import { InboxService } from '../../inbox/inboxService';
import { AIOrchestrator } from '../../ai/orchestrator';
import { CredentialEncryption } from '../../security/encryption';
import { isValidUuid, resolveValidOrganizationId } from '../../crm/organizationHelper';
import { getWhatsAppGraphVersion } from '../whatsapp/whatsappCloudProvider';
import {
  assertNoDevMetaTokenInProduction,
  INTERNAL_PLATFORM_ORG_ID,
} from '../../meta/metaEnvGuard';
import {
  computeMetaMessagingWindowStatus,
  type MetaMessagingWindowStatus,
} from '../../meta/windowStatus';
import {
  InstagramMessagePayload,
  InstagramSendResult,
  MetaWebhookPayload,
} from './types';

export interface ConnectedInstagramAccountRecord {
  organizationId: string;
  accountIdentifier: string; // Meta Page ID or Instagram Business Account ID
  accountName?: string;
  pageAccessToken: string;
}

export class InstagramAdapter {
  private appSecret: string;
  private verifyToken: string;
  private isLiveConfigured: boolean;

  // In-memory simulation registry for sandbox testing & offline test suites
  private static simulatedSentMessages: InstagramSendResult[] = [];
  // Tenant-scoped window map (C3 remediation)
  private static scopedCustomerWindowMap = new Map<string, number>(); // `${orgId}:instagram:${igsid}` -> timestamp
  // Tenant-scoped connected accounts registry (H3 & C2 remediation)
  private static inMemoryConnectedAccounts = new Map<string, ConnectedInstagramAccountRecord>();

  constructor() {
    this.appSecret = process.env.META_APP_SECRET || '';
    this.verifyToken =
      process.env.META_VERIFY_TOKEN ||
      (process.env.NODE_ENV !== 'production' ? 'starx_meta_verify_token_default' : '');
    this.isLiveConfigured = Boolean(this.appSecret && !this.appSecret.includes('placeholder'));
  }

  get isConfigured(): boolean {
    return this.isLiveConfigured;
  }

  /**
   * Registers a connected Instagram account in memory (used for sandbox & offline tests).
   * Remediates Account Collisions: Disallows cross-tenant registration of identical account identifiers.
   */
  static registerConnectedAccount(account: ConnectedInstagramAccountRecord): void {
    const existing = this.inMemoryConnectedAccounts.get(account.accountIdentifier);
    if (existing && existing.organizationId !== account.organizationId) {
      throw new Error(
        `INTEGRATION CONFLICT: Account identifier "${account.accountIdentifier}" is already connected to organization "${existing.organizationId}". Cross-tenant account collisions are prohibited.`
      );
    }
    this.inMemoryConnectedAccounts.set(`${account.organizationId}:${account.accountIdentifier}`, account);
    this.inMemoryConnectedAccounts.set(account.accountIdentifier, account); // Quick lookup by Meta Page ID
  }

  /**
   * Handles Meta Webhook Verification Challenge (GET /api/integrations/instagram/webhook).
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
  verifySignature(rawBody: string, signatureHeader?: string | null): boolean {
    if (!this.appSecret || this.appSecret.trim() === '') {
      return false;
    }

    if (!signatureHeader || !signatureHeader.trim().startsWith('sha256=')) {
      return false;
    }

    const cleanSignature = signatureHeader.trim().slice(7).trim();
    if (cleanSignature.length !== 64 || !/^[0-9a-fA-F]{64}$/.test(cleanSignature)) {
      return false;
    }

    try {
      const expectedSignature = crypto
        .createHmac('sha256', this.appSecret)
        .update(rawBody, 'utf8')
        .digest('hex');

      const providedBuf = Buffer.from(cleanSignature.toLowerCase(), 'hex');
      const expectedBuf = Buffer.from(expectedSignature.toLowerCase(), 'hex');
      return providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf);
    } catch {
      return false;
    }
  }

  /**
   * Evaluates Meta 24-hour standard window and 7-day HUMAN_AGENT eligibility for Instagram DMs.
   * Scoped strictly by organizationId and recipientIgsid against PostgreSQL customer_channel_windows.
   */
  async getWindowStatus(organizationId: string, recipientIgsid: string): Promise<MetaMessagingWindowStatus> {
    if (!organizationId || !recipientIgsid) {
      throw new Error(
        'SECURITY VIOLATION: getWindowStatus requires organizationId and recipientIgsid. Unscoped window checks are prohibited.'
      );
    }

    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const { data: windowRecord } = await client
          .from('customer_channel_windows')
          .select('last_inbound_at, window_expires_at')
          .eq('organization_id', organizationId)
          .eq('provider', 'instagram')
          .eq('customer_channel_id', recipientIgsid)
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
        // Fallback to scoped memory
      }
    }

    const key = `${organizationId}:instagram:${recipientIgsid}`;
    const lastSeen = InstagramAdapter.scopedCustomerWindowMap.get(key);
    return computeMetaMessagingWindowStatus({
      lastInboundMs: typeof lastSeen === 'number' ? lastSeen : null,
    });
  }

  /**
   * Evaluates Meta 24-hour messaging policy window across serverless instances (C3 remediation).
   * Scoped strictly by organizationId and recipientIgsid against PostgreSQL customer_channel_windows.
   * STRICT SECURITY RULE: One-argument unscoped in-memory fallback is completely removed.
   */
  async isWithin24HourWindow(organizationId: string, recipientIgsid: string): Promise<boolean> {
    const status = await this.getWindowStatus(organizationId, recipientIgsid);
    return status.isOpen;
  }

  /**
   * Records the timestamp of an inbound customer message atomically (C3 remediation).
   * Persisted to PostgreSQL customer_channel_windows table.
   */
  static async recordCustomerInteraction(
    organizationId: string,
    recipientIgsid: string,
    timestampMs = Date.now()
  ): Promise<void> {
    const key = `${organizationId}:instagram:${recipientIgsid}`;
    this.scopedCustomerWindowMap.set(key, timestampMs);

    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const tsIso = new Date(timestampMs).toISOString();
        await client.rpc('record_customer_channel_interaction', {
          p_org_id: organizationId,
          p_provider: 'instagram',
          p_customer_id: recipientIgsid,
          p_timestamp: tsIso,
        });
      } catch {
        // Continue
      }
    }
  }

  /**
   * Sends an outbound Instagram Direct Message via Meta Graph API.
   * Remediates H3: Resolves tenant's individual Page Access Token from connected_accounts.
   * STRICT SECURITY RULE: Internal notes (isInternal: true) are rejected immediately.
   */
  async sendMessage(options: InstagramMessagePayload): Promise<InstagramSendResult> {
    const { organizationId, recipientIgsid, text, messageTag, actorRole, isInternal, requireProvider } = options;

    if (isInternal === true) {
      throw new Error('SECURITY VIOLATION: Internal staff notes must never be dispatched to external Instagram customers.');
    }

    if (messageTag === 'HUMAN_AGENT' && actorRole !== 'human') {
      throw new Error(
        'SECURITY VIOLATION: Meta HUMAN_AGENT message tag is restricted strictly to authenticated human staff replies. Automated AI or system replies are prohibited.'
      );
    }

    if (!recipientIgsid) {
      throw new Error('Recipient Instagram Scoped ID (IGSID) is required.');
    }

    if (!organizationId) {
      throw new Error('SECURITY VIOLATION: organizationId is required to resolve tenant credentials.');
    }

    // 1. Resolve tenant-specific credentials (H3 remediation - no single-tenant fallback)
    let pageAccessToken: string | undefined;
    let accountIdForSend: string | undefined;

    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const { data: account } = await client
          .from('connected_accounts')
          .select('account_identifier, encrypted_credentials, metadata, status')
          .eq('organization_id', organizationId)
          .eq('provider', 'instagram')
          .eq('status', 'connected')
          .maybeSingle();

        if (account && account.encrypted_credentials) {
          const creds = CredentialEncryption.decrypt(account.encrypted_credentials);
          const requestedIgId = options.accountIdentifier?.trim();
          const secondary =
            requestedIgId && creds.secondaryAccounts && typeof creds.secondaryAccounts === 'object'
              ? (creds.secondaryAccounts[requestedIgId] as Record<string, any> | undefined)
              : undefined;
          pageAccessToken =
            secondary?.pageAccessToken || creds.pageAccessToken || creds.accessToken;
          accountIdForSend =
            (secondary?.pageId as string | undefined) ||
            (secondary?.igAccountId as string | undefined) ||
            (account.metadata?.pageId as string | undefined) ||
            (account.metadata?.igAccountId as string | undefined) ||
            account.account_identifier ||
            undefined;
        }

        // Unified channel table lookup strictly scoped to this workspace's verified members (never cross-tenant)
        if (!pageAccessToken) {
          assertNoDevMetaTokenInProduction();
          let allowedUserIds: string[] = [];
          if (isValidUuid(organizationId)) {
            const { data: members } = await client
              .from('organization_members')
              .select('user_id')
              .eq('organization_id', organizationId);
            allowedUserIds = Array.from(
              new Set([organizationId, ...(members || []).map((m: { user_id: string }) => m.user_id)])
            );
          }

          if (allowedUserIds.length > 0) {
            const { data: igChannels } = await client
              .from('connected_channels')
              .select('user_id, credentials, last_synced')
              .eq('channel_key', 'Instagram')
              .eq('is_connected', true)
              .in('user_id', allowedUserIds)
              .order('last_synced', { ascending: false })
              .limit(1);

            const matchedChannel = igChannels?.[0];
            if (matchedChannel?.credentials) {
              pageAccessToken = matchedChannel.credentials.access_token || undefined;
              accountIdForSend =
                matchedChannel.credentials.page_id || matchedChannel.credentials.ig_account_id || undefined;
            }
          }
        }
      } catch {
        // Fallback
      }
    }

    // Check memory registry for registered test account
    if (!pageAccessToken) {
      for (const acc of InstagramAdapter.inMemoryConnectedAccounts.values()) {
        if (acc.organizationId === organizationId) {
          pageAccessToken = acc.pageAccessToken;
          accountIdForSend = acc.accountIdentifier;
          break;
        }
      }
    }

    // Require tenant to have connected an Instagram account
    if (!pageAccessToken) {
      throw new Error(
        `No connected Instagram account found for organization "${organizationId}". Please connect your Meta Page in Settings.`
      );
    }

    // 2. Check Meta 24-hour standard / 7-day HUMAN_AGENT messaging window rule with tenant scoping (C3)
    const windowStatus = await this.getWindowStatus(organizationId, recipientIgsid);
    const inWindow = windowStatus.isOpen;
    if (messageTag === 'HUMAN_AGENT') {
      if (!inWindow && !windowStatus.humanAgentEligible) {
        throw new Error(
          'Meta Messaging Policy Violation: Both the 24-hour standard window and 7-day HUMAN_AGENT support window have elapsed for Instagram.'
        );
      }
    } else if (!inWindow && !messageTag) {
      throw new Error(
        'Meta Messaging Policy Violation: 24-hour messaging window has elapsed. Outbound message requires an approved Meta messageTag (e.g. HUMAN_AGENT by human staff or CONFIRMED_EVENT_UPDATE).'
      );
    }

    const effectiveToken = pageAccessToken;

    // 1. Simulated Sandbox Mode
    const lowerToken = effectiveToken.toLowerCase();
    if (
      !this.isLiveConfigured ||
      lowerToken.startsWith('ig_simulated') ||
      lowerToken.startsWith('igaa_simulated') ||
      effectiveToken.startsWith('EAA_test_token')
    ) {
      if (requireProvider) throw new Error('Instagram provider is unavailable.');
      const appliedTag = messageTag && (messageTag !== 'HUMAN_AGENT' || !inWindow) ? messageTag : undefined;
      const simulatedResult: InstagramSendResult = {
        success: true,
        messageId: `ig-mid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        recipientId: recipientIgsid,
        recipientIgsid,
        ...(appliedTag ? { messageTag: appliedTag } : {}),
        timestamp: new Date().toISOString(),
      };

      InstagramAdapter.simulatedSentMessages.push(simulatedResult);

      // Meter usage
      await UsageService.recordUsage({
        userId: organizationId,
        organizationId,
        metricType: 'instagram_messages',
        quantity: 1,
      });

      return simulatedResult;
    }

    // 2. Real Meta Graph API Call (uses normalized Graph API version + Bearer header)
    const graphVer = getWhatsAppGraphVersion();
    const payload: Record<string, any> = {
      recipient: { id: recipientIgsid },
      message: { text },
    };

    const appliedTag = messageTag && (messageTag !== 'HUMAN_AGENT' || !inWindow) ? messageTag : undefined;
    if (appliedTag) {
      payload.messaging_type = 'MESSAGE_TAG';
      payload.tag = appliedTag;
    }

    const postIgGraph = (edgeTarget: string, tokenToUse: string) =>
      fetch(`https://graph.facebook.com/${graphVer}/${edgeTarget}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenToUse}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

    const primaryTarget =
      accountIdForSend && /^\d+$/.test(String(accountIdForSend)) ? String(accountIdForSend) : 'me';
    let res = await postIgGraph(primaryTarget, effectiveToken);

    if (!res.ok) {
      let errText = await res.text();
      // Page Access Tokens work directly against /me/messages if numeric ID returns Unsupported post request (#100)
      if (primaryTarget !== 'me' && res.status === 400 && errText.includes('Unsupported post request')) {
        res = await postIgGraph('me', effectiveToken);
        if (!res.ok) errText = await res.text();
      }
      // Internal platform support workspace ONLY: allow controlled env retry when explicitly opted-in (never customer tenants)
      const envToken = process.env.META_ACCESS_TOKEN;
      if (
        !res.ok &&
        process.env.ALLOW_GLOBAL_WHATSAPP_ENV_FALLBACK === 'true' &&
        organizationId === INTERNAL_PLATFORM_ORG_ID &&
        (res.status === 401 || errText.includes('"code":190')) &&
        envToken &&
        !envToken.includes('placeholder') &&
        envToken !== effectiveToken
      ) {
        res = await postIgGraph(primaryTarget, envToken);
        if (!res.ok) {
          errText = await res.text();
        }
      }
      if (!res.ok) {
        throw new Error(`Meta Graph API message dispatch failed (${res.status}): ${errText}`);
      }
    }

    const data = await res.json();
    if (requireProvider && !data.message_id) throw new Error('Instagram did not return a message receipt.');
    const result: InstagramSendResult = {
      success: true,
      messageId: data.message_id || `ig-mid-${Date.now()}`,
      recipientId: data.recipient_id || recipientIgsid,
      recipientIgsid: data.recipient_id || recipientIgsid,
      ...(appliedTag ? { messageTag: appliedTag } : {}),
      timestamp: new Date().toISOString(),
    };

    // Meter usage
    await UsageService.recordUsage({
      userId: organizationId,
      organizationId,
      metricType: 'instagram_messages',
      quantity: 1,
    });

    return result;
  }

  /**
   * Processes inbound Meta Instagram Webhook payload.
   * Remediates C2: Strictly resolves tenant by matching Meta Page ID against connected_accounts (NO org-default).
   */
  async processWebhookEvent(
    payload: MetaWebhookPayload,
    options?: { organizationId?: string }
  ): Promise<{
    status: string;
    processedCount: number;
    processed?: number;
    repliesSent: number;
    quarantinedCount?: number;
    quarantined?: number;
  }> {
    if (!payload || payload.object !== 'instagram') {
      return { status: 'ignored', processedCount: 0, repliesSent: 0 };
    }

    let processedCount = 0;
    let repliesSent = 0;
    let quarantinedCount = 0;

    for (const entry of payload.entry || []) {
      const targetPageId = entry.id;
      const changesEvents = Array.isArray((entry as { changes?: Array<{ field?: string; value?: any }> }).changes)
        ? ((entry as { changes?: Array<{ field?: string; value?: any }> }).changes || [])
            .filter((ch) => ch?.field === 'messages' && ch?.value?.message && ch?.value?.sender?.id)
            .map((ch) => ch.value)
        : [];
      const messagingEvents = [...(entry.messaging || []), ...changesEvents];

      for (const msgEvent of messagingEvents) {
        if (!msgEvent?.message || msgEvent.message.is_echo || (targetPageId && msgEvent.sender?.id === targetPageId)) {
          continue;
        }

        const senderIgsid = msgEvent.sender.id;
        const messageId = msgEvent.message.mid || `ig-${Date.now()}`;
        const messageText = msgEvent.message.text || '[Instagram Story Mention or Attachment]';
        const candidateAccountIds = Array.from(
          new Set([targetPageId, msgEvent.recipient?.id].filter((v): v is string => Boolean(v && v.trim())))
        );
        const targetAccountId = candidateAccountIds[0] || '';

        // 1. Trusted Multi-Tenant Resolution (C2 remediation - NO org-default)
        let resolvedOrgId: string | undefined = options?.organizationId;
        let resolvedUserId: string | undefined;

        if (!resolvedOrgId && candidateAccountIds.length > 0) {
          if (isSupabaseAdminConfigured) {
            try {
              const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
              const { data: accounts } = await client
                .from('connected_accounts')
                .select('organization_id, user_id, account_identifier, metadata')
                .eq('provider', 'instagram')
                .eq('status', 'connected');

              const matchedAccounts = (accounts || []).filter((acc: any) => {
                const metaPageId = acc.metadata?.pageId;
                const metaIgId = acc.metadata?.igAccountId;
                const secondaryIds = Array.isArray(acc.metadata?.secondaryAccountIds)
                  ? acc.metadata.secondaryAccountIds.map((id: any) => String(id))
                  : [];
                return candidateAccountIds.some(
                  (cid) =>
                    acc.account_identifier === cid ||
                    metaPageId === cid ||
                    metaIgId === cid ||
                    secondaryIds.includes(cid)
                );
              });

              const distinctAccountOrgs = Array.from(
                new Set(matchedAccounts.map((a: any) => a.organization_id).filter(Boolean))
              );
              let ambiguous = false;
              if (distinctAccountOrgs.length === 1) {
                resolvedOrgId = distinctAccountOrgs[0];
                resolvedUserId = matchedAccounts[0].user_id || undefined;
              } else if (distinctAccountOrgs.length > 1) {
                ambiguous = true;
                console.warn(
                  `[InstagramAdapter] Ambiguous account mapping: ${distinctAccountOrgs.length} organizations linked to ${candidateAccountIds.join(',')}. Routing rejected.`
                );
                resolvedOrgId = undefined;
              }

              // Fallback lookup on connected_channels (written by /setup/instagram, /api/meta/callback, and Admin Cell)
              if (!resolvedOrgId && !ambiguous && distinctAccountOrgs.length === 0) {
                const { data: igChannels } = await client
                  .from('connected_channels')
                  .select('user_id, credentials')
                  .eq('channel_key', 'Instagram')
                  .eq('is_connected', true);

                const matchedChannels = (igChannels || []).filter((ch: any) => {
                  const igId = ch.credentials?.ig_account_id;
                  const pgId = ch.credentials?.page_id;
                  return candidateAccountIds.some((cid) => igId === cid || pgId === cid);
                });

                const distinctChannelUsers = Array.from(
                  new Set(matchedChannels.map((ch: any) => ch.user_id).filter(Boolean))
                );
                if (distinctChannelUsers.length === 1) {
                  const chUserId = distinctChannelUsers[0];
                  resolvedUserId = chUserId;
                  resolvedOrgId = isValidUuid(chUserId)
                    ? (await resolveValidOrganizationId(chUserId)) || chUserId
                    : chUserId;
                } else if (distinctChannelUsers.length > 1) {
                  ambiguous = true;
                  console.warn(
                    `[InstagramAdapter] Ambiguous connected_channels mapping for ${candidateAccountIds.join(',')}. Routing rejected.`
                  );
                }
              }
              if (!resolvedOrgId && !ambiguous) {
                const memOrgs = new Set<string>();
                for (const cid of candidateAccountIds) {
                  const memAcc = InstagramAdapter.inMemoryConnectedAccounts.get(cid);
                  if (memAcc?.organizationId) memOrgs.add(memAcc.organizationId);
                }
                if (memOrgs.size === 1) {
                  resolvedOrgId = Array.from(memOrgs)[0];
                } else if (memOrgs.size > 1) {
                  console.warn(
                    `[InstagramAdapter] Ambiguous in-memory account mapping: ${memOrgs.size} organizations linked to ${candidateAccountIds.join(',')}. Routing rejected.`
                  );
                }
              }
            } catch {
              // Handled
            }
          }

          if (!resolvedOrgId && !isSupabaseAdminConfigured) {
            const memOrgs = new Set<string>();
            for (const cid of candidateAccountIds) {
              const memAcc = InstagramAdapter.inMemoryConnectedAccounts.get(cid);
              if (memAcc?.organizationId) memOrgs.add(memAcc.organizationId);
            }
            if (memOrgs.size === 1) {
              resolvedOrgId = Array.from(memOrgs)[0];
            } else if (memOrgs.size > 1) {
              console.warn(
                `[InstagramAdapter] Ambiguous in-memory account mapping: ${memOrgs.size} organizations linked to ${candidateAccountIds.join(',')}. Routing rejected.`
              );
            }
          }
        }

        // STRICT MULTI-TENANT QUARANTINE: Reject unmapped events without falling back to org-default!
        if (!resolvedOrgId) {
          quarantinedCount++;
          if (isSupabaseAdminConfigured) {
            try {
              const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
              await client.from('integration_sync_logs').insert({
                organization_id: '00000000-0000-0000-0000-000000000000',
                provider: 'meta_instagram',
                action: 'unmapped_instagram_account_quarantine',
                status: 'warning',
                details: {
                  targetAccountId,
                  senderIgsid,
                  messageId,
                  reason: 'Meta Page ID or Instagram Account ID does not match any registered connected_accounts or connected_channels record',
                },
              });
            } catch {
              // Handled
            }
          }
          continue; // Skip processing unmapped tenant message
        }

        const orgId = resolvedOrgId;

        // Resolve valid profile user_id for conversations/leads FKs when orgId is an organization UUID
        if (!resolvedUserId || (resolvedUserId === orgId && isValidUuid(orgId))) {
          if (isValidUuid(orgId) && isSupabaseAdminConfigured) {
            try {
              const { data: orgMember } = await supabaseAdmin
                .from('organization_members')
                .select('user_id')
                .eq('organization_id', orgId)
                .limit(1)
                .maybeSingle();
              if (orgMember?.user_id) {
                resolvedUserId = orgMember.user_id;
              }
            } catch {
              // Fallback to orgId
            }
          }
        }
        const effectiveUserId = resolvedUserId || orgId;

        // 2. Record customer interaction to open 24-hour messaging window (C3)
        await InstagramAdapter.recordCustomerInteraction(orgId, senderIgsid, msgEvent.timestamp || Date.now());

        // 3. Atomic Idempotency Claim (eliminates SELECT->INSERT TOCTOU race condition)
        const payloadHash = crypto.createHash('sha256').update(JSON.stringify(msgEvent)).digest('hex');
        const workerId = `ig_worker_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        let claimedViaRpc = false;

        if (isSupabaseAdminConfigured) {
          try {
            const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
            const { data: claimRows, error: claimErr } = await client.rpc('claim_provider_webhook_event', {
              p_provider: 'meta',
              p_event_id: messageId,
              p_payload_hash: payloadHash,
              p_org_id: orgId,
              p_event_type: 'instagram_direct_message',
              p_lease_seconds: 60,
              p_worker_id: workerId,
            });

            if (!claimErr && Array.isArray(claimRows) && claimRows.length > 0) {
              claimedViaRpc = true;
              if (!claimRows[0].claimed) {
                continue; // Skip duplicate or actively leased event
              }
            } else if (claimErr) {
              // Fallback atomic insert relying on UNIQUE(provider, event_id)
              const { error: insertErr } = await client.from('provider_webhook_events').insert({
                organization_id: orgId,
                provider: 'meta',
                event_id: messageId,
                event_type: 'instagram_direct_message',
                payload_hash: payloadHash,
                status: 'processed',
                raw_payload: msgEvent,
              });
              if (insertErr?.code === '23505') {
                continue;
              }
            }
          } catch {
            // Handled
          }
        }

        // 4-6. Resolve identity, ingest, reply, and finalize atomic webhook claim
        try {
          // 4. Resolve Customer Identity via IdentityResolver (Isolated by Org)
          const identityRes = await IdentityResolver.resolveCustomer({
            userId: effectiveUserId,
            organizationId: orgId,
            channel: 'instagram',
            externalUserId: senderIgsid,
            senderName: `Instagram @user_${senderIgsid.slice(-4)}`,
          });

          // 5. Ingest into Unified Inbox and AI Orchestrator
          const aiResult = await AIOrchestrator.handleInboundMessage({
            userId: effectiveUserId,
            organizationId: orgId,
            channel: 'Instagram',
            senderName: identityRes.customer.name || `Instagram @user_${senderIgsid.slice(-4)}`,
            messageText,
            leadId: identityRes.leadId,
            metadata: {
              senderIdentifier: senderIgsid,
              recipientIgsid: targetAccountId,
              rawPayload: msgEvent,
            },
          });

          processedCount++;

          // 6. Send AI auto-reply to customer if available
          if (aiResult.aiResponse?.replyText) {
            try {
              await this.sendMessage({
                organizationId: orgId,
                recipientIgsid: senderIgsid,
                text: aiResult.aiResponse.replyText,
                conversationId: aiResult.conversationId,
                leadId: identityRes.leadId,
              });
              repliesSent++;
            } catch (replyErr) {
              console.error('[InstagramAdapter] Failed to send outbound reply:', replyErr);
            }
          }

          if (claimedViaRpc && isSupabaseAdminConfigured) {
            try {
              const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
              await client.rpc('complete_provider_webhook_event', {
                p_provider: 'meta',
                p_event_id: messageId,
                p_worker_id: workerId,
                p_org_id: orgId,
                p_metadata: {
                  processed: true,
                  conversationId: aiResult.conversationId || null,
                  leadId: identityRes.leadId || null,
                },
              });
            } catch {
              // Best-effort completion transition
            }
          }
        } catch (procErr: any) {
          if (claimedViaRpc && isSupabaseAdminConfigured) {
            try {
              const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
              await client.rpc('fail_provider_webhook_event', {
                p_provider: 'meta',
                p_event_id: messageId,
                p_worker_id: workerId,
                p_error_message: String(procErr?.message || 'Instagram webhook processing failed').slice(0, 500),
              });
            } catch {
              // Best-effort lease release
            }
          }
          throw procErr;
        }
      }
    }

    return {
      status: quarantinedCount > 0 && processedCount === 0 ? 'quarantined' : 'processed',
      processedCount,
      processed: processedCount,
      repliesSent,
      quarantinedCount,
      quarantined: quarantinedCount,
    };
  }

  static getSentMessages(): InstagramSendResult[] {
    return [...this.simulatedSentMessages];
  }

  static clearSimulated(): void {
    this.simulatedSentMessages = [];
    this.scopedCustomerWindowMap.clear();
    this.inMemoryConnectedAccounts.clear();
  }
}

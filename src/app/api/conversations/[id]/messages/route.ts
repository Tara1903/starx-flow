import { NextRequest, NextResponse } from 'next/server';
import { InboxService } from '@/lib/inbox/inboxService';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { extractIdempotencyKey, runWithIdempotency } from '@/lib/idempotency';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { WhatsAppCloudProvider } from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import type { WhatsAppWindowStatus } from '@/lib/integrations/whatsapp/types';
import { FacebookMessengerAdapter } from '@/lib/ingestion/adapters/facebookMessengerAdapter';
import { InstagramAdapter } from '@/lib/integrations/instagram/instagramAdapter';
import {
  computeMetaMessagingWindowStatus,
  normalizeMetaRecipientId,
  type MetaMessagingWindowStatus,
} from '@/lib/meta/windowStatus';
import { isValidUuid, resolveValidOrganizationId } from '@/lib/crm/organizationHelper';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import type { PlatformChannel } from '@/lib/plans';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await params;
    const access = await InboxService.verifyConversationAccess(id, auth.session);
    if (!access.authorized) {
      return NextResponse.json({ error: access.error }, { status: access.status || 403 });
    }

    const { searchParams } = new URL(req.url);
    const parsedLimit = parseInt(searchParams.get('limit') || '50', 10);
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 200) : 50;

    const messages = await InboxService.fetchMessages(id, limit, true);

    let windowStatus: (WhatsAppWindowStatus | MetaMessagingWindowStatus) | null = null;
    let templates: any[] = [];
    const convo = access.conversation;
    const channelLower = String(convo?.channel || '').toLowerCase();
    const orgId =
      convo?.organization_id ||
      auth.session.organizationId ||
      (await resolveValidOrganizationId(auth.session.user.id, null));

    if (channelLower === 'whatsapp') {
      const recipientPhone =
        convo.customer_phone ||
        convo.metadata?.externalUserId ||
        convo.metadata?.senderIdentifier;

      if (recipientPhone) {
        windowStatus = await WhatsAppCloudProvider.getWindowStatus(
          orgId && isValidUuid(orgId) ? orgId : null,
          String(recipientPhone)
        );
        // Fallback to recent inbound message timestamp in thread if customer_channel_windows row is absent
        if (!windowStatus.lastInboundAt) {
          const lastInbound = [...messages]
            .reverse()
            .find((m) => m.direction === 'inbound' || m.role === 'user');
          if (lastInbound?.created_at) {
            const inboundMs = new Date(lastInbound.created_at).getTime();
            const expiresMs = inboundMs + 24 * 60 * 60 * 1000;
            const isOpen = expiresMs > Date.now();
            windowStatus = {
              isOpen,
              lastInboundAt: lastInbound.created_at,
              expiresAt: new Date(expiresMs).toISOString(),
              remainingMinutes: isOpen ? Math.max(1, Math.round((expiresMs - Date.now()) / 60000)) : 0,
              requiresTemplate: !isOpen,
            };
          }
        }
      }

      if (searchParams.get('includeTemplates') === 'true') {
        templates = await WhatsAppCloudProvider.fetchApprovedTemplates({
          organizationId: orgId && isValidUuid(orgId) ? orgId : null,
          userId: auth.session.user.id,
        });
      }
    } else if (channelLower === 'messenger' || channelLower === 'instagram') {
      let recipientChannelId: string | null =
        convo?.customer_phone ||
        convo?.metadata?.externalUserId ||
        convo?.metadata?.senderIdentifier ||
        null;

      if (!recipientChannelId && isSupabaseAdminConfigured && isValidUuid(convo?.lead_id)) {
        const { data: ident } = await supabaseAdmin
          .from('channel_identities')
          .select('external_user_id')
          .eq('lead_id', convo.lead_id)
          .eq('channel', channelLower)
          .limit(1)
          .maybeSingle();
        if (ident?.external_user_id) {
          recipientChannelId = ident.external_user_id;
        }
      }

      if (recipientChannelId && orgId && isValidUuid(orgId)) {
        const normalizedChannelId = normalizeMetaRecipientId(channelLower, String(recipientChannelId)) || String(recipientChannelId);
        windowStatus =
          channelLower === 'messenger'
            ? await new FacebookMessengerAdapter().getWindowStatus(orgId, normalizedChannelId)
            : await new InstagramAdapter().getWindowStatus(orgId, normalizedChannelId);
      }

      if (!windowStatus?.lastInboundAt) {
        const lastInbound = [...messages]
          .reverse()
          .find((m) => m.direction === 'inbound' || m.role === 'user');
        if (lastInbound?.created_at) {
          windowStatus = computeMetaMessagingWindowStatus({
            lastInboundMs: new Date(lastInbound.created_at).getTime(),
          });
        } else if (!windowStatus) {
          windowStatus = computeMetaMessagingWindowStatus({});
        }
      }
    }

    return NextResponse.json({
      messages,
      ...(windowStatus ? { windowStatus } : {}),
      ...(templates.length > 0 ? { templates } : {}),
    });
  } catch (err: unknown) {
    console.error('[API /api/conversations/[id]/messages GET error]:', err);
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to fetch conversation messages') },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await params;
    const access = await InboxService.verifyConversationAccess(id, auth.session);
    if (!access.authorized) {
      return NextResponse.json({ error: access.error }, { status: access.status || 403 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }
    const {
      content,
      isInternal = false,
      attachments,
      agentName,
      inReplyTo,
      replyToExternalId,
      templateName,
      templateLanguage,
      templateComponents,
      useHumanAgentTag = false,
      role: requestedRole,
    } = body;

    const msgGuard = await guardRestrictedSalesAccess(
      req,
      auth.session,
      isInternal === true ? 'proposals' : 'outbound_messaging'
    );
    if (msgGuard) return msgGuard;

    const channelLower = String(access.conversation?.channel || '').toLowerCase();
    const mappedChannel: PlatformChannel | undefined =
      channelLower === 'whatsapp' ? 'whatsapp'
      : channelLower === 'instagram' ? 'instagram'
      : channelLower === 'messenger' ? 'messenger'
      : channelLower === 'email' ? 'email'
      : (channelLower === 'web' || channelLower === 'web_chat' || channelLower === 'webchat') ? 'web_chat'
      : undefined;
    if (isInternal !== true && mappedChannel) {
      const replyOrgId =
        access.conversation?.organization_id ||
        auth.session.organizationId ||
        (await resolveValidOrganizationId(auth.session.user.id, null)) ||
        auth.session.user.id;
      const entCheck = await enforceEntitlement({
        organizationId: replyOrgId,
        userId: auth.session.user.id,
        channel: mappedChannel,
        category: 'outbound_sends_per_min',
        requireWriteAccess: true,
      });
      if (!entCheck.allowed) return entCheck.response;
    }
    if (useHumanAgentTag) {
      if (isInternal === true) {
        return NextResponse.json(
          { error: 'Internal staff notes cannot be dispatched with HUMAN_AGENT.' },
          { status: 400 }
        );
      }
      if (requestedRole && requestedRole !== 'human') {
        return NextResponse.json(
          { error: 'Security Violation: Automated AI or system replies cannot use Meta HUMAN_AGENT.' },
          { status: 403 }
        );
      }
      if (channelLower !== 'messenger' && channelLower !== 'instagram') {
        return NextResponse.json(
          { error: 'Meta HUMAN_AGENT extended support tag applies only to Messenger and Instagram conversations.' },
          { status: 400 }
        );
      }
      if (access.conversation?.control_mode !== 'human') {
        return NextResponse.json(
          {
            error:
              'Switch this conversation to Human Operator control (Take over) before sending a HUMAN_AGENT reply.',
          },
          { status: 409 }
        );
      }
    }

    const trimmedContent = String(content || '').trim();
    const resolvedContent =
      trimmedContent || (templateName ? `[Template: ${String(templateName).trim()}]` : '');

    if (!resolvedContent) {
      return NextResponse.json({ error: 'Missing required parameter: content' }, { status: 400 });
    }

    let resolvedInReplyTo: string | undefined;
    let resolvedReferences: string[] | undefined;
    if (!isInternal && String(access.conversation?.channel || '').toLowerCase() === 'email') {
      const organizationId = auth.session.organizationId;
      if (!isSupabaseAdminConfigured || !organizationId) {
        return NextResponse.json({ error: 'Email threading is unavailable' }, { status: 503 });
      }
      const { data: threadRows, error: threadError } = await supabaseAdmin
        .from('email_threads')
        .select('message_id, references_headers')
        .eq('organization_id', organizationId)
        .eq('conversation_id', id)
        .order('created_at', { ascending: false })
        .limit(20);
      if (threadError) return NextResponse.json({ error: 'Could not load email thread headers' }, { status: 503 });
      const latestThread = threadRows?.[0];
      resolvedInReplyTo = typeof latestThread?.message_id === 'string' ? latestThread.message_id : undefined;
      if (latestThread) {
        resolvedReferences = Array.from(new Set([
          ...((threadRows || []).flatMap((row: any) => Array.isArray(row.references_headers) ? row.references_headers : [])),
          ...((threadRows || []).map((row: any) => row.message_id).filter((value: unknown): value is string => typeof value === 'string')),
        ])).slice(-20);
      }
    }

    const rawIdempotencyKey = extractIdempotencyKey(req, body);
    const scopedKey = rawIdempotencyKey
      ? `msg:${auth.session.organizationId || auth.session.user.id}:${id}:${rawIdempotencyKey}`
      : null;

    const { result, deduplicated } = await runWithIdempotency(scopedKey, async () =>
      InboxService.postMessage({
        conversationId: id,
        userId: auth.session.user.id,
        organizationId: auth.session.organizationId,
        role: 'human',
        content: resolvedContent,
        isInternal: Boolean(isInternal),
        attachments,
        agentName: agentName || auth.session.user.email || 'Staff Agent',
        inReplyTo: resolvedInReplyTo || (String(access.conversation?.channel || '').toLowerCase() === 'email'
          ? undefined
          : inReplyTo || replyToExternalId || undefined),
        references: resolvedReferences,
        templateName: templateName ? String(templateName).trim() : undefined,
        templateLanguage: templateLanguage ? String(templateLanguage).trim() : undefined,
        templateComponents: Array.isArray(templateComponents) ? templateComponents : undefined,
        ...(useHumanAgentTag ? { messageTag: 'HUMAN_AGENT' as const } : {}),
      })
    );

    return NextResponse.json({
      success: true,
      message: result.message,
      isInternal: result.isInternal,
      deliveredToCustomer: !result.isInternal && Boolean(result.delivery?.success),
      delivery: result.delivery ?? null,
      deduplicated,
    });
  } catch (err: unknown) {
    console.error('[API /api/conversations/[id]/messages POST error]:', err);
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to send message') },
      { status: 500 }
    );
  }
}

import { NextResponse } from 'next/server';
import { IngestionGateway } from '@/lib/ingestion';
import { UsageService } from '@/lib/usage/usageService';
import { getPlanById } from '@/lib/plans';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { createOrResumeGuestSession } from '@/lib/chat/guestSession';
import { isPlatformAllowed } from '@/lib/entitlements/entitlementEngine';
import { loadOrganizationEntitlements } from '@/lib/entitlements/enforceEntitlement';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-chat-guest-token',
};

export async function OPTIONS() {
  return new NextResponse('ok', {
    status: 200,
    headers: corsHeaders,
  });
}

// Sliding window in-memory rate limiter for abuse protection (Requirement 3.D)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const MAX_REQUESTS_PER_MINUTE = 30;
const MAX_RATE_LIMIT_ENTRIES = 5000;
const MAX_MESSAGE_LENGTH = 4000;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  if (rateLimitMap.size > MAX_RATE_LIMIT_ENTRIES) {
    rateLimitMap.clear();
  }
  const entry = rateLimitMap.get(key);

  if (!entry || entry.resetAt < now) {
    rateLimitMap.set(key, { count: 1, resetAt: now + 60000 });
    return true;
  }

  if (entry.count >= MAX_REQUESTS_PER_MINUTE) {
    return false;
  }

  entry.count += 1;
  return true;
}

function isWidgetOriginPermitted(reqOrigin: string, allowedOrigins: string[]): boolean {
  if (!reqOrigin) return true;
  let reqHost = '';
  let reqOriginCanonical = '';
  try {
    const parsed = new URL(reqOrigin);
    reqHost = parsed.hostname.toLowerCase();
    reqOriginCanonical = parsed.origin.toLowerCase();
  } catch {
    return false;
  }

  for (const rawAllow of allowedOrigins) {
    const allow = String(rawAllow || '').trim().toLowerCase();
    if (!allow) continue;
    if (allow.includes('://')) {
      try {
        const parsedAllow = new URL(allow);
        const allowHost = parsedAllow.hostname.toLowerCase();
        if (reqOriginCanonical === parsedAllow.origin.toLowerCase() || reqHost === allowHost || reqHost.endsWith(`.${allowHost}`)) {
          return true;
        }
      } catch {
        continue;
      }
    } else if (reqHost === allow || reqHost.endsWith(`.${allow}`)) {
      return true;
    }
  }
  return false;
}

export async function GET(request: Request) {
  const headers = { ...corsHeaders, 'Cache-Control': 'private, no-store' };
  try {
    const { searchParams } = new URL(request.url);
    const target = searchParams.get('organizationId');
    const includeHistory = searchParams.get('history') === 'true';
    const token = request.headers.get('x-chat-guest-token');
    if (!isSupabaseAdminConfigured || !isValidUuid(target) || !token) {
      return NextResponse.json({ error: 'Chat session unavailable.' }, { status: 404, headers });
    }
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'anonymous';
    if (!checkRateLimit(`chat-reads:${ip}`)) {
      return NextResponse.json({ error: 'Please wait before checking for replies.' }, { status: 429, headers });
    }
    const workspaceId = (await lookupExistingOrganizationId(target, target)) || target;
    const guest = createOrResumeGuestSession(
      workspaceId, token, process.env.WEB_CHAT_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY,
    );
    if (!guest.resumed) {
      return NextResponse.json({ error: 'Chat session unavailable.' }, { status: 404, headers });
    }
    const { data: organization, error: workspaceError } = await supabaseAdmin.from('organizations')
      .select('settings').eq('id', workspaceId).maybeSingle();
    if (workspaceError) throw workspaceError;
    if (!organization) {
      return NextResponse.json({ error: 'Chat session unavailable.' }, { status: 404, headers });
    }
    const allowedOrigins = organization.settings?.allowedWidgetOrigins;
    if (Array.isArray(allowedOrigins) && allowedOrigins.length &&
        !isWidgetOriginPermitted(request.headers.get('origin') || request.headers.get('referer') || '', allowedOrigins)) {
      return NextResponse.json({ error: 'Widget origin not authorized for this workspace.' }, { status: 403, headers });
    }
    const { data: conversation, error: conversationError } = await supabaseAdmin.from('conversations')
      .select('id').eq('organization_id', workspaceId).eq('channel', 'Web')
      .contains('metadata', { sessionId: guest.id })
      .order('updated_at', { ascending: false }).limit(1).maybeSingle();
    if (conversationError) throw conversationError;
    if (!conversation) return NextResponse.json(includeHistory ? { messages: [] } : { replies: [] }, { headers });

    const query = supabaseAdmin.from('messages')
      .select('id,role,content,created_at').eq('conversation_id', conversation.id).eq('is_internal', false);
    const { data: rows, error } = await (includeHistory
      ? query.in('role', ['user', 'ai', 'human'])
      : query.eq('role', 'human').eq('direction', 'outbound'))
      .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(50);
    if (error) throw error;
    const messages = (rows ?? []).reverse();
    return NextResponse.json(includeHistory ? { messages } : { replies: messages }, { headers });
  } catch (err) {
    console.error('[API /api/chat readback]', err);
    return NextResponse.json({ error: 'Could not check for replies.' }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  try {
    if (process.env.NODE_ENV === 'production' && !isSupabaseAdminConfigured) {
      return NextResponse.json({ error: 'Workspace chat is temporarily unavailable.' }, { status: 503, headers: corsHeaders });
    }
    const clientIp =
      request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
      request.headers.get('x-real-ip') ||
      'anonymous';
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400, headers: corsHeaders });
    }
    const { message, organizationId, businessId } = body;
    const targetOrg = organizationId || businessId || 'default-org';

    // 1. Abuse Protection & Rate Limiting
    const rateLimitKey = clientIp;
    if (!checkRateLimit(rateLimitKey)) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a moment before sending another message.' },
        { status: 429, headers: corsHeaders }
      );
    }

    if (!message || typeof message !== 'string' || !message.trim()) {
      return NextResponse.json(
        { error: 'Message text is required' },
        { status: 400, headers: corsHeaders }
      );
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
      return NextResponse.json(
        { error: `Message exceeds maximum length of ${MAX_MESSAGE_LENGTH} characters` },
        { status: 400, headers: corsHeaders }
      );
    }

    // 2. Per-Workspace Origin Allowlist & Monthly Quota Check (when configured)
    if (typeof targetOrg !== 'string' || (isSupabaseAdminConfigured && !isValidUuid(targetOrg))) {
      return NextResponse.json({ error: 'Workspace unavailable' }, { status: 404, headers: corsHeaders });
    }
    let workspaceId = targetOrg;
    let workspaceOwnerId = targetOrg;
    let workspacePlan: string | null = null;
    if (isSupabaseAdminConfigured && isValidUuid(targetOrg)) {
      const resolvedOrg = (await lookupExistingOrganizationId(targetOrg, targetOrg)) || targetOrg;
      const [{ data: orgRow, error: organizationError }, { data: owner, error: ownerError }] = await Promise.all([
        supabaseAdmin.from('organizations').select('settings, plan').eq('id', resolvedOrg).maybeSingle(),
        supabaseAdmin.from('organization_members').select('user_id').eq('organization_id', resolvedOrg)
          .eq('role', 'owner').order('created_at').order('user_id').limit(1).maybeSingle(),
      ]);

      if (organizationError || ownerError || !orgRow || !isValidUuid(owner?.user_id)) {
        return NextResponse.json({ error: 'Workspace unavailable' }, { status: 404, headers: corsHeaders });
      }

      workspaceId = resolvedOrg;
      workspaceOwnerId = owner.user_id;
      workspacePlan = orgRow.plan ?? null;
      const entitlements = await loadOrganizationEntitlements(workspaceId);
      if (entitlements.isReadOnly) {
        return NextResponse.json(
          { error: 'Workspace subscription or trial has expired.', code: 'SUBSCRIPTION_READ_ONLY' },
          { status: 402, headers: corsHeaders },
        );
      }
      if (!isPlatformAllowed(entitlements, 'web_chat')) {
        return NextResponse.json(
          { error: 'Web Chat is not included in the active Single Platform plan for this workspace.', code: 'PLATFORM_NOT_INCLUDED' },
          { status: 403, headers: corsHeaders },
        );
      }
      const allowedOrigins = (orgRow as any)?.settings?.allowedWidgetOrigins;
      if (Array.isArray(allowedOrigins) && allowedOrigins.length > 0) {
        const reqOrigin = request.headers.get('origin') || request.headers.get('referer') || '';
        const permitted = isWidgetOriginPermitted(reqOrigin, allowedOrigins);
        if (!permitted) {
          return NextResponse.json(
            { error: 'Widget origin not authorized for this workspace.' },
            { status: 403, headers: corsHeaders }
          );
        }
      }

    }

    const adapter = IngestionGateway.getAdapter('web');
    const canonicalEvent = await adapter?.normalize(
      {
        ...body,
        organizationId: workspaceId,
        businessId: workspaceOwnerId,
      },
      {
        organizationId: workspaceId,
        userId: workspaceOwnerId,
      }
    );

    if (!canonicalEvent) {
      return NextResponse.json(
        { error: 'Failed to normalize message payload' },
        { status: 400, headers: corsHeaders }
      );
    }

    // A browser-provided sessionId or conversationId is not customer identity.
    // Only a signed, workspace-bound token may continue an anonymous thread.
    const guestSession = createOrResumeGuestSession(
      workspaceId, body.guestToken,
      process.env.WEB_CHAT_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY
    );
    canonicalEvent.sender.identifier = guestSession.id;
    canonicalEvent.sender.externalUserId = guestSession.id;
    canonicalEvent.metadata = { ...canonicalEvent.metadata, sessionId: guestSession.id };

    if (isSupabaseAdminConfigured) {
      const { data, error } = await supabaseAdmin.rpc('admit_workspace_web_chat', {
        p_organization_id: workspaceId, p_owner_id: workspaceOwnerId, p_expected_plan: workspacePlan,
        p_monthly_limit: getPlanById(workspacePlan).limits.web_chat_messages,
      });
      if (error || (data !== 'admitted' && data !== 'limit_reached')) {
        return NextResponse.json({ error: 'Workspace usage is temporarily unavailable.' }, { status: 503, headers: corsHeaders });
      }
      if (data === 'limit_reached') {
        return NextResponse.json(
          { error: 'Workspace monthly web chat allowance reached. Please contact support or upgrade.' },
          { status: 429, headers: corsHeaders },
        );
      }
    }

    const result = await IngestionGateway.process(canonicalEvent);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Internal server error' },
        { status: 500, headers: corsHeaders }
      );
    }

    // Record web chat usage
    if (!isSupabaseAdminConfigured) await UsageService.recordUsage({
      userId: workspaceOwnerId,
      organizationId: workspaceId,
      metricType: 'web_chat_messages',
      quantity: 1,
    });

    return NextResponse.json(
      {
        success: true,
        conversationId: result.conversationId,
        guestToken: guestSession.token,
        leadId: null,
        leadCaptured: Boolean(result.leadId),
        reply: result.replyText,
        requiresHandoff: result.requiresHumanHandoff,
        suggestedAction: result.suggestedAction ?? null,
        sources: result.sources ?? [],
      },
      {
        status: 200,
        headers: corsHeaders,
      }
    );
  } catch (err: unknown) {
    console.error('[API /api/chat error]:', err);
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Internal server error') },
      { status: 500, headers: corsHeaders }
    );
  }
}

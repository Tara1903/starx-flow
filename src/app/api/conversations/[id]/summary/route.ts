import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { InboxService } from '@/lib/inbox/inboxService';
import { getOrGenerateConversationSummary } from '@/lib/inbox/conversationIntelligence';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const { id } = await params;
    const access = await InboxService.verifyConversationAccess(id, auth.session);
    if (!access.authorized) {
      return apiErrorResponse(access.status || 403, 'FORBIDDEN', access.error || 'Access denied');
    }

    const forceRefresh = req.nextUrl.searchParams.get('refresh') === '1';
    const summary = await getOrGenerateConversationSummary({
      conversationId: id,
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
      conversation: access.conversation,
      forceRefresh,
    });

    return NextResponse.json({ success: true, summary });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to summarize conversation');
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const { id } = await params;
    const access = await InboxService.verifyConversationAccess(id, auth.session);
    if (!access.authorized) {
      return apiErrorResponse(access.status || 403, 'FORBIDDEN', access.error || 'Access denied');
    }

    const body = await req.json().catch(() => ({}));
    const summary = await getOrGenerateConversationSummary({
      conversationId: id,
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
      conversation: access.conversation,
      forceRefresh: body?.forceRefresh !== false,
    });

    return NextResponse.json({ success: true, summary });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to refresh conversation summary');
  }
}

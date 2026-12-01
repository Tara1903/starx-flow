/**
 * Authenticated Server-Side WhatsApp Media Proxy
 * Streams Meta Cloud API media binaries (images, audio, video, documents) to authorized staff
 * without ever exposing Meta access tokens to the client browser.
 */

import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { WhatsAppCloudProvider, WhatsAppApiError } from '@/lib/integrations/whatsapp/whatsappCloudProvider';
import { InboxService } from '@/lib/inbox/inboxService';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ mediaId: string }> }
) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { mediaId } = await params;
    const cleanMediaId = decodeURIComponent(mediaId || '').trim();
    if (!cleanMediaId || !/^[A-Za-z0-9_-]{4,128}$/.test(cleanMediaId)) {
      return NextResponse.json({ error: 'Invalid media ID' }, { status: 400 });
    }

    const conversationId = new URL(req.url).searchParams.get('conversationId');
    if (conversationId) {
      const access = await InboxService.verifyConversationAccess(conversationId, auth.session);
      if (!access.authorized) {
        return NextResponse.json({ error: access.error || 'Forbidden' }, { status: access.status || 403 });
      }
    }

    const { buffer, metadata } = await WhatsAppCloudProvider.downloadMedia({
      mediaId: cleanMediaId,
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': metadata.mimeType || 'application/octet-stream',
        'Content-Length': String(buffer.length),
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err: any) {
    if (err instanceof WhatsAppApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status || 502 });
    }
    return NextResponse.json({ error: err?.message || 'Failed to retrieve media' }, { status: 500 });
  }
}

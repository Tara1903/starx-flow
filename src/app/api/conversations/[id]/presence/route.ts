import { NextRequest, NextResponse } from 'next/server';
import { InboxService } from '@/lib/inbox/inboxService';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isValidUuid } from '@/lib/crm/organizationHelper';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: 'Invalid conversation ID' }, { status: 400 });
    }

    const access = await InboxService.verifyConversationAccessLite(id, auth.session);
    if (!access.authorized) {
      return NextResponse.json({ error: access.error }, { status: access.status || 403 });
    }

    const rawBody = await req.json().catch(() => null);
    const body = rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)
      ? (rawBody as Record<string, unknown>)
      : {};
    const rawName = typeof body.agentName === 'string' ? body.agentName.trim() : '';
    const agentName = (rawName || auth.session.user.email || 'Staff Agent').slice(0, 120);
    const resolvedOrg = auth.session.memberships?.length ? auth.session.organizationId : null;

    // Register active viewer heartbeat backed by distributed persistence
    await InboxService.registerViewer(id, auth.session.user.id, agentName, resolvedOrg);

    // Check collision state
    const collision = await InboxService.getCollisionState(id, auth.session.user.id);

    return NextResponse.json({
      success: true,
      hasCollision: collision.hasCollision,
      activeViewers: collision.activeViewers,
    });
  } catch (err) {
    console.error('[API /api/conversations/[id]/presence POST error]:', err instanceof Error ? err.message : 'unknown');
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { revokeWorkspaceMetaConnection } from '@/lib/meta/credentialLifecycle';

/**
 * Disconnects and revokes an Instagram Business connection for the verified workspace.
 */
export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => ({}));
  const revokeUpstream = body?.revokeUpstream === true;

  const { revokedUpstream, tokenMask } = await revokeWorkspaceMetaConnection({
    organizationId: auth.session.organizationId,
    actorUserId: auth.session.user.id,
    provider: 'instagram',
    revokeUpstream,
  });

  return NextResponse.json({
    success: true,
    revokedUpstream,
    tokenMask,
    message: 'Instagram account disconnected and credentials cleared cleanly.',
  });
}

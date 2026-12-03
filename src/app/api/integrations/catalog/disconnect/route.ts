import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { revokeWorkspaceMetaConnection } from '@/lib/meta/credentialLifecycle';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const result = await revokeWorkspaceMetaConnection({
      organizationId: auth.session.organizationId,
      actorUserId: auth.session.user.id,
      provider: 'catalog',
      revokeUpstream: false,
    });

    return NextResponse.json({
      success: true,
      revoked: true,
      tokenMask: result.tokenMask,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to disconnect Meta Product Catalog');
  }
}

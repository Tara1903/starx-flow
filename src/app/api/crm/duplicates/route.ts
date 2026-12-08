import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { IdentityResolver } from '@/lib/crm/identityResolver';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    const { searchParams } = new URL(req.url);
    const email = searchParams.get('email');
    const phone = searchParams.get('phone');
    const name = searchParams.get('name');
    const excludeLeadId = searchParams.get('excludeLeadId');

    if (email || phone || name) {
      const matches = await IdentityResolver.checkCandidateDuplicates({
        userId: auth.session.user.id,
        organizationId: auth.session.organizationId,
        email,
        phone,
        name,
        excludeLeadId,
      });
      return NextResponse.json({
        success: true,
        matches,
        hasDuplicates: matches.length > 0,
      });
    }

    const clusters = await IdentityResolver.scanWorkspaceDuplicates({
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
    });

    return NextResponse.json({
      success: true,
      clusters,
      clusterCount: clusters.length,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to check duplicate contacts');
  }
}

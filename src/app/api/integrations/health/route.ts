import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { IntegrationHealthService } from '@/lib/integrations/healthService';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const probe = req.nextUrl.searchParams.get('probe') === 'true';
    const report = await IntegrationHealthService.getWorkspaceHealth({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      probe,
    });

    return NextResponse.json({
      success: true,
      ...report,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to inspect workspace integration health');
  }
}

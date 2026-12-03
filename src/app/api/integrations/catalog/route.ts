import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { MetaCatalogService } from '@/lib/meta/catalogService';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

/**
 * Returns tenant-scoped Meta Product Catalog status, discovered catalogs,
 * sync telemetry/errors, and active product previews (zero secret exposure).
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const status = await MetaCatalogService.getWorkspaceStatus(auth.session.organizationId);
    return NextResponse.json({
      success: true,
      organizationId: auth.session.organizationId,
      readOnly: true,
      ...status,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to read Meta catalog status');
  }
}

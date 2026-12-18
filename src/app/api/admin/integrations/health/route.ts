import { NextRequest, NextResponse } from 'next/server';
import { verifyPlatformAdmin } from '@/lib/auth/platformAdmin';
import { IntegrationHealthService } from '@/lib/integrations/healthService';
import { internalErrorResponse } from '@/lib/security/apiError';

export async function GET(req: NextRequest) {
  try {
    const admin = await verifyPlatformAdmin(req);
    if (!admin.ok) return admin.res;

    const probe = req.nextUrl.searchParams.get('probe') === 'true';
    const report = await IntegrationHealthService.getPlatformInfrastructureHealth({ probe });

    return NextResponse.json({
      success: true,
      ...report,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to inspect platform infrastructure health');
  }
}

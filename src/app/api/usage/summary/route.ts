import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { UsageReadError, UsageService } from '@/lib/usage/usageService';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const userId = auth.session.user.id;
    const orgId = auth.session.memberships?.length ? auth.session.organizationId : null;
    const [plan, summary] = await Promise.all([
      UsageService.resolveUserPlan(userId, orgId),
      UsageService.getMonthlySummary(userId, orgId),
    ]);

    return NextResponse.json({
      success: true,
      plan: {
        id: plan.id,
        name: plan.name,
        priceEur: plan.priceEur,
      },
      summary,
    });
  } catch (err) {
    if (err instanceof UsageReadError) return apiErrorResponse(503, 'USAGE_UNAVAILABLE', err.message);
    return internalErrorResponse(err, 'Failed to fetch monthly usage summary');
  }
}

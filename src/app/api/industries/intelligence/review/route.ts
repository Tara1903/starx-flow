import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { resolvePendingIndustryReview } from '@/lib/industries/autoConfigService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const ReviewSchema = z
  .object({
    action: z.enum(['apply_defaults', 'dismiss']),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON request body');
    }

    const parsed = ReviewSchema.safeParse(rawBody);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid review action');
    }

    const orgId = auth.session.organizationId || auth.session.user.id;
    const profile = await resolvePendingIndustryReview({
      organizationId: orgId,
      userId: auth.session.user.id,
      action: parsed.data.action,
      requirePersistence: process.env.NODE_ENV === 'production',
    });

    return NextResponse.json({
      success: true,
      profile,
      pendingReview: profile.industryConfig?.pendingReview || null,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to process industry review action');
  }
}

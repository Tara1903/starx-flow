import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { TeamService } from '@/lib/team/teamService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const AcceptInviteSchema = z
  .object({
    token: z.string().trim().min(10, 'Valid invitation token required').max(128),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON body');
    }

    const parsed = AcceptInviteSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid invite acceptance payload');
    }

    const result = await TeamService.acceptInvite({
      token: parsed.data.token,
      userId: auth.session.user.id,
      userEmail: auth.session.user.email,
    });

    if (!result.accepted) {
      const statusMap: Record<string, number> = {
        EMAIL_MISMATCH: 403,
        NOT_FOUND: 404,
        ALREADY_USED: 409,
        EXPIRED: 410,
        INTERNAL: 500,
      };
      const status = (result.errorCode && statusMap[result.errorCode]) || 400;
      const code = result.errorCode ? `INVITE_${result.errorCode}` : 'INVITE_INVALID';
      return apiErrorResponse(status, code, result.error || 'Unable to accept invitation');
    }

    return NextResponse.json({
      success: true,
      organizationId: result.organizationId,
      role: result.role,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to accept invitation');
  }
}

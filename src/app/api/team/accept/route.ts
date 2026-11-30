import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { browserCookieOptions, INVITATION_COOKIE, selectWorkspace } from '@/lib/auth/workspaceCookie';
import { TeamService } from '@/lib/team/teamService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const AcceptInviteSchema = z
  .object({
    token: z.string().trim().min(10, 'Valid invitation token required').max(128).optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    if (!req.headers.get('authorization')?.match(/^Bearer\s+\S+$/i)) {
      return apiErrorResponse(401, 'UNAUTHORIZED', 'Sign in to accept the invitation.');
    }
    const auth = await authenticateStaffRequest(req, { ignoreWorkspaceSelection: true });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    if (!auth.session.user.emailConfirmed) {
      return apiErrorResponse(403, 'EMAIL_UNVERIFIED', 'Confirm your email address before accepting the invitation.');
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON body');
    }

    const parsed = AcceptInviteSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid invite acceptance payload');
    }

    const token = parsed.data.token || req.cookies.get(INVITATION_COOKIE)?.value;
    if (!token) return apiErrorResponse(404, 'INVITE_NOT_FOUND', 'Reopen the invitation link from your email.');

    const result = await TeamService.acceptInvite({
      token,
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

    if (!result.organizationId) return apiErrorResponse(500, 'INVITE_INTERNAL', 'Workspace selection unavailable.');
    const response = NextResponse.json({
      success: true,
      organizationId: result.organizationId,
      role: result.role,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
    selectWorkspace(response, req, auth.session.user.id, result.organizationId);
    response.cookies.set(INVITATION_COOKIE, '', browserCookieOptions(req, 0));
    return response;
  } catch (err) {
    return internalErrorResponse(err, 'Failed to accept invitation');
  }
}

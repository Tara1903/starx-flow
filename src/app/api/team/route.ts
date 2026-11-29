import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { TeamService } from '@/lib/team/teamService';
import { UsageService } from '@/lib/usage/usageService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import {
  canonicalPayloadDigest,
  extractIdempotencyKey,
  IdempotencyConflictError,
  runWithIdempotency,
} from '@/lib/idempotency';

const InviteMemberSchema = z
  .object({
    email: z.string().email('Valid email address required').max(180),
    fullName: z.string().trim().max(120).optional(),
    role: z.enum(['admin', 'member']).optional().default('member'),
  })
  .strict();

const TeamListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(50),
});

const DeleteKindSchema = z.enum(['member', 'invite']);

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const { searchParams } = new URL(req.url);
    const parsedQuery = TeamListQuerySchema.safeParse({
      page: searchParams.get('page') ?? undefined,
      pageSize: searchParams.get('pageSize') ?? undefined,
    });
    if (!parsedQuery.success) {
      return zodValidationError(parsedQuery.error, 'Invalid pagination query parameters');
    }

    const isAdminOrOwner = auth.session.role === 'owner' || auth.session.role === 'admin';
    const allMembers = await TeamService.listMembersAndInvites({
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
      userEmail: auth.session.user.email,
      includeInviteUrls: isAdminOrOwner,
    });

    const { page, pageSize } = parsedQuery.data;
    const totalItems = allMembers.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const start = (page - 1) * pageSize;
    const members = allMembers.slice(start, start + pageSize);

    return NextResponse.json({
      success: true,
      members,
      pagination: { page, pageSize, totalItems, totalPages },
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to fetch team members');
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON body');
    }

    const parsed = InviteMemberSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid invitation details');
    }

    const rawIdemKey = extractIdempotencyKey(req, body as Record<string, unknown>);
    const scopedIdemKey = rawIdemKey
      ? `team-invite:${auth.session.organizationId || auth.session.user.id}:${rawIdemKey}`
      : null;

    const { result, deduplicated } = await runWithIdempotency(
      scopedIdemKey,
      async () => {
        const seatEntitlement = await UsageService.checkEntitlement(
          auth.session.user.id,
          'team_members' as any,
          1,
          auth.session.organizationId
        );
        if (!seatEntitlement.allowed) {
          return {
            errorStatus: 402 as const,
            errorCode: 'PLAN_LIMIT_REACHED',
            errorMessage: seatEntitlement.reason || 'Team seat limit reached',
          };
        }

        const existing = await TeamService.listMembersAndInvites({
          userId: auth.session.user.id,
          organizationId: auth.session.organizationId,
          userEmail: auth.session.user.email,
        });
        const cleanEmail = parsed.data.email.trim().toLowerCase();
        if (existing.some((m) => m.email.toLowerCase() === cleanEmail)) {
          return {
            errorStatus: 409 as const,
            errorCode: 'ALREADY_MEMBER',
            errorMessage: 'This user already belongs to or is invited to this workspace.',
          };
        }

        const created = await TeamService.createInvite({
          userId: auth.session.user.id,
          organizationId: auth.session.organizationId,
          email: cleanEmail,
          fullName: parsed.data.fullName,
          role: parsed.data.role,
        });

        return { errorStatus: null, created };
      },
      { requestDigest: scopedIdemKey ? canonicalPayloadDigest(parsed.data) : null }
    );

    if (result.errorStatus) {
      return apiErrorResponse(result.errorStatus, result.errorCode, result.errorMessage);
    }

    return NextResponse.json(
      {
        success: true,
        member: result.created.invite,
        token: result.created.token,
        emailDispatched: result.created.emailDispatched,
        deduplicated,
      },
      { status: deduplicated ? 200 : 201 }
    );
  } catch (err) {
    if (err instanceof IdempotencyConflictError) {
      return apiErrorResponse(422, err.code, err.message);
    }
    return internalErrorResponse(err, 'Failed to send team invitation');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id')?.trim();
    if (!id) {
      return apiErrorResponse(400, 'MISSING_ID', 'Member or invite id is required');
    }

    const kindParam = searchParams.get('kind');
    const parsedKind = DeleteKindSchema.safeParse(kindParam ?? 'member');
    if (!parsedKind.success) {
      return apiErrorResponse(422, 'VALIDATION_ERROR', 'kind query parameter must be member or invite');
    }

    await TeamService.revokeOrRemove({
      targetId: id,
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
      kind: parsedKind.data,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update workspace membership');
  }
}

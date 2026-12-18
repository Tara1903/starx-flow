import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { InviteCreationError, TeamService } from '@/lib/team/teamService';
import { queueAndroidAlert } from '@/lib/mobile/androidPushDelivery';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';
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
    const entCheck = await enforceEntitlement({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      category: 'api_requests_per_min',
      requireWriteAccess: false,
    });
    if (!entCheck.allowed) return entCheck.response;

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
    const salesGuard = await guardRestrictedSalesAccess(req, auth.session, 'team_invites');
    if (salesGuard) return salesGuard;
    const entCheck = await enforceEntitlement({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;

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

    const { result: created, deduplicated } = await runWithIdempotency(
      scopedIdemKey,
      () => TeamService.createInvite({
        userId: auth.session.user.id,
        organizationId: auth.session.organizationId,
        email: parsed.data.email,
        fullName: parsed.data.fullName,
        role: parsed.data.role,
      }),
      { requestDigest: scopedIdemKey ? canonicalPayloadDigest(parsed.data) : null }
    );

    return NextResponse.json(
      {
        success: true,
        member: created.invite,
        token: created.token,
        emailDispatched: created.emailDispatched,
        deduplicated,
      },
      { status: deduplicated ? 200 : 201 }
    );
  } catch (err) {
    if (err instanceof InviteCreationError) return apiErrorResponse(err.status, err.code, err.message);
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
    const salesGuard = await guardRestrictedSalesAccess(req, auth.session, 'team_invites');
    if (salesGuard) return salesGuard;
    const entCheck = await enforceEntitlement({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      category: 'api_requests_per_min',
      requireWriteAccess: false,
    });
    if (!entCheck.allowed) return entCheck.response;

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

    await queueAndroidAlert({
      organizationId: auth.session.organizationId,
      entityId: auth.session.organizationId,
      eventId: `team-revoke:${id}:${Date.now()}`,
      eventType: 'security_alert',
    }).catch(() => {});

    return NextResponse.json({ success: true });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update workspace membership');
  }
}

const UpdateRoleSchema = z.object({
  memberId: z.string().uuid(),
  role: z.enum(['owner', 'admin', 'member']),
}).strict();

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }
    const salesGuard = await guardRestrictedSalesAccess(req, auth.session, 'team_invites');
    if (salesGuard) return salesGuard;
    const entCheck = await enforceEntitlement({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      category: 'db_writes_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;

    const body = await req.json().catch(() => null);
    const parsed = UpdateRoleSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid member role update payload');
    }

    const result = await TeamService.updateMemberRole({
      actorUserId: auth.session.user.id,
      actorRole: auth.session.role,
      organizationId: auth.session.organizationId,
      memberId: parsed.data.memberId,
      targetRole: parsed.data.role,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    if (err instanceof InviteCreationError) return apiErrorResponse(err.status, err.code, err.message);
    return internalErrorResponse(err, 'Failed to update member role');
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import {
  getWorkspaceMetaCredentialStatus,
  revokeWorkspaceMetaConnection,
  rotateWorkspaceMetaCredential,
} from '@/lib/meta/credentialLifecycle';

const RotateCredentialSchema = z
  .object({
    provider: z.enum(['whatsapp', 'instagram', 'messenger', 'catalog']),
    newAccessToken: z.string().trim().min(16).max(2048),
    tokenExpiresAt: z.string().datetime().optional().nullable(),
  })
  .strict();

const RevokeCredentialSchema = z
  .object({
    provider: z.enum(['whatsapp', 'instagram', 'messenger', 'catalog']),
    revokeUpstream: z.boolean().optional().default(false),
  })
  .strict();

/**
 * Returns non-secret Meta credential health & masked identifiers scoped to the selected workspace.
 * Raw tokens and ciphertexts are NEVER exposed in HTTP responses.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const credentials = await getWorkspaceMetaCredentialStatus(auth.session.organizationId);
    return NextResponse.json({
      success: true,
      organizationId: auth.session.organizationId,
      credentials,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to read Meta credential health');
  }
}

/**
 * Rotates an organization's Meta channel token (encrypts via AES-256-GCM and audits rotation).
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = RotateCredentialSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid Meta credential rotation payload');
    }

    const result = await rotateWorkspaceMetaCredential({
      organizationId: auth.session.organizationId,
      actorUserId: auth.session.user.id,
      ...parsed.data,
    });

    return NextResponse.json({
      success: true,
      provider: parsed.data.provider,
      tokenMask: result.tokenMask,
    });
  } catch (err: any) {
    if (String(err?.message || '').includes('No ')) {
      return apiErrorResponse(404, 'NOT_FOUND', err.message);
    }
    return internalErrorResponse(err, 'Failed to rotate Meta credential');
  }
}

/**
 * Revokes an organization's Meta channel connection cleanly (local + optional upstream Graph revoke).
 */
export async function DELETE(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = RevokeCredentialSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid Meta revocation payload');
    }

    const result = await revokeWorkspaceMetaConnection({
      organizationId: auth.session.organizationId,
      actorUserId: auth.session.user.id,
      provider: parsed.data.provider,
      revokeUpstream: parsed.data.revokeUpstream,
    });

    return NextResponse.json({
      success: true,
      provider: parsed.data.provider,
      revokedUpstream: result.revokedUpstream,
      tokenMask: result.tokenMask,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to revoke Meta credential');
  }
}

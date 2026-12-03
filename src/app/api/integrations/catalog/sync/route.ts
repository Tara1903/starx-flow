import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { MetaCatalogService } from '@/lib/meta/catalogService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const ManualSyncSchema = z
  .object({
    catalogId: z.string().trim().min(1).max(160).optional(),
  })
  .strict();

/**
 * Triggers a manual on-demand Meta Product Catalog synchronization for the selected workspace.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => ({}));
    const parsed = ManualSyncSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid catalog sync request');
    }

    const summary = await MetaCatalogService.syncCatalogProducts({
      organizationId: auth.session.organizationId,
      actorUserId: auth.session.user.id,
      catalogId: parsed.data.catalogId,
      reason: 'manual',
    });

    return NextResponse.json({
      success: summary.errors.length === 0,
      ...summary,
    });
  } catch (err: any) {
    const msg = String(err?.message || 'Catalog sync failed');
    if (msg.includes('quota reached')) {
      return apiErrorResponse(402, 'ENTITLEMENT_EXCEEDED', msg);
    }
    if (msg.includes('not connected') || msg.includes('No selected')) {
      return apiErrorResponse(400, 'CATALOG_NOT_READY', msg);
    }
    return internalErrorResponse(err, 'Failed to synchronize Meta product catalog');
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { MetaCatalogService } from '@/lib/meta/catalogService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const SelectCatalogSchema = z
  .object({
    catalogId: z.string().trim().min(1).max(160),
    isSelected: z.boolean(),
    syncEnabled: z.boolean().optional().default(true),
    syncIntervalMinutes: z.number().int().min(15).max(10080).optional().default(360),
    triggerInitialSync: z.boolean().optional().default(true),
  })
  .strict();

/**
 * Allows workspace admins to select/deselect discovered Meta catalogs for AI Workforce sync.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    const parsed = SelectCatalogSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid catalog selection payload');
    }

    const updated = await MetaCatalogService.selectCatalog({
      organizationId: auth.session.organizationId,
      actorUserId: auth.session.user.id,
      catalogId: parsed.data.catalogId,
      isSelected: parsed.data.isSelected,
      syncEnabled: parsed.data.syncEnabled,
      syncIntervalMinutes: parsed.data.syncIntervalMinutes,
    });

    let syncSummary: Awaited<ReturnType<typeof MetaCatalogService.syncCatalogProducts>> | null = null;
    if (parsed.data.isSelected && parsed.data.triggerInitialSync) {
      try {
        syncSummary = await MetaCatalogService.syncCatalogProducts({
          organizationId: auth.session.organizationId,
          actorUserId: auth.session.user.id,
          catalogId: updated.id,
          reason: 'initial',
        });
      } catch (syncErr: any) {
        syncSummary = {
          syncedCatalogs: 0,
          importedProducts: 0,
          deactivatedProducts: 0,
          errors: [syncErr?.message || 'Initial catalog sync failed'],
        };
      }
    }

    return NextResponse.json({
      success: true,
      catalog: updated,
      syncSummary,
    });
  } catch (err: any) {
    if (String(err?.message || '').toLowerCase().includes('not found')) {
      return apiErrorResponse(404, 'NOT_FOUND', err.message);
    }
    return internalErrorResponse(err, 'Failed to update Meta catalog selection');
  }
}

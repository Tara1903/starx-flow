import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { MetaCatalogService } from '@/lib/meta/catalogService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const ConnectCatalogSchema = z
  .object({
    accessToken: z.string().trim().min(16).max(2048).optional(),
    catalogId: z.string().trim().regex(/^\d{5,32}$/, 'Catalog ID must be numeric').optional(),
    discoverOnly: z.boolean().optional().default(false),
  })
  .strict();

/**
 * Connects an authorized customer Meta catalog credential (admin/owner only)
 * or re-discovers available catalogs on the workspace's existing connected catalog credential.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => ({}));
    const parsed = ConnectCatalogSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid Meta catalog connection payload');
    }

    const { organizationId, user } = auth.session;

    if (parsed.data.discoverOnly || !parsed.data.accessToken) {
      if (!parsed.data.discoverOnly && !parsed.data.accessToken) {
        const existing = await MetaCatalogService.resolveWorkspaceCredentials(organizationId);
        if (!existing) {
          return apiErrorResponse(
            400,
            'BAD_REQUEST',
            'Provide a Meta access token with catalog_management permission or authorize via Meta OAuth.'
          );
        }
      }
      const catalogs = await MetaCatalogService.discoverCatalogs({
        organizationId,
        actorUserId: user.id,
        explicitCatalogIds: parsed.data.catalogId ? [parsed.data.catalogId] : [],
      });
      return NextResponse.json({
        success: true,
        discoveredCount: catalogs.length,
        catalogs,
      });
    }

    const result = await MetaCatalogService.connectWithToken({
      organizationId,
      actorUserId: user.id,
      accessToken: parsed.data.accessToken,
      catalogId: parsed.data.catalogId,
    });

    return NextResponse.json({
      success: true,
      tokenMask: result.tokenMask,
      scopes: result.scopes,
      discoveredCount: result.catalogs.length,
      catalogs: result.catalogs,
    });
  } catch (err: any) {
    const msg = String(err?.message || 'Failed to connect Meta catalog');
    if (msg.includes('permission') || msg.includes('validation') || msg.includes('token')) {
      return apiErrorResponse(400, 'CATALOG_AUTH_ERROR', msg);
    }
    return internalErrorResponse(err, 'Failed to connect Meta product catalog');
  }
}

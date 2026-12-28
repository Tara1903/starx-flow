import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceMobileRouteSecurity } from '@/lib/security/mobileRouteSecurity';
import { PushNotificationService } from '@/lib/mobile/pushNotificationService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const MarkReadSchema = z
  .object({
    notificationId: z.string().uuid().optional(),
    markAll: z.boolean().optional().default(false),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const sec = await enforceMobileRouteSecurity(req, '/api/mobile/v1/notifications/feed', auth.session);
    if (!sec.allowed) return apiErrorResponse(sec.status, sec.code || 'SECURITY_DENIED', sec.error || 'Request denied.');

    const feed = await PushNotificationService.listFeed({
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
      limit: 30,
    });

    return NextResponse.json(
      { success: true, ...feed },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load mobile notification feed');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const sec = await enforceMobileRouteSecurity(req, '/api/mobile/v1/notifications/feed', auth.session);
    if (!sec.allowed) return apiErrorResponse(sec.status, sec.code || 'SECURITY_DENIED', sec.error || 'Request denied.');

    const body = await req.json().catch(() => null);
    const parsed = MarkReadSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid notification read receipt payload');
    }

    const updatedCount = await PushNotificationService.markFeedRead({
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
      notificationId: parsed.data.notificationId,
      markAll: parsed.data.markAll,
    });

    return NextResponse.json({ success: true, updatedCount });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to mark notifications read');
  }
}

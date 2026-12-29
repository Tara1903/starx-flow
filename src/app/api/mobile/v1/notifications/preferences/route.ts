import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { enforceMobileRouteSecurity } from '@/lib/security/mobileRouteSecurity';
import { PushNotificationService } from '@/lib/mobile/pushNotificationService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const UpdatePreferencesSchema = z
  .object({
    enabled: z.boolean().optional(),
    previewMode: z.enum(['privacy_safe', 'standard']).optional(),
    notifyInbox: z.boolean().optional(),
    notifyHandoffs: z.boolean().optional(),
    notifyBookings: z.boolean().optional(),
    notifyLeads: z.boolean().optional(),
    notifyTasks: z.boolean().optional(),
    notifyOrders: z.boolean().optional(),
    notifyWorkflows: z.boolean().optional(),
    notifyAgents: z.boolean().optional(),
    notifySecurity: z.boolean().optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const sec = await enforceMobileRouteSecurity(req, '/api/mobile/v1/notifications/preferences', auth.session);
    if (!sec.allowed) return apiErrorResponse(sec.status, sec.code || 'SECURITY_DENIED', sec.error || 'Request denied.');

    const preferences = await PushNotificationService.getPreferences({
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
    });

    return NextResponse.json({ success: true, preferences });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load mobile notification preferences');
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const sec = await enforceMobileRouteSecurity(req, '/api/mobile/v1/notifications/preferences', auth.session);
    if (!sec.allowed) return apiErrorResponse(sec.status, sec.code || 'SECURITY_DENIED', sec.error || 'Request denied.');

    const body = await req.json().catch(() => null);
    const parsed = UpdatePreferencesSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid mobile notification preferences payload');
    }

    const preferences = await PushNotificationService.updatePreferences({
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
      ...parsed.data,
    });

    return NextResponse.json({ success: true, preferences });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update mobile notification preferences');
  }
}

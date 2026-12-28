import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { verifyPlatformAwareAppCheck, assertSuppliedDeviceNotRevoked } from '@/lib/security/mobileRouteSecurity';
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
    const appCheck = await verifyPlatformAwareAppCheck(req, '/api/mobile/v1/notifications/preferences');
    if (!appCheck.allowed) {
      return apiErrorResponse(403, 'APP_CHECK_FAILED', 'App attestation required');
    }

    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const devCheck = await assertSuppliedDeviceNotRevoked({ req, userId: auth.session.user.id, organizationId: auth.session.organizationId });
    if (!devCheck.ok) return apiErrorResponse(devCheck.status, devCheck.code, devCheck.error);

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
    const appCheck = await verifyPlatformAwareAppCheck(req, '/api/mobile/v1/notifications/preferences');
    if (!appCheck.allowed) {
      return apiErrorResponse(403, 'APP_CHECK_FAILED', 'App attestation required');
    }

    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const devCheck = await assertSuppliedDeviceNotRevoked({ req, userId: auth.session.user.id, organizationId: auth.session.organizationId });
    if (!devCheck.ok) return apiErrorResponse(devCheck.status, devCheck.code, devCheck.error);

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

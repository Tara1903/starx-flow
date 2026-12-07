import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { CalendarSyncService } from '@/lib/integrations/calendar/calendarSyncService';
import { queueAndroidAlert } from '@/lib/mobile/androidPushDelivery';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';

const StatusChange = z.object({
  status: z.enum(['scheduled', 'confirmed', 'completed', 'cancelled', 'no_show']),
}).strict();

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN', auth.error);
    }
    const restrictedDenial = await guardRestrictedSalesAccess(req, auth.session, 'calendar_writes');
    if (restrictedDenial) return restrictedDenial;
    if (!isSupabaseAdminConfigured) {
      return apiErrorResponse(503, 'CALENDAR_UNAVAILABLE', 'The workspace calendar is unavailable.');
    }
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) return apiErrorResponse(400, 'INVALID_APPOINTMENT', 'Invalid appointment identifier.');
    const parsed = StatusChange.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return zodValidationError(parsed.error, 'Invalid appointment status');

    const scope = supabaseAdmin.from('appointments');
    const { data: current, error: readError } = await scope
      .select('id,status,organization_id').eq('id', id)
      .eq('organization_id', auth.session.organizationId).maybeSingle();
    if (readError) throw readError;
    if (!current) return apiErrorResponse(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found in this workspace.');

    const nextStatus = parsed.data.status;
    const reconcileCancellation = async () => nextStatus === 'cancelled'
      ? await CalendarSyncService.cancelExternalAppointment(id, auth.session.organizationId).catch(() => false)
      : undefined;
    if (current.status === nextStatus) {
      return NextResponse.json({ appointment: current, unchanged: true, externalCancellationComplete: await reconcileCancellation() });
    }
    if (['completed', 'cancelled', 'no_show'].includes(current.status)
      || !['scheduled', 'confirmed'].includes(current.status)
      || nextStatus === 'scheduled') {
      return apiErrorResponse(409, 'INVALID_STATUS_TRANSITION', 'This appointment status cannot be changed to the requested state.');
    }

    const { data: updated, error: writeError } = await supabaseAdmin.from('appointments')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', id).eq('organization_id', auth.session.organizationId)
      .eq('status', current.status).select('*').maybeSingle();
    if (writeError) throw writeError;
    if (!updated) return apiErrorResponse(409, 'APPOINTMENT_CHANGED', 'Appointment changed while you were editing it. Refresh and try again.');
    await queueAndroidAlert({ organizationId: auth.session.organizationId, entityId: id, eventId: `${id}:${nextStatus}`,
      eventType: 'appointment_update' }).catch(() => console.warn('[Booking] Could not queue an Android alert.'));
    return NextResponse.json({ appointment: updated, externalCancellationComplete: await reconcileCancellation() });
  } catch (error) {
    return internalErrorResponse(error, 'Could not update appointment status');
  }
}

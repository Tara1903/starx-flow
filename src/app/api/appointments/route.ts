import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { reserveAppointment } from '@/lib/booking/appointmentReservation';
import { resolveValidOrganizationId } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { queueAndroidAlert } from '@/lib/mobile/androidPushDelivery';
import { enforceEntitlement } from '@/lib/entitlements/enforceEntitlement';
import { guardRestrictedSalesAccess } from '@/lib/sales/capabilityProfile';

const StaffAppointmentSchema = z.object({
  customer_name: z.string().trim().min(1).max(120),
  customer_email: z.string().trim().email().nullable().optional(),
  customer_phone: z.string().trim().max(40).nullable().optional(),
  service_name: z.string().trim().min(1).max(160),
  start_time: z.iso.datetime({ offset: true }),
  end_time: z.iso.datetime({ offset: true }),
  timezone: z.string().trim().min(1).max(80).optional(),
  status: z.enum(['scheduled', 'confirmed']).default('scheduled'),
  notes: z.string().trim().max(1000).nullable().optional(),
}).strict();

export async function GET(req: Request) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN', auth.error);
    }
    if (!isSupabaseAdminConfigured) {
      return apiErrorResponse(503, 'BOOKING_UNAVAILABLE', 'Could not load appointments. Try again shortly.');
    }
    const { user, organizationId, role, memberships } = auth.session;
    const query = supabaseAdmin.from('appointments')
      .select('id,user_id,organization_id,lead_id,customer_name,customer_phone,customer_email,service_name,start_time,end_time,timezone,status,notes,reminder_sent,created_at,updated_at')
      .order('start_time');
    const { data, error } = role === 'owner'
      ? await query.or(`organization_id.eq.${organizationId},and(organization_id.is.null,user_id.eq.${user.id})`)
      : await query.eq('organization_id', organizationId);
    if (error) throw error;
    return NextResponse.json({ appointments: data || [], organizationId: memberships?.length === 0 ? null : organizationId });
  } catch (error) {
    return internalErrorResponse(error, 'Failed to load appointments');
  }
}

export async function POST(req: Request) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN', auth.error);
    }
    const restrictedDenial = await guardRestrictedSalesAccess(req, auth.session, 'calendar_writes');
    if (restrictedDenial) return restrictedDenial;
    const parsed = StaffAppointmentSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return zodValidationError(parsed.error, 'Invalid appointment request');
    const data = parsed.data;
    const { user, memberships } = auth.session;
    const organizationId = memberships?.length === 0
      ? await resolveValidOrganizationId(user.id)
      : auth.session.organizationId;
    if (!organizationId) return apiErrorResponse(503, 'BOOKING_UNAVAILABLE', 'The workspace calendar is unavailable.');
    const entCheck = await enforceEntitlement({
      organizationId,
      userId: user.id,
      category: 'calendar_ops_per_min',
      requireWriteAccess: true,
    });
    if (!entCheck.allowed) return entCheck.response;
    const result = await reserveAppointment({
      userId: user.id,
      organizationId,
      customerName: data.customer_name,
      customerEmail: data.customer_email,
      customerPhone: data.customer_phone,
      serviceName: data.service_name,
      startTime: data.start_time,
      endTime: data.end_time,
      timezone: data.timezone,
      status: data.status,
      notes: data.notes,
    });
    if ('code' in result) {
      const status = result.code === 'SLOT_CONFLICT' ? 409 : result.code === 'INVALID_RESERVATION' ? 422 : 503;
      return apiErrorResponse(status, result.code, result.error);
    }
    await queueAndroidAlert({ organizationId, entityId: result.appointment.id,
      eventId: result.appointment.id, eventType: 'appointment_update' })
      .catch(() => console.warn('[Booking] Could not queue an Android calendar alert.'));
    return NextResponse.json({ appointment: result.appointment }, { status: 201 });
  } catch (error) {
    return internalErrorResponse(error, 'Failed to reserve appointment');
  }
}

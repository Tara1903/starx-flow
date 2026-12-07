import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { BusinessProfileService } from '@/lib/ai/businessProfileService';
import { ToolExecutor } from '@/lib/ai/tools/toolExecutor';
import { ReceptionistJobScheduler } from '@/lib/jobs/receptionistJobScheduler';
import { IdentityResolver } from '@/lib/crm/identityResolver';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { appointmentConfirmationCode, readAppointmentReplay } from '@/lib/booking/appointmentReservation';
import { isValidCalendarDate, nextWorkspaceDate, publicSchedule, serviceDuration } from '@/lib/booking/publicSchedule';
import { CalendarSyncService } from '@/lib/integrations/calendar/calendarSyncService';
import { authorizedBookingId, bookingManagementToken } from '@/lib/booking/managementToken';
import { queueAndroidAlert } from '@/lib/mobile/androidPushDelivery';
import { handleDemoBookingGet, handleDemoBookingPatch, handleDemoBookingPost } from '@/lib/booking/demoSandbox';
import { loadOrganizationEntitlements } from '@/lib/entitlements/enforceEntitlement';
import { SECURITY_RATE_LIMITS, sharedRateLimiter } from '@/lib/entitlements/rateLimiter';
import {
  canonicalPayloadDigest,
  extractIdempotencyKey,
} from '@/lib/idempotency';

const PublicBookingSchema = z
  .object({
    customerName: z.string().trim().min(2, 'Your name is required').max(120),
    customerEmail: z.string().email('Valid email required').optional().or(z.literal('')),
    customerPhone: z.string().trim().min(5, 'Valid phone required').max(40).optional().or(z.literal('')),
    serviceName: z.string().trim().min(1, 'Service selection required').max(160),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
    startHour: z.string().regex(/^\d{2}:\d{2}$/, 'Start time must be HH:MM'),
    notes: z.string().max(400).optional(),
    createDepositLink: z.boolean().optional().default(true),
    idempotencyKey: z.string().max(128).optional(),
  })
  .strict();

async function resolveBookingWorkspace(id: string): Promise<{ organizationId: string; userId: string } | null> {
  if (!isSupabaseAdminConfigured) {
    if (process.env.NODE_ENV !== 'production' && id && BusinessProfileService.hasInMemoryProfile(id)) {
      return { organizationId: id, userId: id };
    }
    return null;
  }
  if (!isValidUuid(id)) return null;
  const owner = supabaseAdmin.from('organization_members').select('organization_id,user_id').eq('role', 'owner');
  const { data, error } = await owner.eq('organization_id', id).order('created_at').order('user_id').limit(1).maybeSingle();
  if (error) throw error;
  if (data) return { organizationId: data.organization_id, userId: data.user_id };

  // Older public links used the workspace owner's user ID.
  const { data: legacy, error: legacyError } = await supabaseAdmin.from('organization_members')
    .select('organization_id,user_id').eq('role', 'owner').eq('user_id', id)
    .order('created_at').order('organization_id').limit(1).maybeSingle();
  if (legacyError) throw legacyError;
  return legacy ? { organizationId: legacy.organization_id, userId: legacy.user_id } : null;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ orgId: string }> }) {
  try {
    const { orgId } = await params;
    if (orgId === 'demo') return handleDemoBookingGet(req);
    const workspace = await resolveBookingWorkspace(orgId);
    if (!workspace) return apiErrorResponse(404, 'BOOKING_NOT_FOUND', 'This booking calendar is unavailable.');
    const { organizationId: resolvedOrg, userId } = workspace;
    const manageToken = req.headers.get('x-booking-management-token');
    if (manageToken) {
      const appointment = await readManagedAppointment(resolvedOrg, manageToken);
      if (!appointment) return apiErrorResponse(404, 'BOOKING_NOT_FOUND', 'Booking management link is unavailable.');
      const rescheduleDate = new URL(req.url).searchParams.get('rescheduleDate');
      if (rescheduleDate) {
        if (!isValidCalendarDate(rescheduleDate)) return apiErrorResponse(422, 'VALIDATION_ERROR', 'Choose a valid date.');
        const slots = await bookingChangeSlots(workspace, appointment, rescheduleDate);
        if (!slots) return rescheduleUnavailable();
        return NextResponse.json({ slots }, { headers: privateBookingHeaders });
      }
      return managedResponse(appointment);
    }
    const profile = await BusinessProfileService.getProfile(resolvedOrg, userId, true);

    const { searchParams } = new URL(req.url);
    const rawDate = searchParams.get('date');
    const dateParam = rawDate ?? nextWorkspaceDate(profile.timezone);
    if (!isValidCalendarDate(dateParam)) {
      return apiErrorResponse(422, 'VALIDATION_ERROR', 'date query parameter must be a valid YYYY-MM-DD date');
    }

    const catalog = profile.services || [];
    const serviceName = searchParams.get('service');
    const selected = serviceName ? catalog.find((service) => service.name === serviceName) : catalog[0];
    if (serviceName && !selected && (catalog.length > 0 || serviceName !== 'Consultation')) {
      return apiErrorResponse(422, 'INVALID_SERVICE', 'Choose an available service.');
    }
    const requestedSlots = publicSchedule(profile, dateParam, serviceDuration(selected?.durationMinutes));
    const availability = await CalendarSyncService.checkAvailability({ organizationId: resolvedOrg, date: dateParam, requestedSlots });
    const availableSlots = requestedSlots.filter((_, index) => availability.slots[index].available).map((slot) => slot.label);

    return NextResponse.json({
      success: true,
      organizationId: profile.organizationId,
      businessName: profile.businessName,
      businessType: profile.businessType,
      location: profile.location,
      timezone: profile.timezone,
      services: catalog.map((s) => ({
        id: s.id,
        name: s.name,
        priceEur: s.priceEur ?? s.price ?? 0,
        currency: s.currency || 'EUR',
        durationMinutes: serviceDuration(s.durationMinutes),
        description: s.description || '',
      })),
      policies: profile.policies || {},
      date: dateParam,
      availableSlots,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to load public booking calendar');
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ orgId: string }> }) {
  try {
    const { orgId } = await params;

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid booking JSON');
    }

    const parsed = PublicBookingSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid booking request');
    }

    const { customerName, customerEmail, customerPhone, serviceName, date, startHour, notes } =
      parsed.data;
    if (!customerEmail && !customerPhone) {
      return apiErrorResponse(422, 'CONTACT_REQUIRED', 'Provide either an email or phone number to confirm booking.');
    }
    if (orgId === 'demo') {
      return handleDemoBookingPost({ serviceName, date, startHour });
    }

    const workspace = await resolveBookingWorkspace(orgId);
    if (!workspace) return apiErrorResponse(404, 'BOOKING_NOT_FOUND', 'This booking calendar is unavailable.');
    const { organizationId: resolvedOrg, userId } = workspace;
    const profile = await BusinessProfileService.getProfile(resolvedOrg, userId, true);
    const matchedService = (profile.services || []).find(
      (s) => s.name.toLowerCase() === serviceName.toLowerCase()
    );
    const verifiedPriceEur = Number(matchedService?.priceEur ?? matchedService?.price ?? 0);

    const key = extractIdempotencyKey(req, body as Record<string, unknown>);
    const request = key
      ? { key: `public:${key}`, digest: canonicalPayloadDigest(parsed.data) }
      : undefined;

    const replay = request && await readAppointmentReplay(resolvedOrg, request);
    if (replay) {
      if (!replay.appointment) return apiErrorResponse(422, 'IDEMPOTENCY_KEY_REUSED', 'This booking request key was already used with different details.');
      const appointment = replay.appointment;
      if (appointment.status === 'cancelled') {
        return apiErrorResponse(409, 'BOOKING_CANCELLED', 'This reservation was cancelled. Select a new slot to book again.');
      }
      return NextResponse.json({
        success: true, appointmentId: appointment.id, confirmationCode: appointmentConfirmationCode(appointment.id),
        startTime: new Date(appointment.start_time).toISOString(), endTime: new Date(appointment.end_time).toISOString(),
        serviceName: appointment.service_name,
        managementToken: bookingManagementToken(resolvedOrg, appointment.id),
        amountEur: verifiedPriceEur, paymentLink: null, deduplicated: true,
      }, { headers: privateBookingHeaders });
    }
    if (!matchedService && (profile.services?.length || serviceName.toLowerCase() !== 'consultation')) {
      return apiErrorResponse(422, 'INVALID_SERVICE', 'Choose an available service.');
    }
    const slot = publicSchedule(profile, date, serviceDuration(matchedService?.durationMinutes))
      .find((candidate) => candidate.startHour === startHour);
    if (!slot) return apiErrorResponse(422, 'INVALID_DATE_TIME', 'Please choose a time offered for this service.');
    const availability = await CalendarSyncService.checkAvailability({ organizationId: resolvedOrg, date, requestedSlots: [slot] });
    // The database resolves overlaps atomically and returns successful concurrent retries.
    if (availability.slots[0].conflictReason?.startsWith('Slot occupied (external_')) {
      return apiErrorResponse(409, 'BOOKING_CONFLICT', 'This time is occupied. Please choose another slot.');
    }

    const visitorIp = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'visitor';
    const bookingRl = sharedRateLimiter.consumeMemory({
      bucketKey: `booking:${resolvedOrg}:${visitorIp}`,
      capacityPerWindow: SECURITY_RATE_LIMITS.publicBookingPerVisitor.limit,
      windowSeconds: SECURITY_RATE_LIMITS.publicBookingPerVisitor.windowSeconds,
      burstMultiplier: 1,
    });
    if (!bookingRl.allowed) {
      return NextResponse.json(
        { error: 'Too many booking attempts. Please try again later.', code: 'RATE_LIMIT_EXCEEDED' },
        { status: 429, headers: { 'Retry-After': String(bookingRl.retryAfterSeconds) } },
      );
    }
    const bookingEnt = await loadOrganizationEntitlements(resolvedOrg);
    if (bookingEnt.isReadOnly) {
      return apiErrorResponse(403, 'BOOKING_PAUSED', 'This workspace is currently in read-only mode.');
    }

    const booking = await ToolExecutor.executeTool(
      'bookAppointment',
      {
        customerName,
        customerEmail: customerEmail || undefined,
        customerPhone: customerPhone || undefined,
        serviceName: matchedService?.name || serviceName,
        startTime: slot.startTime,
        endTime: slot.endTime,
        notes: notes || 'Booked via public booking page',
      },
      { userId, organizationId: resolvedOrg, actorType: 'ai_agent', bookingRequest: request, bookingTimezone: profile.timezone }
    );

    if (!booking.success) {
      const status = booking.conflict ? 409 : booking.errorCode === 'BOOKING_UNAVAILABLE' ? 503 : 422;
      return apiErrorResponse(
        status,
        booking.conflict ? 'BOOKING_CONFLICT' : booking.errorCode || 'BOOKING_UNAVAILABLE',
        booking.error || 'Unable to reserve slot'
      );
    }

    const { appointmentId, confirmationCode, deduplicated, startTime, endTime } = booking.data;
    if (booking.data.status === 'cancelled') {
      return apiErrorResponse(409, 'BOOKING_CANCELLED', 'This reservation was cancelled. Select a new slot to book again.');
    }
    const confirmedService = booking.data.serviceName as string;

    if (!deduplicated) {
      await queueAndroidAlert({ organizationId: resolvedOrg, entityId: appointmentId, eventId: appointmentId,
        eventType: 'appointment_update' }).catch(() => console.warn('[Booking] Could not queue an Android alert.'));
      try {
        const identity = await IdentityResolver.resolveCustomer({
          userId,
          organizationId: resolvedOrg,
          channel: 'web',
          externalUserId: customerPhone || customerEmail || customerName,
          senderName: customerName,
          email: customerEmail || undefined,
          phone: customerPhone || undefined,
        });
        if (isValidUuid(identity.leadId)) {
          await supabaseAdmin.from('appointments').update({ lead_id: identity.leadId })
            .eq('id', appointmentId).eq('organization_id', resolvedOrg);
        }
      } catch {
        // CRM linkage cannot undo a committed appointment.
      }

      await ReceptionistJobScheduler.scheduleAppointmentReminder({
        organizationId: resolvedOrg,
        appointmentId,
        customerName,
        customerPhone: customerPhone || null,
        customerEmail: customerEmail || null,
        serviceName: confirmedService,
        startTime,
        channel: customerPhone ? 'whatsapp' : 'email',
        hoursNotice: 24,
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      appointmentId,
      confirmationCode,
      startTime,
      endTime,
      serviceName: confirmedService,
      managementToken: bookingManagementToken(resolvedOrg, appointmentId),
      amountEur: verifiedPriceEur,
      paymentLink: null,
      deduplicated,
    }, { status: deduplicated ? 200 : 201, headers: privateBookingHeaders });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to confirm public booking');
  }
}

const managedFields = 'id,status,start_time,end_time,service_name,timezone,customer_name,customer_phone,customer_email';
const privateBookingHeaders = { 'Cache-Control': 'private, no-store' };

async function readManagedAppointment(organizationId: string, token: string) {
  const id = authorizedBookingId(organizationId, token);
  if (!id) return null;
  const { data, error } = await supabaseAdmin.from('appointments').select(managedFields)
    .eq('organization_id', organizationId).eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

function managedResponse(appointment: { id: string; status: string; start_time: string; service_name: string; timezone: string }, externalCancellationComplete?: boolean) {
  return NextResponse.json({
    success: true, status: appointment.status, startTime: appointment.start_time,
    serviceName: appointment.service_name, timezone: appointment.timezone,
    confirmationCode: appointmentConfirmationCode(appointment.id), externalCancellationComplete,
  }, { headers: privateBookingHeaders });
}

const BookingChangeSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('cancel') }).strict(),
  z.object({
    action: z.literal('reschedule'),
    date: z.string().refine(isValidCalendarDate),
    startHour: z.string().regex(/^\d{2}:\d{2}$/),
    expectedStartTime: z.iso.datetime({ offset: true }),
  }).strict(),
]);

function rescheduleUnavailable() {
  return apiErrorResponse(409, 'RESCHEDULE_UNAVAILABLE', 'Contact the business to reschedule this appointment.');
}

async function bookingChangeSlots(
  workspace: { organizationId: string; userId: string },
  appointment: { id: string; status: string; start_time: string; end_time: string; customer_name?: string | null; customer_email?: string | null; customer_phone?: string | null },
  date: string,
) {
  if (!['scheduled', 'confirmed'].includes(appointment.status) || Date.parse(appointment.start_time) <= Date.now()) return null;
  const { organizationId, userId } = workspace;
  const [{ error }, profile] = await Promise.all([
    supabaseAdmin.from('external_calendar_events').select('appointment_id')
      .eq('organization_id', organizationId).eq('appointment_id', appointment.id).neq('status', 'cancelled').limit(1),
    BusinessProfileService.getProfile(organizationId, userId, true),
  ]);
  if (error) throw error;
  const duration = (Date.parse(appointment.end_time) - Date.parse(appointment.start_time)) / 60_000;
  if (!Number.isInteger(duration) || duration <= 0) return null;
  const candidates = publicSchedule(profile, date, duration)
    .filter(slot => Date.parse(slot.startTime) !== Date.parse(appointment.start_time));
  const availability = await CalendarSyncService.checkAvailability({
    organizationId, date, requestedSlots: candidates, excludeAppointmentId: appointment.id,
  });
  return candidates.filter((_, index) => availability.slots[index].available)
    .map(slot => ({ ...slot, timezone: profile.timezone }));
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ orgId: string }> }) {
  try {
    const { orgId } = await params;
    const token = req.headers.get('x-booking-management-token') || '';
    const body = BookingChangeSchema.safeParse(await req.json().catch(() => null));
    if (!body.success) return zodValidationError(body.error, 'Invalid booking action');
    if (orgId === 'demo') return handleDemoBookingPatch(token, body.data);
    const workspace = await resolveBookingWorkspace(orgId);
    const current = workspace && await readManagedAppointment(workspace.organizationId, token);
    if (!workspace || !current) return apiErrorResponse(404, 'BOOKING_NOT_FOUND', 'Booking management link is unavailable.');
    const { organizationId } = workspace;
    const action = body.data;
    if (action.action === 'reschedule') {
      if (Date.parse(action.expectedStartTime) !== Date.parse(current.start_time)) {
        return apiErrorResponse(409, 'BOOKING_CHANGED', 'This appointment changed. Reload and try again.');
      }
      const slots = await bookingChangeSlots(workspace, current, action.date);
      if (!slots) return rescheduleUnavailable();
      const slot = slots.find(candidate => candidate.startHour === action.startHour);
      if (!slot) return apiErrorResponse(409, 'BOOKING_CONFLICT', 'Choose another available time.');

      const externalUpdated = await CalendarSyncService.rescheduleExternalAppointment(current, organizationId, slot.startTime, slot.endTime, slot.timezone);
      if (!externalUpdated) return apiErrorResponse(502, 'CALENDAR_SYNC_FAILED', 'The connected calendar could not be updated. Your appointment was not changed.');

      const { data: updated, error } = await supabaseAdmin.from('appointments')
        .update({ start_time: slot.startTime, end_time: slot.endTime, timezone: slot.timezone, updated_at: new Date().toISOString() })
        .eq('organization_id', organizationId).eq('id', current.id).eq('status', current.status)
        .eq('start_time', current.start_time).eq('end_time', current.end_time).gt('start_time', new Date().toISOString())
        .select(managedFields).maybeSingle();
      if (error?.code === '23P01') {
        await CalendarSyncService.rescheduleExternalAppointment(current, organizationId, current.start_time, current.end_time, current.timezone).catch(() => undefined);
        return apiErrorResponse(409, 'BOOKING_CONFLICT', 'Choose another available time.');
      }
      if (error) {
        await CalendarSyncService.rescheduleExternalAppointment(current, organizationId, current.start_time, current.end_time, current.timezone).catch(() => undefined);
        throw error;
      }
      if (!updated) {
        await CalendarSyncService.rescheduleExternalAppointment(current, organizationId, current.start_time, current.end_time, current.timezone).catch(() => undefined);
        return apiErrorResponse(409, 'BOOKING_CHANGED', 'This appointment changed. Reload and try again.');
      }
      await queueAndroidAlert({ organizationId, entityId: updated.id, eventId: `${updated.id}:${slot.startTime}`,
        eventType: 'appointment_update' }).catch(() => console.warn('[Booking] Could not queue an Android alert.'));
      if (updated.customer_phone || updated.customer_email) {
        await ReceptionistJobScheduler.scheduleAppointmentReminder({
          organizationId, appointmentId: updated.id, customerName: updated.customer_name,
          customerPhone: updated.customer_phone, customerEmail: updated.customer_email,
          serviceName: updated.service_name, startTime: updated.start_time,
        }).catch(() => console.warn('[Booking] Could not queue rescheduled appointment reminder.'));
      }
      return managedResponse(updated);
    }
    if (current.status === 'cancelled') {
      return managedResponse(current, await CalendarSyncService.cancelExternalAppointment(current.id, organizationId).catch(() => false));
    }
    if (!['scheduled', 'confirmed'].includes(current.status) || Date.parse(current.start_time) <= Date.now()) {
      return apiErrorResponse(409, 'BOOKING_CLOSED', 'This appointment can no longer be cancelled online.');
    }
    const { data, error } = await supabaseAdmin.from('appointments')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('organization_id', organizationId).eq('id', current.id).eq('status', current.status)
      .eq('start_time', current.start_time).gt('start_time', new Date().toISOString())
      .select(managedFields).maybeSingle();
    if (error) throw error;
    if (!data) return apiErrorResponse(409, 'BOOKING_CHANGED', 'This appointment changed. Reload and try again.');
    await queueAndroidAlert({ organizationId, entityId: data.id, eventId: `${data.id}:cancelled`,
      eventType: 'appointment_update' }).catch(() => console.warn('[Booking] Could not queue an Android alert.'));
    return managedResponse(data, await CalendarSyncService.cancelExternalAppointment(current.id, organizationId).catch(() => false));
  } catch (err) {
    return internalErrorResponse(err, 'Failed to update appointment');
  }
}

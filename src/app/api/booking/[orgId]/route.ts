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
    const workspace = await resolveBookingWorkspace(orgId);
    if (!workspace) return apiErrorResponse(404, 'BOOKING_NOT_FOUND', 'This booking calendar is unavailable.');
    const { organizationId: resolvedOrg, userId } = workspace;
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
        amountEur: verifiedPriceEur, paymentLink: null, deduplicated: true,
      });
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
      amountEur: verifiedPriceEur,
      paymentLink: null,
      deduplicated,
    }, { status: deduplicated ? 200 : 201 });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to confirm public booking');
  }
}

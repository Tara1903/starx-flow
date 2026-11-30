import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { BusinessProfileService } from '@/lib/ai/businessProfileService';
import { ToolExecutor } from '@/lib/ai/tools/toolExecutor';
import { ReceptionistJobScheduler } from '@/lib/jobs/receptionistJobScheduler';
import { IdentityResolver } from '@/lib/crm/identityResolver';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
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

function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const dt = new Date(`${dateStr}T00:00:00.000Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === dateStr;
}

function parseSlotIso(dateStr: string, hourStr: string): string | null {
  if (!isValidCalendarDate(dateStr) || !/^\d{2}:\d{2}$/.test(hourStr)) return null;
  const [hh, mm] = hourStr.split(':').map(Number);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  const dt = new Date(`${dateStr}T${hourStr}:00.000Z`);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString();
}

async function resolveBookingWorkspace(id: string): Promise<{ organizationId: string; userId: string } | null> {
  if (!isSupabaseAdminConfigured || !isValidUuid(id)) return null;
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
    const profile = await BusinessProfileService.getProfile(resolvedOrg, userId);

    const { searchParams } = new URL(req.url);
    const rawDate = searchParams.get('date');
    const dateParam = rawDate ?? new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    if (!isValidCalendarDate(dateParam)) {
      return apiErrorResponse(422, 'VALIDATION_ERROR', 'date query parameter must be a valid YYYY-MM-DD date');
    }

    let availableSlots: string[] = [];
    const avail = await ToolExecutor.executeTool(
      'checkCalendarAvailability',
      { date: dateParam },
      { userId, organizationId: resolvedOrg, actorType: 'ai_agent' }
    );
    if (avail.success && Array.isArray(avail.data?.availableSlots)) {
      availableSlots = avail.data.availableSlots;
    }

    return NextResponse.json({
      success: true,
      organizationId: profile.organizationId,
      businessName: profile.businessName,
      businessType: profile.businessType,
      location: profile.location,
      timezone: profile.timezone,
      services: (profile.services || []).map((s) => ({
        id: s.id,
        name: s.name,
        priceEur: s.priceEur ?? s.price ?? 0,
        currency: s.currency || 'EUR',
        durationMinutes: s.durationMinutes || 45,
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
    const profile = await BusinessProfileService.getProfile(resolvedOrg, userId);
    const matchedService = (profile.services || []).find(
      (s) => s.name.toLowerCase() === serviceName.toLowerCase()
    );
    const durationMins = matchedService?.durationMinutes || 45;
    const verifiedPriceEur = Number(matchedService?.priceEur ?? matchedService?.price ?? 0);

    const startIso = parseSlotIso(date, startHour);
    if (!startIso) {
      return apiErrorResponse(422, 'INVALID_DATE_TIME', 'Please select a valid calendar date and HH:MM start time.');
    }
    const endIso = new Date(Date.parse(startIso) + durationMins * 60000).toISOString();

    const key = extractIdempotencyKey(req, body as Record<string, unknown>);
    const request = key
      ? { key: `public:${key}`, digest: canonicalPayloadDigest(parsed.data) }
      : undefined;

    const booking = await ToolExecutor.executeTool(
      'bookAppointment',
      {
        customerName,
        customerEmail: customerEmail || undefined,
        customerPhone: customerPhone || undefined,
        serviceName: matchedService?.name || serviceName,
        startTime: startIso,
        endTime: endIso,
        notes: notes || 'Booked via public booking page',
      },
      { userId, organizationId: resolvedOrg, actorType: 'ai_agent', bookingRequest: request }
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

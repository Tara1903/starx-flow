import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { BusinessProfileService } from '@/lib/ai/businessProfileService';
import { ToolExecutor } from '@/lib/ai/tools/toolExecutor';
import { BookingPaymentService } from '@/lib/booking/bookingPaymentService';
import { ReceptionistJobScheduler } from '@/lib/jobs/receptionistJobScheduler';
import { IdentityResolver } from '@/lib/crm/identityResolver';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import {
  canonicalPayloadDigest,
  extractIdempotencyKey,
  IdempotencyConflictError,
  runWithIdempotency,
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

export async function GET(req: NextRequest, { params }: { params: Promise<{ orgId: string }> }) {
  try {
    const { orgId } = await params;
    const resolvedOrg = (await lookupExistingOrganizationId(orgId, orgId)) || orgId;
    const profile = await BusinessProfileService.getProfile(resolvedOrg, orgId);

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
      { userId: orgId, organizationId: resolvedOrg, actorType: 'ai_agent' }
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
    const resolvedOrg = (await lookupExistingOrganizationId(orgId, orgId)) || orgId;

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid booking JSON');
    }

    const parsed = PublicBookingSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid booking request');
    }

    const { customerName, customerEmail, customerPhone, serviceName, date, startHour, notes, createDepositLink } =
      parsed.data;
    if (!customerEmail && !customerPhone) {
      return apiErrorResponse(422, 'CONTACT_REQUIRED', 'Provide either an email or phone number to confirm booking.');
    }

    const profile = await BusinessProfileService.getProfile(resolvedOrg, orgId);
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

    const rawIdemKey = extractIdempotencyKey(req, body as Record<string, unknown>);
    const scopedIdemKey = rawIdemKey ? `public-book:${resolvedOrg}:${rawIdemKey}` : null;
    const digest = scopedIdemKey
      ? canonicalPayloadDigest({
          orgId: resolvedOrg,
          customerName,
          customerEmail,
          customerPhone,
          serviceName,
          date,
          startHour,
          notes,
          createDepositLink,
        })
      : null;

    const { result, deduplicated } = await runWithIdempotency(
      scopedIdemKey,
      async () => {
        let resolvedLeadId: string | null = null;
        try {
          const ident = await IdentityResolver.resolveCustomer({
            userId: orgId,
            organizationId: isValidUuid(resolvedOrg) ? resolvedOrg : null,
            channel: 'web',
            externalUserId: customerPhone || customerEmail || customerName,
            senderName: customerName,
            email: customerEmail || undefined,
            phone: customerPhone || undefined,
          });
          resolvedLeadId = ident.leadId;
        } catch {
          // Non-blocking CRM linkage
        }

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
          {
            userId: orgId,
            organizationId: resolvedOrg,
            leadId: resolvedLeadId,
            actorType: 'ai_agent',
          }
        );

        if (!booking.success) {
          return {
            errorStatus: booking.conflict ? (409 as const) : (422 as const),
            errorCode: booking.conflict ? 'BOOKING_CONFLICT' : 'BOOKING_UNAVAILABLE',
            errorMessage: booking.error || 'Unable to reserve slot',
          };
        }

        const appointmentId = booking.data?.appointmentId as string;

        if (customerPhone || customerEmail) {
          await ReceptionistJobScheduler.scheduleAppointmentReminder({
            organizationId: resolvedOrg,
            appointmentId,
            customerName,
            customerPhone: customerPhone || null,
            customerEmail: customerEmail || null,
            serviceName: matchedService?.name || serviceName,
            startTime: startIso,
            channel: customerPhone ? 'whatsapp' : 'email',
            hoursNotice: 24,
          }).catch(() => {});
        }

        let paymentLink: { token: string; payUrl: string; amountEur: number } | null = null;
        if (createDepositLink && verifiedPriceEur > 0) {
          const link = await BookingPaymentService.createPaymentLink({
            userId: orgId,
            organizationId: resolvedOrg,
            appointmentId,
            leadId: resolvedLeadId,
            customerName,
            customerEmail: customerEmail || null,
            customerPhone: customerPhone || null,
            serviceName: matchedService?.name || serviceName,
            amountEur: verifiedPriceEur,
          });
          paymentLink = {
            token: link.token,
            payUrl: link.payUrl,
            amountEur: link.amountEur,
          };
        }

        return {
          errorStatus: null,
          payload: {
            success: true,
            appointmentId,
            confirmationCode: booking.data?.confirmationCode,
            startTime: startIso,
            endTime: endIso,
            serviceName: matchedService?.name || serviceName,
            amountEur: verifiedPriceEur,
            paymentLink,
          },
        };
      },
      { requestDigest: digest }
    );

    if (result.errorStatus) {
      return apiErrorResponse(result.errorStatus, result.errorCode, result.errorMessage);
    }

    return NextResponse.json(
      { ...result.payload, deduplicated },
      { status: deduplicated ? 200 : 201 }
    );
  } catch (err) {
    if (err instanceof IdempotencyConflictError) {
      return apiErrorResponse(422, err.code, err.message);
    }
    return internalErrorResponse(err, 'Failed to confirm public booking');
  }
}

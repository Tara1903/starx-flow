import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { ReputationRecoveryService } from '@/lib/automation/reputationRecoveryService';
import { BookingPaymentService } from '@/lib/booking/bookingPaymentService';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const RecoveryActionSchema = z.discriminatedUnion('mode', [
  z
    .object({
      mode: z.literal('review_request'),
      appointmentId: z.string().min(1),
      customerName: z.string().min(1),
      customerPhone: z.string().optional().nullable(),
      customerEmail: z.string().email().optional().nullable(),
      leadId: z.string().optional().nullable(),
      serviceName: z.string().min(1),
      delayHours: z.number().min(0).max(72).optional(),
    })
    .strict(),
  z
    .object({
      mode: z.literal('noshow_recovery'),
      appointmentId: z.string().min(1),
      customerName: z.string().min(1),
      customerPhone: z.string().optional().nullable(),
      customerEmail: z.string().email().optional().nullable(),
      serviceName: z.string().min(1),
    })
    .strict(),
  z
    .object({
      mode: z.literal('winback_sweep'),
      daysInactive: z.number().int().min(14).max(180).optional().default(45),
      limit: z.number().int().min(1).max(25).optional().default(15),
    })
    .strict(),
  z
    .object({
      mode: z.literal('deposit_link'),
      appointmentId: z.string().optional().nullable(),
      leadId: z.string().optional().nullable(),
      customerName: z.string().min(1),
      customerEmail: z.string().email().optional().nullable(),
      customerPhone: z.string().optional().nullable(),
      serviceName: z.string().min(1),
      amountEur: z.number().min(1).max(10000),
    })
    .strict(),
]);

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, auth.status === 403 ? 'FORBIDDEN' : 'UNAUTHORIZED', auth.error);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON payload');
    }
    const parsed = RecoveryActionSchema.safeParse(body);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid automation recovery request');
    }

    const data = parsed.data;
    const baseCtx = {
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
    };

    if (data.mode === 'review_request') {
      const res = await ReputationRecoveryService.handleAppointmentCompleted({
        ...baseCtx,
        appointmentId: data.appointmentId,
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        customerEmail: data.customerEmail,
        leadId: data.leadId,
        serviceName: data.serviceName,
        delayHours: data.delayHours,
      });
      return NextResponse.json({ success: true, mode: data.mode, result: res });
    }

    if (data.mode === 'noshow_recovery') {
      const res = await ReputationRecoveryService.handleAppointmentNoShow({
        ...baseCtx,
        appointmentId: data.appointmentId,
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        customerEmail: data.customerEmail,
        serviceName: data.serviceName,
      });
      return NextResponse.json({ success: true, mode: data.mode, result: res });
    }

    if (data.mode === 'deposit_link') {
      const link = await BookingPaymentService.createPaymentLink({
        ...baseCtx,
        appointmentId: data.appointmentId,
        leadId: data.leadId,
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        customerPhone: data.customerPhone,
        serviceName: data.serviceName,
        amountEur: data.amountEur,
      });
      return NextResponse.json({ success: true, mode: data.mode, paymentLink: link }, { status: 201 });
    }

    const sweep = await ReputationRecoveryService.runWinBackSweep({
      ...baseCtx,
      daysInactive: data.daysInactive,
      limit: data.limit,
    });
    return NextResponse.json({ success: true, mode: data.mode, result: sweep });
  } catch (err) {
    return internalErrorResponse(err, 'Automation recovery execution failed');
  }
}

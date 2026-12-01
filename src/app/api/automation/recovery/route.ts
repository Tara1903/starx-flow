import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { ReputationRecoveryService } from '@/lib/automation/reputationRecoveryService';
import { BOOKING_DEPOSIT_UNAVAILABLE_MESSAGE } from '@/lib/booking/bookingPaymentService';
import { ToolExecutor } from '@/lib/ai/tools/toolExecutor';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

const RecoveryActionSchema = z.discriminatedUnion('mode', [
  z
    .object({
      mode: z.literal('review_request'),
      appointmentId: z.uuid(),
      customerName: z.string().min(1).optional(),
      customerPhone: z.string().optional().nullable(),
      customerEmail: z.string().email().optional().nullable(),
      leadId: z.string().optional().nullable(),
      serviceName: z.string().min(1).optional(),
      delayHours: z.number().min(0).max(72).optional(),
    })
    .strict(),
  z
    .object({
      mode: z.literal('noshow_recovery'),
      appointmentId: z.uuid(),
      customerName: z.string().min(1).optional(),
      customerPhone: z.string().optional().nullable(),
      customerEmail: z.string().email().optional().nullable(),
      serviceName: z.string().min(1).optional(),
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

    let appointment: {
      id: string; status: string; customer_name: string; customer_phone: string | null;
      customer_email: string | null; service_name: string; lead_id: string | null;
    } | null = null;
    if (data.mode === 'review_request' || data.mode === 'noshow_recovery') {
      const requiredStatus = data.mode === 'review_request' ? 'completed' : 'no_show';
      if (!isSupabaseAdminConfigured) {
        if (process.env.NODE_ENV === 'production') {
          return apiErrorResponse(503, 'AUTOMATION_UNAVAILABLE', 'Appointment verification is unavailable.');
        }
        const memRow = ToolExecutor.getAppointment(data.appointmentId);
        if (!memRow || (memRow.organization_id && memRow.organization_id !== auth.session.organizationId)) {
          return apiErrorResponse(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found in this workspace.');
        }
        if (memRow.status !== requiredStatus) {
          return apiErrorResponse(409, 'INVALID_APPOINTMENT_STATUS', `Appointment must be ${requiredStatus} before outreach.`);
        }
        appointment = {
          id: memRow.id,
          status: memRow.status,
          customer_name: memRow.customer_name,
          customer_phone: memRow.customer_phone || null,
          customer_email: memRow.customer_email || null,
          service_name: memRow.service_name,
          lead_id: memRow.lead_id || null,
        };
      } else {
        const { data: row, error } = await supabaseAdmin.from('appointments')
          .select('id,status,customer_name,customer_phone,customer_email,service_name,lead_id')
          .eq('id', data.appointmentId).eq('organization_id', auth.session.organizationId).maybeSingle();
        if (error) throw error;
        if (!row) return apiErrorResponse(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found in this workspace.');
        if (row.status !== requiredStatus) {
          return apiErrorResponse(409, 'INVALID_APPOINTMENT_STATUS', `Appointment must be ${requiredStatus} before outreach.`);
        }
        appointment = row;
      }
    }

    if (data.mode === 'review_request') {
      const res = await ReputationRecoveryService.handleAppointmentCompleted({
        ...baseCtx,
        appointmentId: appointment!.id,
        customerName: appointment!.customer_name,
        customerPhone: appointment!.customer_phone,
        customerEmail: appointment!.customer_email,
        leadId: appointment!.lead_id,
        serviceName: appointment!.service_name,
        delayHours: data.delayHours,
      });
      return NextResponse.json({ success: true, mode: data.mode, result: res });
    }

    if (data.mode === 'noshow_recovery') {
      const res = await ReputationRecoveryService.handleAppointmentNoShow({
        ...baseCtx,
        appointmentId: appointment!.id,
        customerName: appointment!.customer_name,
        customerPhone: appointment!.customer_phone,
        customerEmail: appointment!.customer_email,
        serviceName: appointment!.service_name,
      });
      return NextResponse.json({ success: true, mode: data.mode, result: res });
    }

    if (data.mode === 'deposit_link') {
      return apiErrorResponse(503, 'DEPOSIT_CHECKOUT_UNAVAILABLE', BOOKING_DEPOSIT_UNAVAILABLE_MESSAGE);
    }

    if (auth.session.role === 'agent') {
      return apiErrorResponse(403, 'FORBIDDEN', 'An owner or administrator must start a win-back sweep.');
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

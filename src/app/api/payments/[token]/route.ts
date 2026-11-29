import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { BookingPaymentService } from '@/lib/booking/bookingPaymentService';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';
import { extractIdempotencyKey, IdempotencyConflictError, runWithIdempotency } from '@/lib/idempotency';

const PaymentTokenSchema = z
  .string()
  .trim()
  .min(8, 'Invalid payment token')
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid payment token format');

export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const parsedToken = PaymentTokenSchema.safeParse(token);
    if (!parsedToken.success) {
      return apiErrorResponse(422, 'INVALID_TOKEN', 'Invalid payment link token');
    }

    const link = await BookingPaymentService.getPaymentLink(parsedToken.data);
    if (!link) {
      return apiErrorResponse(404, 'NOT_FOUND', 'Payment link not found');
    }

    return NextResponse.json({
      success: true,
      payment: {
        id: link.id,
        token: link.token,
        serviceName: link.serviceName,
        customerFirstName: link.customerName.split(/\s+/)[0] || 'Client',
        amountEur: link.amountEur,
        currency: link.currency,
        status: link.status,
        paidAt: link.paidAt || null,
      },
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to fetch payment link');
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const parsedToken = PaymentTokenSchema.safeParse(token);
    if (!parsedToken.success) {
      return apiErrorResponse(422, 'INVALID_TOKEN', 'Invalid payment link token');
    }

    const cleanToken = parsedToken.data;
    const rawIdemKey = extractIdempotencyKey(req);
    const scopedKey = rawIdemKey ? `pay-settle:${cleanToken}:${rawIdemKey}` : null;

    const { result: confirmed, deduplicated } = await runWithIdempotency(
      scopedKey,
      () => BookingPaymentService.confirmPayment(cleanToken),
      { requestDigest: cleanToken }
    );

    if (!confirmed.success || !confirmed.link) {
      const status = confirmed.errorCode === 'INVALID_STATE' ? 409 : 404;
      const code = confirmed.errorCode === 'INVALID_STATE' ? 'PAYMENT_STATE_INVALID' : 'NOT_FOUND';
      return apiErrorResponse(status, code, confirmed.error || 'Unable to confirm payment');
    }

    return NextResponse.json({
      success: true,
      alreadyPaid: Boolean(confirmed.alreadyPaid),
      deduplicated,
      payment: {
        id: confirmed.link.id,
        token: confirmed.link.token,
        status: confirmed.link.status,
        paidAt: confirmed.link.paidAt,
        amountEur: confirmed.link.amountEur,
        serviceName: confirmed.link.serviceName,
      },
    });
  } catch (err) {
    if (err instanceof IdempotencyConflictError) {
      return apiErrorResponse(422, err.code, err.message);
    }
    return internalErrorResponse(err, 'Failed to settle payment');
  }
}

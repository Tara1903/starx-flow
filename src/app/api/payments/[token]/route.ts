import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { BookingPaymentService } from '@/lib/booking/bookingPaymentService';
import { apiErrorResponse, internalErrorResponse } from '@/lib/security/apiError';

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
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to fetch payment link');
  }
}

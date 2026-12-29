import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sendEightCharOtp } from '@/lib/auth/otpService';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { resolveTrustedClientIp } from '@/lib/security/trustedClientIp';

const SendOtpBodySchema = z
  .object({
    email: z.string().trim().email('Please enter a valid email address.').max(254),
    purpose: z.enum(['login', 'signup', 'verification']).optional().default('login'),
    metadata: z
      .object({
        owner_name: z.string().trim().max(120).optional(),
        business_name: z.string().trim().max(160).optional(),
        business_type: z.string().trim().max(80).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = SendOtpBodySchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Email address is required.' },
        { status: 400 }
      );
    }

    const result = await sendEightCharOtp({
      email: parsed.data.email,
      purpose: parsed.data.purpose,
      metadata: parsed.data.metadata,
      ipAddress: resolveTrustedClientIp(req),
    });

    if (!result.success) {
      const isRateLimited = result.code === 'RATE_LIMITED';
      const isUnavailable = result.code === 'DELIVERY_FAILED' || result.code === 'SERVICE_UNAVAILABLE';
      const headers =
        isRateLimited && result.retryAfterSeconds
          ? { 'Retry-After': String(result.retryAfterSeconds) }
          : undefined;
      return NextResponse.json(
        {
          success: false,
          code: result.code,
          retryAfterSeconds: result.retryAfterSeconds,
          error: result.error || 'Failed to send verification code.',
        },
        { status: isRateLimited ? 429 : isUnavailable ? 503 : 400, headers }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'An 8-character verification code has been sent to your email.',
      expiresAt: result.expiresAt,
    });
  } catch (err: unknown) {
    console.error('[StarX API /api/auth/otp/send error]:', err);
    return NextResponse.json(
      { success: false, error: sanitizeClientError(err, 'An unexpected error occurred.') },
      { status: 500 }
    );
  }
}

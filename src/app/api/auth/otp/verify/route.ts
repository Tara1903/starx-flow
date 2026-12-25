import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyEightCharOtp } from '@/lib/auth/otpService';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';

const VerifyOtpSchema = z
  .object({
    email: z.string().trim().email('Valid email address is required.').max(254),
    code: z.string().trim().min(8, '8-character verification code is required.').max(16),
  })
  .strict();

const verifyBuckets = new Map<string, { count: number; resetAt: number }>();

function checkVerifyThrottle(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  if (verifyBuckets.size > 2000) {
    for (const [k, v] of verifyBuckets) {
      if (v.resetAt <= now) verifyBuckets.delete(k);
    }
  }
  const existing = verifyBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    verifyBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= max) return false;
  existing.count += 1;
  return true;
}

function resolveTrustedIp(req: NextRequest): string {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',').pop()?.trim();
  const realIp = req.headers.get('x-real-ip')?.trim();
  const forwarded = req.headers.get('x-forwarded-for')?.split(',').pop()?.trim();
  return vercelIp || realIp || forwarded || '127.0.0.1';
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = VerifyOtpSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || 'Email and 8-character code are required.' },
        { status: 400 }
      );
    }

    const ip = resolveTrustedIp(req);
    const emailNorm = parsed.data.email.toLowerCase();
    if (!checkVerifyThrottle(`ip:${ip}`, 30, 5 * 60 * 1000) || !checkVerifyThrottle(`email:${emailNorm}`, 10, 5 * 60 * 1000)) {
      return NextResponse.json(
        { success: false, code: 'RATE_LIMITED', error: 'Too many verification attempts. Please wait a few minutes.' },
        { status: 429, headers: { 'Retry-After': '60' } }
      );
    }

    const result = await verifyEightCharOtp({
      email: emailNorm,
      code: parsed.data.code,
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Verification failed.' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      user: result.user,
      tokenHash: result.tokenHash,
      emailOtp: result.emailOtp,
      isNewUser: result.isNewUser,
    });
  } catch (err: unknown) {
    console.error('[StarX API /api/auth/otp/verify error]:', err);
    return NextResponse.json(
      { success: false, error: sanitizeClientError(err, 'An unexpected error occurred.') },
      { status: 500 }
    );
  }
}

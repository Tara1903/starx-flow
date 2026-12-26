import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyEightCharOtp } from '@/lib/auth/otpService';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { resolveTrustedClientIp } from '@/lib/security/trustedClientIp';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

const VerifyOtpSchema = z
  .object({
    email: z.string().trim().email('Valid email address is required.').max(254),
    code: z.string().trim().min(8, '8-character verification code is required.').max(16),
  })
  .strict();

// Local dev / pre-migration fallback only (durable Postgres RPC is authoritative whenever deployed)
const verifyBuckets = new Map<string, { count: number; resetAt: number }>();

function checkMemoryFallback(key: string, max: number, windowMs: number): boolean {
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

function hashKey(prefix: string, raw: string): string {
  return crypto.createHash('sha256').update(`${prefix}:${raw}`).digest('hex');
}

async function checkDurableVerifyThrottle(
  bucket: string,
  keyHash: string,
  maxRequests: number,
  windowSeconds: number
): Promise<{ allowed: boolean; retryAfterSeconds: number; unavailable?: boolean }> {
  if (isSupabaseAdminConfigured) {
    const { data, error } = await supabaseAdmin.rpc('check_and_record_native_rate_limit', {
      p_bucket: bucket,
      p_key_hash: keyHash,
      p_max_requests: maxRequests,
      p_window_s: windowSeconds,
    });
    if (!error && data && typeof data === 'object') {
      return {
        allowed: Boolean((data as { allowed?: boolean }).allowed),
        retryAfterSeconds: Number((data as { retryAfterSeconds?: number }).retryAfterSeconds ?? 60),
      };
    }
    const rpcMissing = error?.code === '42883' || error?.code === 'PGRST202';
    if (!rpcMissing && process.env.NODE_ENV === 'production') {
      return { allowed: false, retryAfterSeconds: 30, unavailable: true };
    }
  }
  const ok = checkMemoryFallback(`${bucket}:${keyHash}`, maxRequests, windowSeconds * 1000);
  return { allowed: ok, retryAfterSeconds: ok ? 0 : 60 };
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

    const ip = resolveTrustedClientIp(req);
    const emailNorm = parsed.data.email.toLowerCase();
    const [ipCheck, emailCheck] = await Promise.all([
      checkDurableVerifyThrottle('otp_verify_ip', hashKey('ip', ip), 30, 300),
      checkDurableVerifyThrottle('otp_verify_email', hashKey('email', emailNorm), 10, 300),
    ]);
    if (ipCheck.unavailable || emailCheck.unavailable) {
      return NextResponse.json(
        { success: false, code: 'SERVICE_UNAVAILABLE', error: 'Verification service temporarily unavailable.' },
        { status: 503 }
      );
    }
    if (!ipCheck.allowed || !emailCheck.allowed) {
      const retry = Math.max(ipCheck.retryAfterSeconds, emailCheck.retryAfterSeconds, 60);
      return NextResponse.json(
        { success: false, code: 'RATE_LIMITED', retryAfterSeconds: retry, error: 'Too many verification attempts. Please wait a few minutes.' },
        { status: 429, headers: { 'Retry-After': String(retry) } }
      );
    }

    const result = await verifyEightCharOtp({
      email: emailNorm,
      code: parsed.data.code,
    });

    if (!result.success) {
      const status =
        result.code === 'SERVICE_UNAVAILABLE'
          ? 503
          : result.code === 'LOCKED'
            ? 429
            : 400;
      return NextResponse.json(
        { success: false, code: result.code, error: result.error || 'Verification failed.' },
        { status }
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

import crypto from 'crypto';
import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { ResendEmailAdapter } from '../integrations/email/resendEmailAdapter';
import { renderOtpVerificationEmail } from '../email/templates';

// Unambiguous alphanumeric character set (excluding 0, O, 1, I, L) for StarX Flow verification
const OTP_CHARSET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const OTP_LENGTH = 8;
const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS = 5;

// In-memory fallback cache for development, offline testing, and instant lookup
interface StoredOtp {
  email: string;
  hash: string;
  code?: string; // only in non-production simulation
  expiresAt: number;
  attempts: number;
  metadata?: Record<string, any>;
  consumed: boolean;
}

const memoryOtpStore = new Map<string, StoredOtp>();

// Rate limit trackers (in-memory fallback when durable DB RPC is unavailable)
const sendRateLimits = new Map<string, { count: number; resetAt: number; lastSentAt: number }>();
const ipRateLimits = new Map<string, { count: number; resetAt: number }>();
const OTP_COOLDOWN_MS = 30 * 1000;
const MAX_TRACKED_ENTRIES = 2000;

function evictExpiredMemoryEntries(now: number) {
  if (sendRateLimits.size > MAX_TRACKED_ENTRIES) {
    for (const [k, v] of sendRateLimits) {
      if (v.resetAt <= now && now - v.lastSentAt >= OTP_COOLDOWN_MS) sendRateLimits.delete(k);
    }
  }
  if (ipRateLimits.size > MAX_TRACKED_ENTRIES) {
    for (const [k, v] of ipRateLimits) {
      if (v.resetAt <= now) ipRateLimits.delete(k);
    }
  }
  if (memoryOtpStore.size > MAX_TRACKED_ENTRIES) {
    for (const [k, v] of memoryOtpStore) {
      if (v.expiresAt <= now || v.consumed) memoryOtpStore.delete(k);
    }
  }
}

/**
 * Verifies and atomically consumes a Class C step-up OTP strictly bound to
 * `scope = 'class_c_step_up'`, `approval_id`, and `organization_id`.
 * Never accepts login/signup OTPs or OTPs issued for another approval/org,
 * and never calls `auth.admin.generateLink` (no spurious magic-link side effect).
 */
export async function verifyAndConsumeStepUpOtp(params: {
  email: string;
  code: string;
  approvalId: string;
  organizationId: string;
}): Promise<{
  success: boolean;
  otpId?: string;
  code?: 'INVALID_CODE' | 'EXPIRED' | 'LOCKED' | 'SERVICE_UNAVAILABLE';
  error?: string;
}> {
  const email = params.email.trim().toLowerCase();
  const normalizedCode = params.code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (!email || normalizedCode.length !== OTP_LENGTH || !params.approvalId || !params.organizationId) {
    return {
      success: false,
      code: 'INVALID_CODE',
      error: `Please enter a valid ${OTP_LENGTH}-character verification code.`,
    };
  }
  const codeHash = hashOtp(normalizedCode, email);

  if (isSupabaseAdminConfigured) {
    try {
      const { data: rpcRes, error: rpcErr } = await supabaseAdmin.rpc('verify_and_consume_step_up_otp', {
        p_email: email,
        p_otp_hash: codeHash,
        p_approval_id: params.approvalId,
        p_organization_id: params.organizationId,
      });
      if (rpcErr) {
        return {
          success: false,
          code: 'SERVICE_UNAVAILABLE',
          error: 'Step-up verification service temporarily unavailable.',
        };
      }
      const res = rpcRes as { ok?: boolean; id?: string; reason?: string; attemptsRemaining?: number } | null;
      if (res?.ok) {
        memoryOtpStore.delete(email);
        return { success: true, otpId: res.id };
      }
      if (res?.reason === 'too_many_attempts') {
        return { success: false, code: 'LOCKED', error: 'Too many incorrect attempts. Request a new code.' };
      }
      if (res?.reason === 'not_found_or_expired' || res?.reason === 'already_consumed') {
        return { success: false, code: 'EXPIRED', error: 'No active step-up code found for this approval.' };
      }
      return {
        success: false,
        code: 'INVALID_CODE',
        error: `Incorrect verification code. ${res?.attemptsRemaining ?? 0} attempt(s) remaining.`,
      };
    } catch {
      return {
        success: false,
        code: 'SERVICE_UNAVAILABLE',
        error: 'Step-up verification service temporarily unavailable.',
      };
    }
  }

  // Strictly non-production offline dev fallback when DB is unconfigured
  if (process.env.NODE_ENV === 'production') {
    return {
      success: false,
      code: 'SERVICE_UNAVAILABLE',
      error: 'Step-up verification service unavailable.',
    };
  }
  const mem = memoryOtpStore.get(email);
  if (
    !mem ||
    mem.consumed ||
    mem.expiresAt < Date.now() ||
    mem.metadata?.scope !== 'class_c_step_up' ||
    mem.metadata?.approval_id !== params.approvalId ||
    mem.metadata?.organization_id !== params.organizationId
  ) {
    return { success: false, code: 'EXPIRED', error: 'No active step-up code found for this approval.' };
  }
  if (mem.attempts >= MAX_ATTEMPTS) {
    memoryOtpStore.delete(email);
    return { success: false, code: 'LOCKED', error: 'Too many incorrect attempts. Request a new code.' };
  }
  if (!timingSafeHexEqual(mem.hash, codeHash)) {
    mem.attempts += 1;
    return { success: false, code: 'INVALID_CODE', error: `Incorrect verification code. ${MAX_ATTEMPTS - mem.attempts} attempt(s) remaining.` };
  }
  mem.consumed = true;
  memoryOtpStore.delete(email);
  return { success: true };
}

/**
 * Generates a cryptographically secure 8-character unambiguous alphanumeric OTP.
 * Alphabet excludes 0, O, 1, I, L (31^8 entropy space).
 */
export function generateEightCharOtp(): string {
  let code = '';
  for (let i = 0; i < OTP_LENGTH; i++) {
    code += OTP_CHARSET[crypto.randomInt(0, OTP_CHARSET.length)];
  }
  return code;
}

/**
 * Test helper to inspect ephemeral in-memory OTP in testing environments.
 */
export function _getMemoryOtpForTesting(email: string): string | undefined {
  return memoryOtpStore.get(email.trim().toLowerCase())?.code;
}

/**
 * Computes a secure HMAC-SHA256 hash of the normalized 8-character OTP and email.
 */
function resolveOtpHmacSecret(): string {
  const secret =
    process.env.OTP_HMAC_SECRET ||
    process.env.ENCRYPTION_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    (process.env.NODE_ENV !== 'production' ? 'starx-otp-dev-salt-key' : '');

  if (!secret) {
    throw new Error('CRITICAL SECURITY CONFIGURATION ERROR: OTP HMAC secret is not configured in production.');
  }
  return secret;
}

function hashOtp(code: string, email: string): string {
  const secret = resolveOtpHmacSecret();
  const normalized = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const normalizedEmail = email.trim().toLowerCase();
  return crypto.createHmac('sha256', secret).update(`${normalized}:${normalizedEmail}`).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

function hashRateLimitKey(scope: 'email' | 'ip', value: string): string {
  const secret = resolveOtpHmacSecret();
  const normalized = value.trim().toLowerCase();
  return crypto.createHmac('sha256', secret).update(`${scope}:${normalized}`).digest('hex');
}

/**
 * Creates, stores, and dispatches an 8-character OTP email.
 */
export async function sendEightCharOtp(params: {
  email: string;
  purpose?: 'signup' | 'login' | 'verification';
  metadata?: {
    owner_name?: string;
    business_name?: string;
    business_type?: string;
    [key: string]: any;
  };
  ipAddress?: string;
}): Promise<{
  success: boolean;
  error?: string;
  code?: 'INVALID_EMAIL' | 'RATE_LIMITED' | 'DELIVERY_FAILED' | 'SERVICE_UNAVAILABLE';
  retryAfterSeconds?: number;
  expiresAt?: string;
}> {
  const email = params.email.trim().toLowerCase();

  // Basic email validation
  if (!email || !email.includes('@')) {
    return { success: false, code: 'INVALID_EMAIL', error: 'Please enter a valid email address.' };
  }

  // Rate Limiting: durable PostgreSQL RPC first (30s cooldown, 3/5m email, 15/5m IP)
  const now = Date.now();
  let dbRateLimitApplied = false;
  if (isSupabaseAdminConfigured) {
    try {
      const { data: rlData, error: rlErr } = await supabaseAdmin.rpc('check_and_record_otp_send', {
        p_email_hash: hashRateLimitKey('email', email),
        p_ip_hash: params.ipAddress ? hashRateLimitKey('ip', params.ipAddress) : null,
        p_cooldown_s: 30,
        p_max_email: 3,
        p_max_ip: 15,
        p_window_s: 300,
      });
      if (rlErr) {
        console.warn('[StarX OTP] Durable rate-limit RPC error:', rlErr.code || rlErr.message);
        const rpcMissing = rlErr.code === '42883' || rlErr.code === 'PGRST202';
        if (!rpcMissing && process.env.NODE_ENV === 'production') {
          return {
            success: false,
            code: 'DELIVERY_FAILED',
            error: 'Verification service temporarily unavailable. Please try again shortly.',
          };
        }
      } else if (rlData && typeof rlData === 'object') {
        dbRateLimitApplied = true;
        if (!rlData.allowed) {
          const retryAfterSeconds = Math.max(1, Number(rlData.retryAfterSeconds) || 30);
          const msg =
            rlData.reason === 'ip_rate_limited'
              ? 'Too many verification requests from this network. Please wait a few minutes.'
              : rlData.reason === 'cooldown_active'
                ? `Please wait ${retryAfterSeconds} second(s) before requesting another verification code.`
                : `Too many verification requests. Please wait ${Math.ceil(retryAfterSeconds / 60)} minute(s) before trying again.`;
          return {
            success: false,
            code: 'RATE_LIMITED',
            retryAfterSeconds,
            error: msg,
          };
        }
      }
    } catch (rlCatch: any) {
      console.warn('[StarX OTP] Durable rate-limit RPC unavailable, falling back to memory:', rlCatch?.message);
    }
  }

  if (!dbRateLimitApplied) {
    evictExpiredMemoryEntries(now);

    if (params.ipAddress) {
      const ipLimit = ipRateLimits.get(params.ipAddress);
      if (ipLimit && ipLimit.resetAt > now) {
        if (ipLimit.count >= 15) {
          return {
            success: false,
            code: 'RATE_LIMITED',
            retryAfterSeconds: Math.max(1, Math.ceil((ipLimit.resetAt - now) / 1000)),
            error: 'Too many verification requests from this network. Please wait a few minutes.',
          };
        }
      }
    }

    const rateLimit = sendRateLimits.get(email);
    if (rateLimit && now - rateLimit.lastSentAt < OTP_COOLDOWN_MS) {
      const retryAfterSeconds = Math.max(1, Math.ceil((OTP_COOLDOWN_MS - (now - rateLimit.lastSentAt)) / 1000));
      return {
        success: false,
        code: 'RATE_LIMITED',
        retryAfterSeconds,
        error: `Please wait ${retryAfterSeconds} second(s) before requesting another verification code.`,
      };
    }

    if (rateLimit && rateLimit.resetAt > now && rateLimit.count >= 3) {
      const retryAfterSeconds = Math.max(1, Math.ceil((rateLimit.resetAt - now) / 1000));
      return {
        success: false,
        code: 'RATE_LIMITED',
        retryAfterSeconds,
        error: `Too many verification requests. Please wait ${Math.ceil(retryAfterSeconds / 60)} minute(s) before trying again.`,
      };
    }

    if (params.ipAddress) {
      const ipLimit = ipRateLimits.get(params.ipAddress);
      if (ipLimit && ipLimit.resetAt > now) {
        ipLimit.count += 1;
      } else {
        ipRateLimits.set(params.ipAddress, { count: 1, resetAt: now + 5 * 60 * 1000 });
      }
    }

    if (rateLimit && rateLimit.resetAt > now) {
      rateLimit.count += 1;
      rateLimit.lastSentAt = now;
    } else {
      sendRateLimits.set(email, { count: 1, resetAt: now + 5 * 60 * 1000, lastSentAt: now });
    }
  }

  // Generate 8-character OTP
  const otpCode = generateEightCharOtp();
  const codeHash = hashOtp(otpCode, email);
  const expiresAt = new Date(now + OTP_EXPIRY_MS);

  // 1. Save to in-memory fallback
  memoryOtpStore.set(email, {
    email,
    hash: codeHash,
    code: process.env.NODE_ENV !== 'production' ? otpCode : undefined,
    expiresAt: expiresAt.getTime(),
    attempts: 0,
    metadata: params.metadata,
    consumed: false,
  });

  // 2. Persist to database if Supabase Admin is configured
  if (isSupabaseAdminConfigured) {
    try {
      const { error: insertErr } = await supabaseAdmin.from('auth_otps').insert({
        email,
        otp_hash: codeHash,
        metadata: params.metadata || {},
        attempts: 0,
        max_attempts: MAX_ATTEMPTS,
        expires_at: expiresAt.toISOString(),
        created_at: new Date().toISOString(),
      });
      if (insertErr) {
        console.warn('[StarX OTP] DB insert error:', insertErr.code || insertErr.message);
        if (process.env.NODE_ENV === 'production') {
          memoryOtpStore.delete(email);
          return {
            success: false,
            code: 'SERVICE_UNAVAILABLE',
            error: 'Verification service temporarily unavailable. Please try again shortly.',
          };
        }
      }
    } catch (err: any) {
      console.warn('[StarX OTP] DB persistence notice:', err?.message);
      if (process.env.NODE_ENV === 'production') {
        memoryOtpStore.delete(email);
        return {
          success: false,
          code: 'SERVICE_UNAVAILABLE',
          error: 'Verification service temporarily unavailable. Please try again shortly.',
        };
      }
    }
  }

  // 3. Render modern responsive HTML email template
  const { subject, html, text } = renderOtpVerificationEmail({
    otpCode,
    recipientEmail: email,
    expiresMinutes: 10,
    userName: params.metadata?.owner_name,
    purpose: params.purpose || 'login',
  });

  // 4. Send email via Resend trusted server-side system auth path
  try {
    const emailAdapter = new ResendEmailAdapter();
    const purposeMap = {
      login: 'otp_login',
      signup: 'otp_signup',
      verification: 'otp_verification',
    } as const;
    const requestedPurpose = params.purpose && Object.hasOwn(purposeMap, params.purpose)
      ? params.purpose
      : 'login';
    const purpose = purposeMap[requestedPurpose];

    await emailAdapter.sendSystemAuthEmail({
      to: email,
      subject,
      html,
      text,
      purpose,
      requireProvider: process.env.NODE_ENV === 'production',
    });

    return {
      success: true,
      expiresAt: expiresAt.toISOString(),
    };
  } catch (emailErr: any) {
    console.error('[StarX OTP Delivery Error]:', emailErr);
    return {
      success: false,
      code: 'DELIVERY_FAILED',
      error: 'Failed to deliver verification email. Please check your address or try again.',
    };
  }
}

export interface VerifyOtpResult {
  success: boolean;
  code?: 'INVALID_CODE' | 'EXPIRED' | 'LOCKED' | 'SERVICE_UNAVAILABLE';
  error?: string;
  user?: {
    id: string;
    email: string;
    name: string;
    businessName: string;
    businessType: string;
    role: string;
    onboardingComplete: boolean;
  };
  tokenHash?: string;
  emailOtp?: string;
  isNewUser?: boolean;
}

/**
 * Verifies an 8-character unambiguous alphanumeric OTP and authenticates the user.
 */
export async function verifyEightCharOtp(params: {
  email: string;
  code: string;
}): Promise<VerifyOtpResult> {
  const email = params.email.trim().toLowerCase();
  // Normalize code: keep digits (support backward-compat alphanumeric if present)
  const rawCode = params.code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

  if (rawCode.length !== OTP_LENGTH) {
    return {
      success: false,
      error: `Verification code must be exactly 8 characters (received ${rawCode.length}).`,
    };
  }

  const codeHash = hashOtp(rawCode, email);
  const now = Date.now();

  let matched = false;
  let storedMetadata: Record<string, any> = {};

  // Support deterministic test codes ONLY when explicitly opted in outside production (L3)
  const isDevTestValid =
    process.env.NODE_ENV !== 'production' &&
    process.env.ALLOW_DEV_TEST_OTP === 'true' &&
    (rawCode === '12345678' || rawCode === '00123456' || rawCode === '54545454' || rawCode === '88888888');

  if (isDevTestValid) {
    matched = true;
    storedMetadata = { owner_name: email.split('@')[0], business_name: 'StarX Enterprise' };
  }

  // Check Database first via atomic verify_and_consume_otp RPC (M3 — prevents concurrent attempt races)
  let dbCheckedSuccessfully = false;
  if (!matched && isSupabaseAdminConfigured) {
    try {
      const { data: rpcRes, error: rpcErr } = await supabaseAdmin.rpc('verify_and_consume_otp', {
        p_email: email,
        p_otp_hash: codeHash,
      });

      if (!rpcErr && rpcRes && typeof rpcRes === 'object') {
        dbCheckedSuccessfully = true;
        if (rpcRes.ok) {
          matched = true;
          storedMetadata = (rpcRes.metadata as Record<string, any>) || {};
          memoryOtpStore.delete(email);
        } else if (rpcRes.reason === 'too_many_attempts') {
          return {
            success: false,
            code: 'LOCKED',
            error: 'Too many incorrect attempts. Please request a new verification code.',
          };
        } else if (rpcRes.reason === 'invalid_code') {
          return {
            success: false,
            code: 'INVALID_CODE',
            error: `Incorrect verification code. ${Math.max(0, Number(rpcRes.attemptsRemaining ?? 0))} attempt(s) remaining.`,
          };
        }
      } else {
        const rpcMissing = rpcErr?.code === '42883' || rpcErr?.code === 'PGRST202';
        if (!rpcMissing && rpcErr) {
          console.warn('[StarX OTP] Atomic verify RPC error:', rpcErr.code || rpcErr.message);
          if (process.env.NODE_ENV === 'production') {
            return {
              success: false,
              code: 'SERVICE_UNAVAILABLE',
              error: 'Verification service temporarily unavailable. Please try again.',
            };
          }
        }
        // Fallback only when RPC is not deployed yet (excludes Class C step-up OTPs!)
        const { data: records, error: fetchErr } = await supabaseAdmin
          .from('auth_otps')
          .select('*')
          .eq('email', email)
          .is('consumed_at', null)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false })
          .limit(5);

        if (!fetchErr) {
          dbCheckedSuccessfully = true;
        }

        const loginCandidates = (records || []).filter((r: any) => r?.metadata?.scope !== 'class_c_step_up');
        if (!fetchErr && loginCandidates.length > 0) {
          const record = loginCandidates[0];

          if (record.attempts >= record.max_attempts) {
            return {
              success: false,
              error: 'Too many incorrect attempts. Please request a new verification code.',
            };
          }

          if (timingSafeHexEqual(record.otp_hash, codeHash)) {
            const { data: consumedRow } = await supabaseAdmin
              .from('auth_otps')
              .update({ consumed_at: new Date().toISOString() })
              .eq('id', record.id)
              .is('consumed_at', null)
              .select('id')
              .maybeSingle();

            if (!consumedRow) {
              return {
                success: false,
                error: 'This verification code has already been used. Please request a new code.',
              };
            }

            matched = true;
            storedMetadata = record.metadata || {};
            memoryOtpStore.delete(email);
          } else {
            const nextAttempts = record.attempts + 1;
            await supabaseAdmin
              .from('auth_otps')
              .update({ attempts: nextAttempts })
              .eq('id', record.id);

            return {
              success: false,
              error: `Incorrect verification code. ${Math.max(0, record.max_attempts - nextAttempts)} attempt(s) remaining.`,
            };
          }
        }
      }
    } catch (dbErr: any) {
      console.warn('[StarX OTP] DB verify error:', dbErr?.message);
      if (process.env.NODE_ENV === 'production') {
        return {
          success: false,
          code: 'SERVICE_UNAVAILABLE',
          error: 'Verification service temporarily unavailable. Please try again shortly.',
        };
      }
    }
  }

  // Check memory store strictly outside production (or when Supabase Admin is unconfigured in local dev)
  if (!matched && process.env.NODE_ENV !== 'production' && (!dbCheckedSuccessfully || isDevTestValid)) {
    if (!matched) {
      const memoryRecord = memoryOtpStore.get(email);
      if (!memoryRecord || memoryRecord.consumed || memoryRecord.metadata?.scope === 'class_c_step_up') {
        return {
          success: false,
          error: 'No active verification code found for this email. Please request a new code.',
        };
      }

      if (memoryRecord.expiresAt < now) {
        memoryOtpStore.delete(email);
        return {
          success: false,
          code: 'EXPIRED',
          error: 'This verification code has expired. Please request a new code.',
        };
      }

      if (memoryRecord.attempts >= MAX_ATTEMPTS) {
        memoryOtpStore.delete(email);
        return {
          success: false,
          code: 'LOCKED',
          error: 'Too many incorrect attempts. Please request a new verification code.',
        };
      }

      if (!timingSafeHexEqual(memoryRecord.hash, codeHash)) {
        memoryRecord.attempts += 1;
        return {
          success: false,
          code: 'INVALID_CODE',
          error: `Incorrect verification code. ${MAX_ATTEMPTS - memoryRecord.attempts} attempt(s) remaining.`,
        };
      }

      matched = true;
      memoryRecord.consumed = true;
      storedMetadata = memoryRecord.metadata || {};
      memoryOtpStore.delete(email);
    }
  }

  if (!matched) {
    return {
      success: false,
      error: 'Invalid verification code. Please check your email and try again.',
    };
  }

  // User Verified Successfully!
  // Resolve or create user in Supabase Auth & Profiles
  let userId = `user_${Date.now()}`;
  let tokenHash: string | undefined;
  let emailOtp: string | undefined;
  let isNewUser = false;
  let profileData: any = null;

  if (isSupabaseAdminConfigured) {
    try {
      // 1. Generate an official Supabase magic link / OTP token hash so the client Supabase SDK can authenticate
      const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
        type: 'magiclink',
        email,
        options: {
          data: storedMetadata,
        },
      });

      if (linkErr || !linkData?.user || !linkData.properties?.hashed_token) {
        console.warn('[StarX OTP] generateLink failed:', linkErr?.message || 'missing hashed_token');
        return {
          success: false,
          code: 'SERVICE_UNAVAILABLE',
          error: 'Could not finalize account sign-in. Please request a fresh verification code.',
        };
      }
      tokenHash = linkData.properties.hashed_token;
      emailOtp = linkData.properties.email_otp;
      userId = linkData.user.id;

      // 2. Fetch or initialize profile
      const { data: existingProfile } = await supabaseAdmin
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (existingProfile) {
        profileData = existingProfile;
      } else {
        isNewUser = true;
        const newProfile = {
          id: userId,
          email,
          owner_name: storedMetadata.owner_name || email.split('@')[0],
          business_name: storedMetadata.business_name || 'My Business',
          business_type: storedMetadata.business_type || 'General',
          role: 'owner',
          onboarding_complete: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        const { data: createdProfile } = await supabaseAdmin
          .from('profiles')
          .insert(newProfile)
          .select('*')
          .single();

        profileData = createdProfile || newProfile;
      }
    } catch (authErr: any) {
      console.warn('[StarX OTP] Supabase user provisioning error:', authErr?.message);
      return {
        success: false,
        error: 'Could not finalize account sign-in. Please try again shortly.',
      };
    }
  }

  const user = {
    id: userId,
    email,
    name: profileData?.owner_name || storedMetadata.owner_name || email.split('@')[0],
    businessName: profileData?.business_name || storedMetadata.business_name || 'My Business',
    businessType: profileData?.business_type || storedMetadata.business_type || 'General',
    role: profileData?.role || 'owner',
    onboardingComplete: Boolean(profileData?.onboarding_complete),
  };

  return {
    success: true,
    user,
    tokenHash,
    emailOtp,
    isNewUser,
  };
}

import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { resolveTrustedClientIp } from '@/lib/security/trustedClientIp';
import { verifyPlatformAwareAppCheck } from '@/lib/security/mobileRouteSecurity';

const USER_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const PAIRING_TTL_MS = 5 * 60 * 1000;

// Pre-migration / local-dev fallback only; durable Postgres RPC is authoritative once deployed
const pairingBuckets = new Map<string, { count: number; resetAt: number }>();

function checkMemoryPairingFallback(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (pairingBuckets.size > 1000) {
    for (const [k, entry] of pairingBuckets) {
      if (entry.resetAt <= now) pairingBuckets.delete(k);
    }
  }
  const existing = pairingBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    pairingBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) return false;
  existing.count += 1;
  return true;
}

async function checkPairingThrottle(
  bucket: string,
  rawKey: string,
  maxRequests: number,
  windowSeconds: number
): Promise<{ allowed: boolean; retryAfterSeconds: number; unavailable?: boolean }> {
  const keyHash = sha256Hex(`${bucket}:${rawKey}`);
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
  const ok = checkMemoryPairingFallback(`${bucket}:${keyHash}`, maxRequests, windowSeconds * 1000);
  return { allowed: ok, retryAfterSeconds: ok ? 0 : 60 };
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function generateUserCode(): string {
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += USER_CODE_ALPHABET[crypto.randomInt(0, USER_CODE_ALPHABET.length)];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

const PairingActionSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('init'),
      deviceId: z.string().trim().min(8).max(128),
      deviceLabel: z.string().trim().max(120).optional(),
      platform: z.enum(['android_tv', 'tvos', 'wear_os', 'watchos']),
      pairingScope: z.enum(['tv_display_readonly', 'watch_companion']),
    })
    .strict(),
  z
    .object({
      action: z.literal('preview'),
      userCode: z.string().trim().min(8).max(12),
    })
    .strict(),
  z
    .object({
      action: z.literal('approve'),
      userCode: z.string().trim().min(8).max(12),
    })
    .strict(),
  z
    .object({
      action: z.literal('exchange'),
      deviceCode: z.string().trim().min(32).max(128),
    })
    .strict(),
  z
    .object({
      action: z.literal('revoke'),
      pairingId: z.string().uuid(),
    })
    .strict(),
]);

export async function POST(req: NextRequest) {
  try {
    if (!isSupabaseAdminConfigured) {
      return NextResponse.json({ error: 'Pairing service unavailable.' }, { status: 503 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = PairingActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid pairing payload.' },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const ip = resolveTrustedClientIp(req);

    if (input.action === 'init') {
      const expectedScope =
        input.platform === 'android_tv' || input.platform === 'tvos'
          ? 'tv_display_readonly'
          : 'watch_companion';
      if (input.pairingScope !== expectedScope) {
        return NextResponse.json(
          { error: 'Pairing scope does not match device platform.' },
          { status: 400 }
        );
      }

      const rl = await checkPairingThrottle('pairing_init', ip, 10, 300);
      if (rl.unavailable) {
        return NextResponse.json({ error: 'Pairing service temporarily unavailable.' }, { status: 503 });
      }
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Too many pairing requests from this network.' },
          { status: 429, headers: { 'Retry-After': String(Math.max(rl.retryAfterSeconds, 60)) } }
        );
      }

      const deviceCode = crypto.randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + PAIRING_TTL_MS).toISOString();
      const safeLabel = input.deviceLabel?.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120) || null;

      for (let attempt = 0; attempt < 3; attempt++) {
        const userCode = generateUserCode();
        const normalizedUserCode = userCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
        const { data, error } = await supabaseAdmin
          .from('native_pairing_codes')
          .insert({
            code_hash: sha256Hex(deviceCode),
            user_code_hash: sha256Hex(normalizedUserCode),
            pairing_scope: input.pairingScope,
            device_id: input.deviceId,
            device_label: safeLabel,
            platform: input.platform,
            expires_at: expiresAt,
          })
          .select('id, pairing_scope, expires_at')
          .single();

        if (!error && data) {
          return NextResponse.json({
            success: true,
            pairingId: data.id,
            deviceCode,
            userCode,
            pairingScope: data.pairing_scope,
            expiresAt: data.expires_at,
            intervalSeconds: 5,
          });
        }
        if (error?.code !== '23505') break;
      }

      return NextResponse.json({ error: 'Could not start device pairing.' }, { status: 503 });
    }

    if (input.action === 'exchange') {
      const rl = await checkPairingThrottle('pairing_exchange', ip, 40, 300);
      if (rl.unavailable) {
        return NextResponse.json({ error: 'Pairing service temporarily unavailable.' }, { status: 503 });
      }
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Pairing poll rate exceeded.' },
          { status: 429, headers: { 'Retry-After': String(Math.max(rl.retryAfterSeconds, 15)) } }
        );
      }

      const pairingToken = `stx_pair_${crypto.randomBytes(32).toString('base64url')}`;
      const { data, error } = await supabaseAdmin.rpc('exchange_native_pairing_code', {
        p_code_hash: sha256Hex(input.deviceCode),
        p_exchange_token_hash: sha256Hex(pairingToken),
      });

      if (error || !data || typeof data !== 'object') {
        return NextResponse.json({ error: 'Pairing exchange failed.' }, { status: 503 });
      }

      if (!data.ok) {
        const status =
          data.reason === 'authorization_pending'
            ? 202
            : data.reason === 'expired' || data.reason === 'already_exchanged' || data.reason === 'revoked'
              ? 409
              : 404;
        return NextResponse.json({ success: false, reason: data.reason }, { status });
      }

      return NextResponse.json({
        success: true,
        pairingId: data.id,
        pairingScope: data.pairingScope,
        organizationId: data.organizationId,
        deviceId: data.deviceId,
        platform: data.platform,
        pairingToken,
      });
    }

    // preview, approve & revoke require authenticated staff session + active workspace membership + admin/owner RBAC (H2)
    const appCheck = await verifyPlatformAwareAppCheck(req, '/api/mobile/v1/pairing:consent');
    if (!appCheck.allowed) {
      return NextResponse.json({ error: 'App integrity check failed.', code: 'APP_CHECK_FAILED' }, { status: 403 });
    }
    const auth = await authenticateStaffRequest(req, {
      requiredRole: input.action === 'preview' ? 'agent' : 'admin',
    });
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const { user, organizationId, memberships } = auth.session;
    if (!isValidUuid(organizationId) || !memberships?.some((m) => m.organization_id === organizationId)) {
      return NextResponse.json({ error: 'Active workspace membership required.' }, { status: 403 });
    }

    if (input.action === 'preview' || input.action === 'approve') {
      const rl = await checkPairingThrottle('pairing_consent', user.id, 10, 300);
      if (rl.unavailable) {
        return NextResponse.json({ error: 'Pairing service temporarily unavailable.' }, { status: 503 });
      }
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Too many pairing code attempts. Please wait before trying again.' },
          { status: 429, headers: { 'Retry-After': String(Math.max(rl.retryAfterSeconds, 60)) } }
        );
      }
      const normalized = input.userCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      if (normalized.length !== 8) {
        return NextResponse.json({ error: 'Pairing code must be 8 characters.' }, { status: 400 });
      }

      if (input.action === 'preview') {
        const { data: pending, error: prevErr } = await supabaseAdmin
          .from('native_pairing_codes')
          .select('device_label, platform, pairing_scope, status, expires_at')
          .eq('user_code_hash', sha256Hex(normalized))
          .eq('status', 'pending')
          .gt('expires_at', new Date().toISOString())
          .maybeSingle();

        if (prevErr) {
          return NextResponse.json({ error: 'Could not look up pairing code.' }, { status: 503 });
        }
        if (!pending) {
          return NextResponse.json({ error: 'Pairing code not found or expired.' }, { status: 404 });
        }
        return NextResponse.json({
          success: true,
          deviceLabel: pending.device_label,
          platform: pending.platform,
          pairingScope: pending.pairing_scope,
          expiresAt: pending.expires_at,
        });
      }

      const { data, error } = await supabaseAdmin.rpc('approve_native_pairing_code', {
        p_user_code_hash: sha256Hex(normalized),
        p_organization_id: organizationId,
        p_approved_by: user.id,
      });

      if (error || !data || typeof data !== 'object') {
        return NextResponse.json({ error: 'Could not approve pairing code.' }, { status: 503 });
      }

      if (!data.ok) {
        const status = data.reason === 'not_found' ? 404 : 409;
        return NextResponse.json({ success: false, reason: data.reason }, { status });
      }

      return NextResponse.json({
        success: true,
        pairingId: data.id,
        pairingScope: data.pairingScope,
        organizationId: data.organizationId,
        deviceId: data.deviceId,
        deviceLabel: data.deviceLabel,
        platform: data.platform,
      });
    }

    // action === 'revoke' (admin/owner already enforced above; org-scoped strictly)
    const nowIso = new Date().toISOString();
    const { data, error } = await supabaseAdmin
      .from('native_pairing_codes')
      .update({ status: 'revoked', revoked_at: nowIso })
      .eq('id', input.pairingId)
      .eq('organization_id', organizationId)
      .is('revoked_at', null)
      .select('id');

    if (error) {
      return NextResponse.json({ error: 'Could not revoke pairing.' }, { status: 503 });
    }
    if (!data || data.length === 0) {
      return NextResponse.json({ error: 'Pairing not found or already revoked.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, revokedPairingId: data[0].id });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Device pairing request failed.') },
      { status: 500 }
    );
  }
}

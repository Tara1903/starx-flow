import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { PushNotificationService } from '@/lib/mobile/pushNotificationService';
import { checkNativeRateLimit, sha256Hex } from '@/lib/auth/nativeAuth';
import { resolveTrustedClientIp } from '@/lib/security/trustedClientIp';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
};

const RegisterWebPushSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(16)
      .max(2048)
      .refine((v) => !/\s/.test(v) && !v.startsWith('device_token_'), {
        message: 'A valid FCM web push token is required.',
      }),
    deviceLabel: z.string().trim().max(120).optional(),
  })
  .strict();

const RevokeWebPushSchema = z
  .object({
    token: z.string().trim().min(16).max(2048),
  })
  .strict();

function resolvePublicFirebaseWebConfig() {
  const apiKey = (process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '').trim();
  const projectId = (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '').trim();
  const messagingSenderId = (
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ||
    process.env.FIREBASE_PROJECT_NUMBER ||
    ''
  ).trim();
  const appId = (process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '').trim();
  const vapidKey = (process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY || '').trim();

  if (!apiKey || !projectId || !messagingSenderId || !appId || !vapidKey) {
    return null;
  }

  return {
    apiKey,
    authDomain: `${projectId}.firebaseapp.com`,
    projectId,
    messagingSenderId,
    appId,
    vapidKey,
  };
}

/**
 * Returns safe public Firebase Web Push client configuration (zero secrets).
 * Returns `enabled: false` until the Web App & VAPID key env vars are provisioned in Vercel.
 */
export async function GET() {
  const config = resolvePublicFirebaseWebConfig();
  return NextResponse.json(
    {
      enabled: Boolean(config),
      config,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

function isSameOriginIfCookieAuth(req: NextRequest, authSource?: string): boolean {
  if (authSource !== 'cookie' || req.headers.get('authorization')) return true;
  const secFetchSite = (req.headers.get('sec-fetch-site') || '').trim().toLowerCase();
  if (secFetchSite === 'same-origin') return true;
  const origin = req.headers.get('origin')?.trim();
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').trim();
  if (origin && host) {
    try {
      return new URL(origin).host.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  }
  return false;
}

/** Registers an authenticated browser's FCM Web Push token (`platform = 'web'`). */
export async function POST(req: NextRequest) {
  try {
    const ipHash = sha256Hex(`web-push-reg:${resolveTrustedClientIp(req)}`);
    const rl = await checkNativeRateLimit('web_push_reg', ipHash, 30, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many browser notification requests. Please wait briefly.' },
        { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE_HEADERS });
    }
    if (!isSameOriginIfCookieAuth(req, auth.session.authSource)) {
      return NextResponse.json(
        { error: 'Cross-origin browser notification requests are not allowed.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const userRl = await checkNativeRateLimit(
      'web_push_reg_user',
      sha256Hex(`web-push-reg-user:${auth.session.user.id}`),
      20,
      300
    );
    if (!userRl.allowed) {
      return NextResponse.json(
        { error: 'Too many browser notification requests. Please wait briefly.' },
        { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(userRl.retryAfterSeconds) } }
      );
    }

    if (!isSupabaseAdminConfigured) {
      return NextResponse.json(
        { error: 'Browser notification registration is unavailable.' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const raw = await req.json().catch(() => null);
    const parsed = RegisterWebPushSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid web push token payload.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const orgId =
      isValidUuid(auth.session.organizationId) && auth.session.organizationId !== auth.session.user.id
        ? auth.session.organizationId
        : null;

    const cleanLabel = parsed.data.deviceLabel
      ? parsed.data.deviceLabel.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120)
      : 'Web Browser';

    const { data: existing, error: lookupError } = await supabaseAdmin
      .from('mobile_push_devices')
      .select('user_id,organization_id,enabled,revoked_at')
      .eq('platform', 'web')
      .eq('token', parsed.data.token)
      .maybeSingle();

    if (lookupError) {
      return NextResponse.json(
        { error: 'Could not verify browser push registration.' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const existingScope = existing?.user_id === auth.session.user.id && existing.organization_id === orgId;
    if (existing && !existing.revoked_at && !existingScope) {
      return NextResponse.json(
        { error: 'This browser push subscription is active under another account. Reset browser notifications and retry.' },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    const nowIso = new Date().toISOString();

    const { error } = await supabaseAdmin.from('mobile_push_devices').upsert(
      {
        platform: 'web',
        token: parsed.data.token,
        user_id: auth.session.user.id,
        organization_id: orgId,
        enabled: existingScope && !existing?.revoked_at ? existing?.enabled !== false : true,
        ...(!existingScope
          ? {
              preview_mode: 'privacy_safe',
              notify_inbox: true,
              notify_handoffs: true,
              notify_bookings: true,
              notify_leads: true,
              notify_tasks: true,
              notify_orders: true,
              notify_workflows: true,
              notify_agents: true,
              notify_security: true,
            }
          : {}),
        device_label: cleanLabel,
        last_seen_at: nowIso,
        revoked_at: null,
        updated_at: nowIso,
      },
      { onConflict: 'platform,token' }
    );

    if (error) {
      return NextResponse.json(
        { error: 'Could not save browser push registration.' },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, message: 'Browser notifications enabled for this workspace.' },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to register browser notifications.') },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/** Revokes the caller's browser FCM Web Push token (`platform = 'web'`). */
export async function DELETE(req: NextRequest) {
  try {
    const ipHash = sha256Hex(`web-push-del:${resolveTrustedClientIp(req)}`);
    const rl = await checkNativeRateLimit('web_push_del', ipHash, 30, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait briefly.' },
        { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }

    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE_HEADERS });
    }
    if (!isSameOriginIfCookieAuth(req, auth.session.authSource)) {
      return NextResponse.json(
        { error: 'Cross-origin browser notification requests are not allowed.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const userRl = await checkNativeRateLimit(
      'web_push_del_user',
      sha256Hex(`web-push-del-user:${auth.session.user.id}`),
      20,
      300
    );
    if (!userRl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait briefly.' },
        { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(userRl.retryAfterSeconds) } }
      );
    }

    const raw = await req.json().catch(() => null);
    const parsed = RevokeWebPushSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid revocation payload.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const revokedCount = await PushNotificationService.revokeDevices({
      userId: auth.session.user.id,
      platform: 'web',
      token: parsed.data.token,
    });

    return NextResponse.json(
      { success: true, revokedCount },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to disable browser notifications.') },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

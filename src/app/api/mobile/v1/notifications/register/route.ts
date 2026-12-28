import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { verifyPlatformAwareAppCheck, assertSuppliedDeviceNotRevoked } from '@/lib/security/mobileRouteSecurity';
import { PushNotificationService } from '@/lib/mobile/pushNotificationService';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';

const RevokePushSchema = z.object({
  platform: z.enum(['android', 'ios']).optional(),
  token: z.string().trim().min(1).max(2048).optional(),
  allForUser: z.boolean().optional().default(false),
});

export async function POST(req: NextRequest) {
  try {
    const appCheck = await verifyPlatformAwareAppCheck(req, '/api/mobile/v1/notifications/register');
    if (!appCheck.allowed) {
      return NextResponse.json({ error: 'App attestation required' }, { status: 403 });
    }

    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const devCheck = await assertSuppliedDeviceNotRevoked({ req, userId: auth.session.user.id, organizationId: auth.session.organizationId });
    if (!devCheck.ok) return NextResponse.json({ error: devCheck.error, code: devCheck.code }, { status: devCheck.status });

    const body = await req.json().catch(() => ({}));
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    const platform = typeof body?.platform === 'string' ? body.platform.toLowerCase() : '';
    const deviceLabel =
      typeof body?.deviceLabel === 'string'
        ? body.deviceLabel.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120)
        : null;

    if (!token || /\s/.test(token) || token.startsWith('device_token_') || Buffer.byteLength(token) > 2048) {
      return NextResponse.json(
        { error: 'A valid device push token is required' },
        { status: 400 }
      );
    }

    if (!platform || !['android', 'ios'].includes(platform)) {
      return NextResponse.json(
        { error: 'Invalid platform parameter (expected "android" or "ios")' },
        { status: 400 }
      );
    }

    if (!isSupabaseAdminConfigured) {
      return NextResponse.json({ error: 'Device registration is unavailable.' }, { status: 503 });
    }

    const orgId =
      isValidUuid(auth.session.organizationId) && auth.session.organizationId !== auth.session.user.id
        ? auth.session.organizationId
        : null;

    const { data: existing, error: lookupError } = await supabaseAdmin
      .from('mobile_push_devices')
      .select('user_id,organization_id,enabled,revoked_at')
      .eq('platform', platform)
      .eq('token', token)
      .maybeSingle();
    if (lookupError) return NextResponse.json({ error: 'Could not verify this device.' }, { status: 503 });
    const existingScope = existing?.user_id === auth.session.user.id && existing.organization_id === orgId;
    const nowIso = new Date().toISOString();

    const { error } = await supabaseAdmin.from('mobile_push_devices').upsert(
      {
        platform,
        token,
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
        ...(deviceLabel ? { device_label: deviceLabel } : {}),
        last_seen_at: nowIso,
        revoked_at: null,
        updated_at: nowIso,
      },
      { onConflict: 'platform,token' }
    );
    if (error) {
      return NextResponse.json({ error: 'Could not save this device. Please try again.' }, { status: 503 });
    }

    const preferences = await PushNotificationService.getPreferences({
      userId: auth.session.user.id,
      organizationId: orgId,
    });

    return NextResponse.json({
      success: true,
      message: 'Device push notification token registered successfully',
      preferences,
    });
  } catch (err: unknown) {
    console.error('[API /api/mobile/v1/notifications/register error]:', err);
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to register notification token') },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const appCheck = await verifyPlatformAwareAppCheck(req, '/api/mobile/v1/notifications/register');
    if (!appCheck.allowed) {
      return NextResponse.json({ error: 'App attestation required' }, { status: 403 });
    }

    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const devCheck = await assertSuppliedDeviceNotRevoked({ req, userId: auth.session.user.id, organizationId: auth.session.organizationId });
    if (!devCheck.ok) return NextResponse.json({ error: devCheck.error, code: devCheck.code }, { status: devCheck.status });

    const rawBody = await req.json().catch(() => ({}));
    const parsed = RevokePushSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid revocation payload' },
        { status: 400 }
      );
    }

    const { token, platform, allForUser } = parsed.data;
    if (!allForUser && (!token || !platform)) {
      return NextResponse.json(
        { error: 'Either allForUser: true or both platform and token are required' },
        { status: 400 }
      );
    }

    const revokedCount = await PushNotificationService.revokeDevices({
      userId: auth.session.user.id,
      token,
      platform,
      allForUser,
    });

    return NextResponse.json({
      success: true,
      revokedCount,
      message: 'Push notification device registration revoked',
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to revoke push notification device') },
      { status: 500 }
    );
  }
}

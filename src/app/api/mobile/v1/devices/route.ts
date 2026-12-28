import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { deriveSessionKeyHash } from '@/lib/security/trustedClientIp';
import { assertSuppliedDeviceNotRevoked, verifyPlatformAwareAppCheck } from '@/lib/security/mobileRouteSecurity';

const PlatformEnum = z.enum([
  'android_phone',
  'android_tablet',
  'android_foldable',
  'chromeos',
  'windows',
  'linux',
  'macos',
  'ios_phone',
  'ios_tablet',
  'wear_os',
  'watchos',
  'android_tv',
  'tvos',
]);

const RegisterDeviceSchema = z
  .object({
    deviceId: z.string().trim().min(8).max(128),
    platform: PlatformEnum,
    deviceLabel: z.string().trim().max(120).optional(),
    appVersion: z.string().trim().max(40).optional(),
    scope: z.enum(['full_os', 'watch_companion', 'tv_display_readonly']).optional().default('full_os'),
  })
  .strict();

const RevokeDeviceSchema = z
  .object({
    deviceId: z.string().trim().min(8).max(128).optional(),
    allExceptDeviceId: z.string().trim().min(8).max(128).optional(),
    revokeAuthSession: z.boolean().optional().default(false),
  })
  .strict()
  .refine((v) => Boolean(v.deviceId || v.allExceptDeviceId), {
    message: 'deviceId or allExceptDeviceId is required.',
  });

export async function GET(req: NextRequest) {
  try {
    const appCheck = await verifyPlatformAwareAppCheck(req, '/api/mobile/v1/devices');
    if (!appCheck.allowed) {
      return NextResponse.json({ error: 'App integrity check failed.', code: 'APP_CHECK_FAILED' }, { status: 403 });
    }
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!isSupabaseAdminConfigured) {
      return NextResponse.json({ error: 'Device registry unavailable.' }, { status: 503 });
    }

    const orgId =
      isValidUuid(auth.session.organizationId) && auth.session.organizationId !== auth.session.user.id
        ? auth.session.organizationId
        : null;

    let query = supabaseAdmin
      .from('native_device_sessions')
      .select('id, device_id, platform, device_label, app_version, scope, organization_id, last_seen_at, revoked_at, created_at')
      .eq('user_id', auth.session.user.id)
      .order('last_seen_at', { ascending: false })
      .limit(50);

    query = orgId ? query.eq('organization_id', orgId) : query.is('organization_id', null);

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: 'Could not load device sessions.' }, { status: 503 });
    }

    return NextResponse.json({
      success: true,
      devices: (data || []).map((row) => ({
        id: row.id,
        deviceId: row.device_id,
        platform: row.platform,
        deviceLabel: row.device_label,
        appVersion: row.app_version,
        scope: row.scope,
        organizationId: row.organization_id,
        lastSeenAt: row.last_seen_at,
        revokedAt: row.revoked_at,
        createdAt: row.created_at,
      })),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to list device sessions.') },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const appCheck = await verifyPlatformAwareAppCheck(req, '/api/mobile/v1/devices');
    if (!appCheck.allowed) {
      return NextResponse.json({ error: 'App integrity check failed.', code: 'APP_CHECK_FAILED' }, { status: 403 });
    }
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!isSupabaseAdminConfigured) {
      return NextResponse.json({ error: 'Device registry unavailable.' }, { status: 503 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = RegisterDeviceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid device registration payload.' },
        { status: 400 }
      );
    }

    const orgId =
      isValidUuid(auth.session.organizationId) && auth.session.organizationId !== auth.session.user.id
        ? auth.session.organizationId
        : null;
    const nowIso = new Date().toISOString();
    const label = parsed.data.deviceLabel
      ? parsed.data.deviceLabel.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120)
      : null;

    const expectedScope =
      parsed.data.platform === 'android_tv' || parsed.data.platform === 'tvos'
        ? 'tv_display_readonly'
        : parsed.data.platform === 'wear_os' || parsed.data.platform === 'watchos'
          ? 'watch_companion'
          : 'full_os';
    if (parsed.data.scope !== expectedScope) {
      return NextResponse.json(
        { error: 'Device scope does not match platform class.' },
        { status: 400 }
      );
    }

    // Scope update strictly to (user_id, organization_id, device_id) handling personal workspace NULL safely
    let updateQuery = supabaseAdmin
      .from('native_device_sessions')
      .update({
        platform: parsed.data.platform,
        device_label: label,
        app_version: parsed.data.appVersion || null,
        scope: parsed.data.scope,
        last_seen_at: nowIso,
        updated_at: nowIso,
      })
      .eq('user_id', auth.session.user.id)
      .eq('device_id', parsed.data.deviceId)
      .is('revoked_at', null);
    updateQuery = orgId ? updateQuery.eq('organization_id', orgId) : updateQuery.is('organization_id', null);
    const { data: updated, error: updateErr } = await updateQuery
      .select('id, device_id, platform, scope, organization_id, last_seen_at')
      .maybeSingle();

    if (updateErr) {
      return NextResponse.json({ error: 'Could not update device session.' }, { status: 503 });
    }

    let data = updated;
    if (!data) {
      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from('native_device_sessions')
        .insert({
          user_id: auth.session.user.id,
          organization_id: orgId,
          device_id: parsed.data.deviceId,
          platform: parsed.data.platform,
          device_label: label,
          app_version: parsed.data.appVersion || null,
          scope: parsed.data.scope,
          last_seen_at: nowIso,
          updated_at: nowIso,
        })
        .select('id, device_id, platform, scope, organization_id, last_seen_at')
        .single();

      if (insertErr?.code === '23505') {
        const { data: existingRow } = await supabaseAdmin
          .from('native_device_sessions')
          .select('organization_id, revoked_at')
          .eq('user_id', auth.session.user.id)
          .eq('device_id', parsed.data.deviceId)
          .maybeSingle();
        if (existingRow && existingRow.organization_id !== orgId && !existingRow.revoked_at) {
          return NextResponse.json(
            { error: 'This device ID is already registered to another workspace.', code: 'DEVICE_ORG_CONFLICT' },
            { status: 409 }
          );
        }
        return NextResponse.json(
          { error: 'This device session has been remotely revoked.', code: 'DEVICE_REVOKED' },
          { status: 403 }
        );
      }
      if (insertErr || !inserted) {
        return NextResponse.json({ error: 'Could not register device session.' }, { status: 503 });
      }
      data = inserted;
    }

    // Bind authenticated server session to this device_id so stripping/spoofing x-device-id cannot bypass revocation
    const bearer = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    const sessionKeyHash = deriveSessionKeyHash(bearer);
    let sessionBound = false;
    if (sessionKeyHash) {
      const { data: bindRes, error: bindErr } = await supabaseAdmin.rpc('bind_native_session_device', {
        p_session_key_hash: sessionKeyHash,
        p_user_id: auth.session.user.id,
        p_organization_id: orgId,
        p_device_id: data.device_id,
      });
      const rpcMissing = bindErr?.code === '42883' || bindErr?.code === 'PGRST202';
      if (bindErr && !rpcMissing && process.env.NODE_ENV === 'production') {
        return NextResponse.json(
          { error: 'Could not bind device session securely.' },
          { status: 503 }
        );
      }
      if (!bindErr && bindRes && typeof bindRes === 'object') {
        if (!(bindRes as { ok?: boolean }).ok) {
          return NextResponse.json(
            { error: 'Session is bound to a different or revoked device.', code: 'SESSION_DEVICE_BINDING_ERROR' },
            { status: 403 }
          );
        }
        sessionBound = true;
      }
    }

    return NextResponse.json({
      success: true,
      sessionBound,
      device: {
        id: data.id,
        deviceId: data.device_id,
        platform: data.platform,
        scope: data.scope,
        organizationId: data.organization_id,
        lastSeenAt: data.last_seen_at,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to register device session.') },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const appCheck = await verifyPlatformAwareAppCheck(req, '/api/mobile/v1/devices');
    if (!appCheck.allowed) {
      return NextResponse.json({ error: 'App integrity check failed.', code: 'APP_CHECK_FAILED' }, { status: 403 });
    }
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const devCheck = await assertSuppliedDeviceNotRevoked({
      req,
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
    });
    if (!devCheck.ok) {
      return NextResponse.json({ error: devCheck.error, code: devCheck.code }, { status: devCheck.status });
    }
    if (!isSupabaseAdminConfigured) {
      return NextResponse.json({ error: 'Device registry unavailable.' }, { status: 503 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = RevokeDeviceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid revocation payload.' },
        { status: 400 }
      );
    }

    const orgId =
      isValidUuid(auth.session.organizationId) && auth.session.organizationId !== auth.session.user.id
        ? auth.session.organizationId
        : null;
    const nowIso = new Date().toISOString();
    let query = supabaseAdmin
      .from('native_device_sessions')
      .update({
        revoked_at: nowIso,
        revoked_by: auth.session.user.id,
        updated_at: nowIso,
      })
      .eq('user_id', auth.session.user.id)
      .is('revoked_at', null);

    // Scope DELETE strictly to active workspace matching GET (M5)
    query = orgId ? query.eq('organization_id', orgId) : query.is('organization_id', null);

    if (parsed.data.deviceId) {
      query = query.eq('device_id', parsed.data.deviceId);
    } else if (parsed.data.allExceptDeviceId) {
      query = query.neq('device_id', parsed.data.allExceptDeviceId);
    }

    const { data, error } = await query.select('device_id');
    if (error) {
      return NextResponse.json({ error: 'Could not revoke device session.' }, { status: 503 });
    }

    const revokedIds = (data || []).map((row) => row.device_id);
    if (revokedIds.length > 0) {
      const { error: bindRevokeErr } = await supabaseAdmin
        .from('native_session_device_bindings')
        .update({ revoked_at: nowIso })
        .eq('user_id', auth.session.user.id)
        .in('device_id', revokedIds)
        .is('revoked_at', null);
      const tableMissing = bindRevokeErr?.code === '42P01' || bindRevokeErr?.code === 'PGRST205';
      if (bindRevokeErr && !tableMissing && process.env.NODE_ENV === 'production') {
        return NextResponse.json(
          { error: 'Device revoked, but session binding invalidation failed. Retry revocation.' },
          { status: 503 }
        );
      }
    }

    let authSessionRevoked = false;
    if (parsed.data.revokeAuthSession) {
      const bearer = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
      if (bearer && typeof supabaseAdmin.auth.admin.signOut === 'function') {
        const { error: signOutErr } = await supabaseAdmin.auth.admin.signOut(bearer, 'global');
        authSessionRevoked = !signOutErr;
      }
    }

    return NextResponse.json({
      success: true,
      revokedCount: (data || []).length,
      authSessionRevoked,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to revoke device session.') },
      { status: 500 }
    );
  }
}

import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';

const USER_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const PAIRING_TTL_MS = 5 * 60 * 1000;

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function generateUserCode(): string {
  const bytes = crypto.randomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += USER_CODE_ALPHABET[bytes[i] % USER_CODE_ALPHABET.length];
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

    if (input.action === 'init') {
      // Unauthenticated device-code initiation for TV/Watch — zero PII, read-only or companion scope only
      const deviceCode = crypto.randomBytes(32).toString('base64url');
      const userCode = generateUserCode();
      const normalizedUserCode = userCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      const expiresAt = new Date(Date.now() + PAIRING_TTL_MS).toISOString();

      const { data, error } = await supabaseAdmin
        .from('native_pairing_codes')
        .insert({
          code_hash: sha256Hex(deviceCode),
          user_code_hash: sha256Hex(normalizedUserCode),
          pairing_scope: input.pairingScope,
          device_id: input.deviceId,
          device_label: input.deviceLabel?.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120) || null,
          platform: input.platform,
          expires_at: expiresAt,
        })
        .select('id, pairing_scope, expires_at')
        .single();

      if (error) {
        return NextResponse.json({ error: 'Could not start device pairing.' }, { status: 503 });
      }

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

    if (input.action === 'exchange') {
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
        return NextResponse.json(
          { success: false, reason: data.reason },
          { status }
        );
      }

      return NextResponse.json({
        success: true,
        pairingId: data.id,
        pairingScope: data.pairingScope,
        organizationId: data.organizationId,
        deviceId: data.deviceId,
        platform: data.platform,
        // Single-use scoped token returned once (DB stores SHA-256 hash only)
        pairingToken,
      });
    }

    // Approve & Revoke strictly require authenticated staff session + active workspace membership
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const { user, organizationId, memberships } = auth.session;
    if (!isValidUuid(organizationId) || !memberships?.some((m) => m.organization_id === organizationId)) {
      return NextResponse.json({ error: 'Active workspace membership required.' }, { status: 403 });
    }

    if (input.action === 'approve') {
      const normalized = input.userCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
      if (normalized.length !== 8) {
        return NextResponse.json({ error: 'Pairing code must be 8 characters.' }, { status: 400 });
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

    // action === 'revoke'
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

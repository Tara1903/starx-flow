import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { enforceMobileRouteSecurity } from '@/lib/security/mobileRouteSecurity';

const NONCE_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_PER_SCOPE = 10;

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

/**
 * Authoritative server-side risk classification for watch approvals (H1).
 * NEVER trust a client-supplied riskClass! Unknown or sensitive action refs fail closed to 'high'
 * (forcing phone/desktop verification instead of watch approval).
 */
async function resolveAuthoritativeRiskClass(params: {
  organizationId: string;
  actionRef: string;
}): Promise<'low' | 'medium' | 'high' | 'critical'> {
  const ref = params.actionRef.trim();
  const lowAllowlist = /^(lead\.ack|task\.ack|notification\.ack):[A-Za-z0-9_-]{1,80}$/;
  const mediumAllowlist = /^(appointment\.confirm|inbox\.snooze):[A-Za-z0-9_-]{1,80}$/;

  if (lowAllowlist.test(ref)) return 'low';
  if (mediumAllowlist.test(ref)) return 'medium';

  if (isValidUuid(ref)) {
    const { data } = await supabaseAdmin
      .from('sxie_action_executions')
      .select('risk_class')
      .eq('id', ref)
      .eq('organization_id', params.organizationId)
      .maybeSingle();
    if (data?.risk_class === 'low' || data?.risk_class === 'medium' || data?.risk_class === 'high' || data?.risk_class === 'critical') {
      return data.risk_class;
    }
  }

  // Fail closed: any unrecognized action reference requires phone/desktop handoff for approval
  return 'high';
}

const WatchApprovalSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('issue'),
      deviceId: z.string().trim().min(8).max(128),
      actionRef: z.string().trim().min(1).max(160),
    })
    .strict(),
  z
    .object({
      action: z.literal('decide'),
      nonce: z.string().trim().min(32).max(128),
      deviceId: z.string().trim().min(8).max(128),
      decision: z.enum(['approved', 'rejected']),
      note: z.string().trim().max(280).optional(),
    })
    .strict(),
]);

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!isSupabaseAdminConfigured) {
      return NextResponse.json({ error: 'Watch approval service unavailable.' }, { status: 503 });
    }

    const { user, organizationId, memberships, role } = auth.session;
    if (!isValidUuid(organizationId) || !memberships?.some((m) => m.organization_id === organizationId)) {
      return NextResponse.json({ error: 'Active workspace membership required.' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = WatchApprovalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid watch approval payload.' },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const sec = await enforceMobileRouteSecurity(req, '/api/mobile/v1/watch/approvals', auth.session, {
      bodyDeviceId: input.deviceId,
    });
    if (!sec.allowed) {
      return NextResponse.json({ error: sec.error, code: sec.code }, { status: sec.status });
    }

    // Verify target device is registered, non-revoked, bound to this user+org, and scoped watch_companion (M5)
    const { data: device, error: devErr } = await supabaseAdmin
      .from('native_device_sessions')
      .select('id, scope, revoked_at')
      .eq('user_id', user.id)
      .eq('organization_id', organizationId)
      .eq('device_id', input.deviceId)
      .maybeSingle();

    if (devErr) {
      return NextResponse.json({ error: 'Could not verify watch device session.' }, { status: 503 });
    }
    if (!device || device.revoked_at || device.scope !== 'watch_companion') {
      return NextResponse.json(
        { error: 'An active registered watch companion device is required.', code: 'WATCH_DEVICE_REQUIRED' },
        { status: 403 }
      );
    }

    if (input.action === 'issue') {
      if (role !== 'owner' && role !== 'admin') {
        return NextResponse.json(
          { error: 'Admin or owner role required to issue watch approval challenges.' },
          { status: 403 }
        );
      }

      const { count: pendingCount } = await supabaseAdmin
        .from('watch_approval_nonces')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('organization_id', organizationId)
        .eq('status', 'pending')
        .gt('expires_at', new Date().toISOString());

      if ((pendingCount ?? 0) >= MAX_PENDING_PER_SCOPE) {
        return NextResponse.json(
          { error: 'Too many pending watch approvals. Resolve existing challenges first.' },
          { status: 429, headers: { 'Retry-After': '30' } }
        );
      }

      const riskClass = await resolveAuthoritativeRiskClass({
        organizationId,
        actionRef: input.actionRef,
      });

      const nonce = crypto.randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + NONCE_TTL_MS).toISOString();

      const { data, error } = await supabaseAdmin
        .from('watch_approval_nonces')
        .insert({
          nonce_hash: sha256Hex(nonce),
          user_id: user.id,
          organization_id: organizationId,
          device_id: input.deviceId,
          action_ref: input.actionRef,
          risk_class: riskClass,
          expires_at: expiresAt,
        })
        .select('id, risk_class, expires_at')
        .single();

      if (error) {
        return NextResponse.json({ error: 'Could not issue watch approval nonce.' }, { status: 503 });
      }

      return NextResponse.json({
        success: true,
        approvalId: data.id,
        nonce,
        riskClass: data.risk_class,
        requiresPhoneHandoff: data.risk_class === 'high' || data.risk_class === 'critical',
        expiresAt: data.expires_at,
      });
    }

    const { data, error } = await supabaseAdmin.rpc('decide_watch_approval_nonce', {
      p_nonce_hash: sha256Hex(input.nonce),
      p_user_id: user.id,
      p_organization_id: organizationId,
      p_device_id: input.deviceId,
      p_decision: input.decision,
      p_note: input.note || null,
    });

    if (error || !data || typeof data !== 'object') {
      return NextResponse.json({ error: 'Could not process watch approval.' }, { status: 503 });
    }

    if (!data.ok) {
      if (data.reason === 'phone_handoff_required') {
        return NextResponse.json(
          {
            success: false,
            code: 'PHONE_HANDOFF_REQUIRED',
            reason: data.reason,
            riskClass: data.riskClass,
            actionRef: data.actionRef,
          },
          { status: 403 }
        );
      }
      const status = data.reason === 'not_found' ? 404 : 409;
      return NextResponse.json({ success: false, reason: data.reason }, { status });
    }

    return NextResponse.json({
      success: true,
      approvalId: data.id,
      status: data.status,
      actionRef: data.actionRef,
      riskClass: data.riskClass,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Watch approval request failed.') },
      { status: 500 }
    );
  }
}

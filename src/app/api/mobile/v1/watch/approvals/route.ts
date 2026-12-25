import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';

const NONCE_TTL_MS = 2 * 60 * 1000;

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

const WatchApprovalSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('issue'),
      deviceId: z.string().trim().min(8).max(128),
      actionRef: z.string().trim().min(1).max(160),
      riskClass: z.enum(['low', 'medium', 'high', 'critical']),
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

    const { user, organizationId, memberships } = auth.session;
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
    if (input.action === 'issue') {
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
          risk_class: input.riskClass,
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

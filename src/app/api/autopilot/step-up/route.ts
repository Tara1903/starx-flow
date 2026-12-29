import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { sendEightCharOtp, verifyAndConsumeStepUpOtp } from '@/lib/auth/otpService';
import {
  isClassCStepUpRequiredForRisk,
  isProhibitedApprovalRisk,
  issueClassCStepUpReceipt,
  persistClassCStepUpGrant,
} from '@/lib/autopilot/approvalEngine';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

const StepUpBodySchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('send_challenge'),
    approvalId: z.string().uuid(),
  }),
  z.strictObject({
    action: z.literal('verify_and_issue'),
    approvalId: z.string().uuid(),
    code: z.string().trim().min(8, '8-character verification code is required.').max(16),
  }),
]);

function extractClientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return req.headers.get('x-real-ip')?.trim().slice(0, 64) || 'local';
}

/**
 * Customer Class C Step-Up Reauthentication Route (Stage 4 S4-06).
 * Reuses the established 8-character unambiguous alphanumeric OTP contract, strictly
 * bound to `metadata.scope = 'class_c_step_up'`, `approval_id`, and `organization_id`
 * with zero magic-link (`generateLink`) side effects.
 * Persists single-use `jti` into `public.autopilot_step_up_grants` BEFORE returning receipt.
 */
export async function POST(req: Request) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const email = auth.session.user.email?.trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ ok: false, code: 'EMAIL_REQUIRED', error: 'Account email is required for OTP step-up.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!auth.session.sessionKeyHash || auth.session.sessionKeyHash.length < 16) {
    return NextResponse.json({ ok: false, code: 'SESSION_BINDING_REQUIRED', error: 'Authenticated session binding is required for step-up.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }

  const parsed = StepUpBodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid step-up payload.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: false, code: 'STEP_UP_STORE_UNAVAILABLE', error: 'Database unavailable.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  const { data: row } = await supabaseAdmin
    .from('autopilot_approvals')
    .select('id, status, risk_class, input_digest, expires_at, organization_id, requires_independent_approver, requested_by_user_id')
    .eq('id', parsed.data.approvalId)
    .eq('domain_scope', 'workspace')
    .eq('organization_id', auth.session.organizationId)
    .maybeSingle();

  if (!row) {
    return NextResponse.json({ ok: false, error: 'Approval request not found in workspace.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  if (isProhibitedApprovalRisk(row.risk_class)) {
    return NextResponse.json({ ok: false, code: 'PROHIBITED_CLASS_D', error: 'Class D prohibited actions cannot receive step-up verification.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isClassCStepUpRequiredForRisk(row.risk_class)) {
    return NextResponse.json({ ok: false, code: 'STEP_UP_NOT_REQUIRED', error: 'This approval does not require Class C step-up.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  if (row.requires_independent_approver && row.requested_by_user_id === auth.session.user.id) {
    return NextResponse.json(
      { ok: false, code: 'INDEPENDENT_APPROVER_REQUIRED', error: 'An independent human approver is required for this request.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  const expMs = row.expires_at ? Date.parse(String(row.expires_at)) : Number.NaN;
  if (row.status !== 'pending' || (row.expires_at && (!Number.isFinite(expMs) || expMs <= Date.now()))) {
    return NextResponse.json({ ok: false, error: 'Approval is no longer pending or has expired.' }, { status: 409, headers: { 'Cache-Control': 'no-store' } });
  }

  if (parsed.data.action === 'send_challenge') {
    const sent = await sendEightCharOtp({
      email,
      purpose: 'verification',
      metadata: { approval_id: row.id, organization_id: auth.session.organizationId, scope: 'class_c_step_up' },
      ipAddress: extractClientIp(req),
    });
    if (!sent.success) {
      return NextResponse.json(
        { ok: false, code: sent.code, error: sent.error || 'Could not dispatch 8-character step-up code.', retryAfterSeconds: sent.retryAfterSeconds },
        { status: sent.code === 'RATE_LIMITED' ? 429 : 503, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    return NextResponse.json(
      { ok: true, challengeSent: true, otpLength: 8, approvalId: row.id },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // verify_and_issue: verify purpose/approval/org-bound 8-char OTP (zero magic-link side effect)
  const verified = await verifyAndConsumeStepUpOtp({
    email,
    code: parsed.data.code,
    approvalId: String(row.id),
    organizationId: auth.session.organizationId,
  });
  if (!verified.success) {
    const status = verified.code === 'LOCKED' ? 429 : verified.code === 'SERVICE_UNAVAILABLE' ? 503 : 400;
    return NextResponse.json({ ok: false, code: verified.code, error: verified.error || 'Invalid 8-character verification code.' }, { status, headers: { 'Cache-Control': 'no-store' } });
  }

  const proofId = `otp:${crypto.randomUUID()}`;
  const receipt = issueClassCStepUpReceipt({
    userId: auth.session.user.id,
    sessionHash: auth.session.sessionKeyHash,
    organizationId: auth.session.organizationId,
    approvalId: String(row.id),
    riskClass: String(row.risk_class),
    inputDigest: String(row.input_digest),
    method: 'reauth_otp',
    serverVerifiedProof: { source: 'supabase_reauth_otp', proofId, verifiedAtMs: Date.now() },
  });

  const saved = await persistClassCStepUpGrant({
    jti: receipt.jti!,
    userId: auth.session.user.id,
    organizationId: auth.session.organizationId,
    sessionHash: auth.session.sessionKeyHash,
    approvalId: String(row.id),
    riskClass: String(row.risk_class),
    inputDigest: String(row.input_digest),
    method: 'reauth_otp',
    proofSource: 'supabase_reauth_otp',
    proofId,
    expiresAtIso: receipt.expiresAtIso!,
  });
  if (!saved.ok) {
    return NextResponse.json({ ok: false, code: 'STEP_UP_PERSIST_FAILED', error: 'Could not persist durable step-up grant.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  return NextResponse.json(
    {
      ok: true,
      method: 'reauth_otp',
      expiresAt: receipt.expiresAtIso,
      stepUpReceipt: { payloadB64: receipt.payloadB64, signatureHex: receipt.signatureHex },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

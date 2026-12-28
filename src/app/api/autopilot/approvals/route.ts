import { NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { isClassCStepUpRequiredForRisk, verifyClassCStepUpReceipt } from '@/lib/autopilot/approvalEngine';

const decideSchema = z.object({
  approvalId: z.string().uuid(),
  decision: z.enum(['approve', 'reject', 'revoke', 'request_changes']),
  note: z.string().max(400).optional(),
  stepUpReceipt: z
    .object({
      payloadB64: z.string().min(16).max(2048),
      signatureHex: z.string().regex(/^[0-9a-f]{64}$/i),
    })
    .optional(),
});

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: true, data: { approvals: [], unavailable: true } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const { data, error } = await supabaseAdmin
    .from('autopilot_approvals')
    .select('*')
    .eq('domain_scope', 'workspace')
    .eq('organization_id', auth.session.organizationId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ ok: true, data: { approvals: [], unavailable: true } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data: { approvals: data || [] } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  // Only workspace admins/owners may approve or reject bound execution requests
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = decideSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid approval decision.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: false, error: 'Database unavailable.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  const { data: row } = await supabaseAdmin
    .from('autopilot_approvals')
    .select('*')
    .eq('id', parsed.data.approvalId)
    .eq('domain_scope', 'workspace')
    .eq('organization_id', auth.session.organizationId)
    .maybeSingle();

  if (!row) {
    return NextResponse.json({ ok: false, error: 'Approval request not found in workspace.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  if (row.status === 'consumed') {
    return NextResponse.json({ ok: false, error: 'Approval has already been consumed.' }, { status: 409, headers: { 'Cache-Control': 'no-store' } });
  }
  if (row.status === 'rejected' || row.status === 'revoked' || row.status === 'expired') {
    return NextResponse.json({ ok: false, error: `Approval is already ${row.status}.` }, { status: 409, headers: { 'Cache-Control': 'no-store' } });
  }
  if (row.expires_at && Number.isFinite(Date.parse(String(row.expires_at))) && Date.parse(String(row.expires_at)) <= Date.now()) {
    return NextResponse.json({ ok: false, error: 'Approval request has expired.' }, { status: 409, headers: { 'Cache-Control': 'no-store' } });
  }
  if (
    parsed.data.decision === 'approve' &&
    row.requires_independent_approver &&
    row.requested_by_user_id === auth.session.user.id
  ) {
    return NextResponse.json(
      { ok: false, error: 'An independent human approver is required for this request.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  // Class C step-up gate: strictly fail closed when risk is high/critical and either strict mode
  // is active (default in production) or a client supplied an invalid/tampered receipt.
  const requiresStepUp = isClassCStepUpRequiredForRisk(row.risk_class);
  const enforceStrictStepUp =
    process.env.AUTOPILOT_CLASS_C_STEP_UP_STRICT !== 'false' &&
    (process.env.NODE_ENV === 'production' || process.env.AUTOPILOT_CLASS_C_STEP_UP_STRICT === 'true');
  if (parsed.data.decision === 'approve' && (requiresStepUp && (enforceStrictStepUp || parsed.data.stepUpReceipt))) {
    const stepUp = verifyClassCStepUpReceipt({
      receipt: parsed.data.stepUpReceipt,
      expectedUserId: auth.session.user.id,
      expectedOrganizationId: auth.session.organizationId,
      expectedApprovalId: String(row.id),
      expectedInputDigest: String(row.input_digest || ''),
    });
    if (!stepUp.valid) {
      return NextResponse.json(
        { ok: false, code: stepUp.code, error: stepUp.reason },
        { status: stepUp.code === 'STEP_UP_REQUIRED' ? 428 : 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }
  }

  const nextStatus =
    parsed.data.decision === 'approve'
      ? 'approved'
      : parsed.data.decision === 'reject'
      ? 'rejected'
      : parsed.data.decision === 'revoke'
      ? 'revoked'
      : 'changes_requested';

  const { data: updated, error } = await supabaseAdmin
    .from('autopilot_approvals')
    .update({
      status: nextStatus,
      reviewed_by_user_id: auth.session.user.id,
      reviewed_by_actor_type: 'human',
      review_note: parsed.data.note ?? null,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', row.id)
    .eq('status', row.status)
    .select('id, status, reviewed_at')
    .maybeSingle();

  if (error || !updated) {
    return NextResponse.json({ ok: false, error: 'Approval was updated concurrently.' }, { status: 409, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data: updated }, { headers: { 'Cache-Control': 'no-store' } });
}

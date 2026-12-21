import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { recordCommandAudit } from '@/lib/command/audit';

const ApproveSchema = z
  .object({
    decision: z.enum(['approved_read', 'approved_write', 'revoked']),
    assignedRiskClass: z.enum(['class_a_read', 'class_b_draft', 'class_c_approval', 'class_d_prohibited']).optional(),
  })
  .strict();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest, context: { params: Promise<{ id: string; toolId: string }> }) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const { id, toolId } = await context.params;
  if (!UUID_RE.test(id) || !UUID_RE.test(toolId)) {
    return NextResponse.json({ ok: false, error: 'Invalid server or tool ID.' }, { status: 400 });
  }
  const parsed = ApproveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid approval decision.' }, { status: 400 });
  }

  const { data: tool } = await supabaseAdmin
    .from('workforce_discovered_tools')
    .select('*')
    .eq('id', toolId)
    .eq('mcp_server_id', id)
    .eq('organization_id', auth.session.organizationId)
    .maybeSingle();

  if (!tool) {
    return NextResponse.json({ ok: false, error: 'Discovered tool not found in workspace.' }, { status: 404 });
  }
  if (parsed.data.decision !== 'revoked' && tool.injection_flagged) {
    return NextResponse.json(
      { ok: false, code: 'INJECTION_FLAGGED_TOOL', error: 'Tool description triggered prompt-injection screening and cannot be auto-approved.' },
      { status: 403 }
    );
  }
  if (parsed.data.decision === 'approved_read' && tool.is_mutating_hint) {
    return NextResponse.json(
      { ok: false, code: 'MUTATING_TOOL_REQUIRES_WRITE_APPROVAL', error: 'Tool appears mutating; approve as approved_write (Class C) or revoke.' },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const riskClass =
    parsed.data.assignedRiskClass ?? (parsed.data.decision === 'approved_read' ? 'class_a_read' : tool.assigned_risk_class);

  const { data: updated, error } = await supabaseAdmin
    .from('workforce_discovered_tools')
    .update({
      approval_state: parsed.data.decision,
      assigned_risk_class: riskClass,
      approved_schema_sha256: parsed.data.decision === 'revoked' ? null : tool.schema_sha256,
      approved_description_sha256: parsed.data.decision === 'revoked' ? null : tool.description_sha256,
      approved_by: auth.session.user.id,
      approved_at: parsed.data.decision === 'revoked' ? null : now,
      updated_at: now,
    })
    .eq('id', tool.id)
    .select('id, capability_id, tool_name, approval_state, assigned_risk_class, approved_schema_sha256')
    .single();

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  await recordCommandAudit({
    actorUserId: auth.session.user.id,
    actorType: 'human',
    contextMode: 'workspace',
    targetOrganizationId: auth.session.organizationId,
    action: `workforce.mcp_tool.${parsed.data.decision}`,
    targetType: 'workforce_discovered_tool',
    targetId: tool.id,
    outcome: 'succeeded',
    after: updated,
  });

  return NextResponse.json({ ok: true, data: { tool: updated } }, { headers: { 'Cache-Control': 'no-store' } });
}

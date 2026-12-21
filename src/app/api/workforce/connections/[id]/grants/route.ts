import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const GrantSchema = z
  .object({
    agentId: z.string().uuid(),
    allowedOperations: z.array(z.string().max(120)).max(40),
    deniedOperations: z.array(z.string().max(120)).max(40).default([]),
    allowedScopes: z.array(z.string().max(120)).max(30).default([]),
    maxRiskClass: z.enum(['class_a_read', 'class_b_draft', 'class_c_approval']).default('class_a_read'),
    status: z.enum(['active', 'paused', 'revoked']).default('active'),
  })
  .strict();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ ok: false, error: 'Invalid connection ID.' }, { status: 400 });
  const { data } = await supabaseAdmin
    .from('workforce_connection_grants')
    .select('id, agent_id, connection_kind, external_connection_id, connected_account_id, allowed_operations, denied_operations, allowed_scopes, max_risk_class, status, updated_at')
    .eq('organization_id', auth.session.organizationId)
    .eq('external_connection_id', id);
  return NextResponse.json({ ok: true, data: { grants: data || [] } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ ok: false, error: 'Invalid connection ID.' }, { status: 400 });
  const parsed = GrantSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid grant payload.' }, { status: 400 });
  }

  // Wildcards strictly prohibited on external connection grants
  if (parsed.data.allowedOperations.includes('*') || parsed.data.allowedScopes.includes('*')) {
    return NextResponse.json({ ok: false, error: 'Wildcard grants are forbidden on external connections.' }, { status: 400 });
  }

  const [connRes, agentRes] = await Promise.all([
    supabaseAdmin.from('workforce_external_connections').select('id').eq('id', id).eq('organization_id', auth.session.organizationId).maybeSingle(),
    supabaseAdmin.from('agents').select('id').eq('id', parsed.data.agentId).eq('organization_id', auth.session.organizationId).maybeSingle(),
  ]);
  if (!connRes.data || !agentRes.data) {
    return NextResponse.json({ ok: false, error: 'Connection or agent not found in selected workspace.' }, { status: 404 });
  }

  const { data, error } = await supabaseAdmin
    .from('workforce_connection_grants')
    .upsert(
      {
        domain_scope: 'workspace',
        organization_id: auth.session.organizationId,
        agent_id: parsed.data.agentId,
        connection_kind: 'workforce_external_connection',
        external_connection_id: id,
        allowed_operations: parsed.data.allowedOperations,
        denied_operations: parsed.data.deniedOperations,
        allowed_scopes: parsed.data.allowedScopes,
        max_risk_class: parsed.data.maxRiskClass,
        status: parsed.data.status,
        granted_by: auth.session.user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'agent_id,external_connection_id' }
    )
    .select('id, agent_id, status, max_risk_class, allowed_operations')
    .single();

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, data: { grant: data } }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}

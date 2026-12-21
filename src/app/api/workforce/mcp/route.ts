import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { discoverRemoteMcpServer } from '@/lib/workforce/mcp/client';
import { createExternalConnection } from '@/lib/workforce/connections';

const RegisterMcpSchema = z
  .object({
    instanceLabel: z.string().trim().min(2).max(80),
    endpointUrl: z.string().url(),
    transport: z.enum(['streamable_http', 'sse_legacy']).default('streamable_http'),
    bearerToken: z.string().min(6).max(2000).optional(),
    apiKey: z.string().min(6).max(2000).optional(),
    timeoutMs: z.number().int().min(1000).max(30000).default(10000),
    maxResponseBytes: z.number().int().min(1024).max(1048576).default(262144),
  })
  .strict();

export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!isSupabaseAdminConfigured) {
    return NextResponse.json({ ok: true, data: { servers: [], tools: [] } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const [srvRes, toolsRes] = await Promise.all([
    supabaseAdmin
      .from('workforce_mcp_servers')
      .select('id, connection_id, endpoint_url, transport, protocol_version, server_name, server_version, server_identity_hash, health_status, status, last_negotiated_at, last_error_redacted, created_at')
      .eq('domain_scope', 'workspace')
      .eq('organization_id', auth.session.organizationId)
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('workforce_discovered_tools')
      .select('id, mcp_server_id, tool_name, capability_id, description_sanitized, injection_flagged, schema_sha256, description_sha256, is_mutating_hint, assigned_risk_class, approval_state, approved_at, last_seen_at')
      .eq('domain_scope', 'workspace')
      .eq('organization_id', auth.session.organizationId)
      .order('last_seen_at', { ascending: false }),
  ]);
  return NextResponse.json(
    { ok: true, data: { servers: srvRes.data || [], tools: toolsRes.data || [] } },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = RegisterMcpSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid MCP server config.' }, { status: 400 });
  }
  const allowLoopback = process.env.NODE_ENV !== 'production' && process.env.ALLOW_TEST_MCP_LOOPBACK === 'true';
  const creds: Record<string, unknown> = {};
  if (parsed.data.bearerToken) creds.bearerToken = parsed.data.bearerToken;
  else if (parsed.data.apiKey) creds.apiKey = parsed.data.apiKey;

  const connRes = await createExternalConnection({
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
    actorUserId: auth.session.user.id,
    providerKey: 'mcp_remote',
    instanceLabel: parsed.data.instanceLabel,
    authKind: parsed.data.bearerToken ? 'bearer_token' : parsed.data.apiKey ? 'api_key' : 'none',
    adapterKind: 'mcp_remote',
    baseUrl: parsed.data.endpointUrl,
    credentialsPayload: Object.keys(creds).length > 0 ? creds : null,
    readinessTier: 'tier1_mcp',
    initialStatus: 'connected',
    allowTestLoopback: allowLoopback,
  });
  if (!connRes.ok) {
    return NextResponse.json({ ok: false, code: connRes.code, error: connRes.error }, { status: connRes.status, headers: { 'Cache-Control': 'no-store' } });
  }

  const { data: srv, error } = await supabaseAdmin
    .from('workforce_mcp_servers')
    .insert({
      domain_scope: 'workspace',
      organization_id: auth.session.organizationId,
      connection_id: connRes.connection.id,
      endpoint_url: parsed.data.endpointUrl,
      transport: parsed.data.transport,
      timeout_ms: parsed.data.timeoutMs,
      max_response_bytes: parsed.data.maxResponseBytes,
      created_by: auth.session.user.id,
    })
    .select('id, connection_id, endpoint_url, transport, status')
    .single();

  if (error || !srv) {
    return NextResponse.json({ ok: false, error: error?.message || 'MCP server creation failed.' }, { status: 500 });
  }

  const discovery = await discoverRemoteMcpServer({
    mcpServerId: srv.id,
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
    allowTestLoopback: allowLoopback,
  });

  return NextResponse.json(
    { ok: true, data: { server: srv, connection: connRes.connection, discovery } },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}

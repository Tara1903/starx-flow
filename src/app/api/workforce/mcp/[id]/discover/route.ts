import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { discoverRemoteMcpServer } from '@/lib/workforce/mcp/client';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ ok: false, error: 'Invalid MCP server ID.' }, { status: 400 });
  const res = await discoverRemoteMcpServer({
    mcpServerId: id,
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
    allowTestLoopback: process.env.NODE_ENV !== 'production' && process.env.ALLOW_TEST_MCP_LOOPBACK === 'true',
  });
  return NextResponse.json(res.ok ? { ok: true, data: res } : { ok: false, error: res.error }, {
    status: res.ok ? 200 : 400,
    headers: { 'Cache-Control': 'no-store' },
  });
}

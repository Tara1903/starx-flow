import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { computeAgentVersionDiff, listAgentVersions } from '@/lib/workforce/registry';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ ok: false, error: 'Invalid agent ID.' }, { status: 400 });
  }
  const versions = await listAgentVersions({ agentId: id, domainScope: 'workspace', organizationId: auth.session.organizationId });
  const fromId = req.nextUrl.searchParams.get('from');
  const toId = req.nextUrl.searchParams.get('to');
  let diff: ReturnType<typeof computeAgentVersionDiff> | null = null;
  if (fromId && toId) {
    const a = versions.find((v) => v.id === fromId);
    const b = versions.find((v) => v.id === toId);
    if (a && b) diff = computeAgentVersionDiff(a.snapshotJson, b.snapshotJson);
  }
  return NextResponse.json({ ok: true, data: { versions, diff } }, { headers: { 'Cache-Control': 'no-store' } });
}

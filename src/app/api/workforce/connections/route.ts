import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { createExternalConnection, listExternalConnections } from '@/lib/workforce/connections';
import { PROVIDER_ADAPTER_CATALOG, resolveProviderReadinessState } from '@/lib/workforce/adapters/catalog';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

const CreateConnSchema = z
  .object({
    providerKey: z.string().trim().min(2).max(48),
    instanceLabel: z.string().trim().min(2).max(80),
    authKind: z.enum(['oauth2', 'oauth2_pkce', 'api_key', 'bearer_token', 'webhook_only', 'none']),
    adapterKind: z.enum(['native', 'custom_rest', 'mcp_remote']),
    baseUrl: z.string().url().optional().nullable(),
    allowedPaths: z.array(z.string().startsWith('/').max(160)).max(30).optional(),
    credentialsPayload: z.record(z.string(), z.unknown()).optional().nullable(),
    grantedScopes: z.array(z.string().max(120)).max(30).optional(),
    rateLimitRpm: z.number().int().min(1).max(300).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const connections = await listExternalConnections({
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
  });

  // Also include read-only metadata view of existing connected_accounts (Google/Outlook/Meta/Email)
  let legacyAccounts: Array<Record<string, unknown>> = [];
  if (isSupabaseAdminConfigured) {
    const { data } = await supabaseAdmin
      .from('connected_accounts')
      .select('id, provider, status, account_identifier, account_name, scopes, token_expires_at, updated_at')
      .eq('organization_id', auth.session.organizationId);
    legacyAccounts = data || [];
  }

  const catalog = PROVIDER_ADAPTER_CATALOG.map((spec) => ({
    providerKey: spec.providerKey,
    displayName: spec.displayName,
    tier: spec.tier,
    category: spec.category,
    authKind: spec.authKind,
    leastPrivilegeScopes: spec.leastPrivilegeScopes,
    requiresExternalReview: spec.requiresExternalReview,
    externalReviewNote: spec.externalReviewNote ?? null,
    setupChecklist: spec.setupChecklist,
    operationCount: spec.operations.length,
    readiness: resolveProviderReadinessState(spec),
  }));

  return NextResponse.json(
    { ok: true, data: { connections, legacyAccounts, catalog } },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  const auth = await authenticateStaffRequest(req, { requiredRole: 'admin' });
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const parsed = CreateConnSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid connection payload.' }, { status: 400 });
  }
  const res = await createExternalConnection({
    domainScope: 'workspace',
    organizationId: auth.session.organizationId,
    actorUserId: auth.session.user.id,
    ...parsed.data,
    allowTestLoopback: process.env.NODE_ENV !== 'production' && process.env.ALLOW_TEST_MCP_LOOPBACK === 'true',
  });
  if (!res.ok) {
    return NextResponse.json({ ok: false, code: res.code, error: res.error }, { status: res.status, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, data: { connection: res.connection } }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}

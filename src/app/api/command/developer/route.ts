import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const API_CATALOG = [
  { method: 'GET', path: '/api/health', auth: 'public', description: 'Canonical runtime health probe' },
  { method: 'GET', path: '/api/command/overview', auth: 'overview.read', description: 'Global Command Center real aggregates' },
  { method: 'GET', path: '/api/command/commercial/financials', auth: 'commercial.read', description: 'Real MRR/ARR & settled invoice summary' },
  { method: 'GET', path: '/api/command/vault', auth: 'vault.read', description: 'Dual-tier credential metadata (zero plaintext)' },
  { method: 'POST', path: '/api/command/ai', auth: 'ai.execute', description: 'Non-billed AI diagnostic + live SSE stream' },
  { method: 'GET', path: '/api/command/infrastructure', auth: 'infra.read', description: 'Infrastructure, PQC, and release telemetry' },
  { method: 'GET', path: '/api/sales/v1/capabilities', auth: 'workspace_session', description: 'Sales workspace capability profile' },
];

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'developer.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const { data, error } = await supabaseAdmin
    .from('developer_api_keys')
    .select('id, name, key_prefix, scopes, status, last_used_at, expires_at, created_at, revoked_at')
    .order('created_at', { ascending: false })
    .limit(50);

  return commandOk(
    {
      catalog: API_CATALOG,
      apiKeys: error ? [] : data || [],
      keysUnavailable: Boolean(error),
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}

export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'developer.manage', { stepUpScope: 'developer.api_key' });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === 'string' ? body.action.trim() : 'create';

  if (action === 'revoke') {
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!UUID_RE.test(id)) {
      return commandError(400, 'INVALID_ID', 'Valid key id required.', actor.correlationId);
    }
    const { data, error } = await supabaseAdmin
      .from('developer_api_keys')
      .update({ status: 'revoked', revoked_by: actor.userId, revoked_at: new Date().toISOString() })
      .eq('id', id)
      .eq('status', 'active')
      .select('id, name, key_prefix, status')
      .maybeSingle();

    if (error || !data) {
      return commandError(error ? 500 : 404, 'KEY_REVOKE_FAILED', 'API key not found or already revoked.', actor.correlationId);
    }

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: 'developer.api_key.revoked',
      targetType: 'developer_api_key',
      targetId: id,
      outcome: 'succeeded',
      after: data,
      correlationId: actor.correlationId,
    });
    return commandOk({ apiKey: data }, { correlationId: actor.correlationId });
  }

  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 80) : '';
  const rawScopes = Array.isArray(body?.scopes) ? body.scopes.filter((s): s is string => typeof s === 'string').slice(0, 10) : ['read:health'];
  if (!name || name.length < 3) {
    return commandError(400, 'INVALID_NAME', 'Provide an API key name (min 3 chars).', actor.correlationId);
  }

  const tokenBody = crypto.randomBytes(24).toString('base64url');
  const plaintextKey = `sxf_dev_${tokenBody}`;
  const keyPrefix = plaintextKey.slice(0, 14);
  const keyHash = crypto.createHash('sha256').update(plaintextKey).digest('hex');

  const { data, error } = await supabaseAdmin
    .from('developer_api_keys')
    .insert({
      name,
      key_prefix: keyPrefix,
      key_hash: keyHash,
      scopes: rawScopes.length > 0 ? rawScopes : ['read:health'],
      status: 'active',
      created_by: actor.userId,
    })
    .select('id, name, key_prefix, scopes, status, created_at')
    .single();

  if (error || !data) {
    return commandError(500, 'KEY_CREATE_FAILED', 'Could not create API key.', actor.correlationId);
  }

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorType: 'human',
    actorRoles: actor.roles,
    action: 'developer.api_key.created',
    targetType: 'developer_api_key',
    targetId: data.id,
    outcome: 'succeeded',
    after: data,
    correlationId: actor.correlationId,
  });

  // Plaintext shown ONCE and never stored or logged
  return commandOk({ apiKey: data, plaintextKeyOnce: plaintextKey }, { correlationId: actor.correlationId });
}

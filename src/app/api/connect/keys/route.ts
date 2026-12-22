import { NextRequest } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { loadOrganizationEntitlements } from '@/lib/entitlements/enforceEntitlement';
import { provisionWorkspaceApiKey, resolvePlanApiKeyLimit } from '@/lib/connect/developerKeys';
import {
  CONNECT_SCOPES,
  ConnectError,
  connectJsonError,
  connectJsonOk,
  getCorrelationId,
  normalizeScopes,
  readBoundedJsonBody,
} from '@/lib/connect/contracts';

const CreateKeySchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    scopes: z.array(z.string().max(64)).min(1).max(19),
    keyKind: z.enum(['workspace_api', 'widget_diagnostic']).optional().default('workspace_api'),
    rateLimitRpm: z.number().int().min(1).max(600).optional().default(60),
    expiresInDays: z.number().int().min(1).max(365).optional().default(90),
    rotationOfId: z.string().uuid().optional(),
  })
  .strict();

const RevokeKeySchema = z.object({ id: z.string().uuid() }).strict();

export async function GET(req: NextRequest) {
  const requestId = getCorrelationId(req);
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) throw new ConnectError(auth.status, 'UNAUTHORIZED', auth.error);
    const orgId = auth.session.organizationId;
    if (!orgId) throw new ConnectError(400, 'NO_WORKSPACE', 'No active workspace selected.');

    let planId = 'trial';
    let keys: unknown[] = [];
    if (isSupabaseAdminConfigured) {
      const [ent, rows] = await Promise.all([
        loadOrganizationEntitlements(orgId),
        supabaseAdmin
          .from('developer_api_keys')
          .select('id, name, key_prefix, scopes, key_kind, rate_limit_rpm, status, expires_at, last_used_at, created_at, revoked_at')
          .eq('organization_id', orgId)
          .eq('domain_scope', 'workspace')
          .order('created_at', { ascending: false })
          .limit(100),
      ]);
      planId = String(ent.planId || 'trial');
      keys = rows.data || [];
    }

    return connectJsonOk(
      {
        keys,
        limit: resolvePlanApiKeyLimit(planId),
        planId,
        availableScopes: CONNECT_SCOPES,
      },
      requestId
    );
  } catch (err) {
    return connectJsonError(err, requestId);
  }
}

export async function POST(req: NextRequest) {
  const requestId = getCorrelationId(req);
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) throw new ConnectError(auth.status, 'UNAUTHORIZED', auth.error);
    if (auth.session.role !== 'owner' && auth.session.role !== 'admin') {
      throw new ConnectError(403, 'FORBIDDEN', 'Only workspace owners or admins can issue developer API keys.');
    }
    const orgId = auth.session.organizationId;
    if (!orgId) throw new ConnectError(400, 'NO_WORKSPACE', 'No active workspace selected.');

    const body = await readBoundedJsonBody(req, 16 * 1024);
    const parsed = CreateKeySchema.safeParse(body);
    if (!parsed.success) {
      throw new ConnectError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid API key request.');
    }

    const ent = isSupabaseAdminConfigured ? await loadOrganizationEntitlements(orgId) : null;
    if (ent?.isReadOnly) {
      throw new ConnectError(402, 'READ_ONLY_WORKSPACE', 'Upgrade or restore subscription to create developer API keys.');
    }

    const created = await provisionWorkspaceApiKey({
      organizationId: orgId,
      createdBy: auth.session.user.id,
      name: parsed.data.name,
      scopes: normalizeScopes(parsed.data.scopes),
      keyKind: parsed.data.keyKind,
      rateLimitRpm: parsed.data.rateLimitRpm,
      expiresInDays: parsed.data.expiresInDays,
      planId: ent?.planId ?? 'trial',
      rotationOfId: parsed.data.rotationOfId,
    });

    return connectJsonOk(
      {
        id: created.id,
        keyPrefix: created.keyPrefix,
        apiKey: created.apiKey, // Shown once only!
        expiresAt: created.expiresAt,
        activeCount: created.activeCount,
        limit: created.limit,
        warning: 'Store this key securely now. It will not be shown again.',
      },
      requestId,
      { status: 201 }
    );
  } catch (err) {
    return connectJsonError(err, requestId);
  }
}

export async function DELETE(req: NextRequest) {
  const requestId = getCorrelationId(req);
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) throw new ConnectError(auth.status, 'UNAUTHORIZED', auth.error);
    if (auth.session.role !== 'owner' && auth.session.role !== 'admin') {
      throw new ConnectError(403, 'FORBIDDEN', 'Only workspace owners or admins can revoke API keys.');
    }
    const orgId = auth.session.organizationId;
    if (!orgId) throw new ConnectError(400, 'NO_WORKSPACE', 'No active workspace selected.');

    const body = await readBoundedJsonBody(req, 4 * 1024);
    const parsed = RevokeKeySchema.safeParse(body);
    if (!parsed.success) throw new ConnectError(400, 'VALIDATION_ERROR', 'Valid API key id is required.');

    if (isSupabaseAdminConfigured) {
      const { data } = await supabaseAdmin
        .from('developer_api_keys')
        .update({ status: 'revoked', revoked_by: auth.session.user.id, revoked_at: new Date().toISOString() })
        .eq('id', parsed.data.id)
        .eq('organization_id', orgId)
        .eq('domain_scope', 'workspace')
        .select('id')
        .maybeSingle();
      if (!data) throw new ConnectError(404, 'KEY_NOT_FOUND', 'API key not found in this workspace.');
    }

    return connectJsonOk({ revoked: true, id: parsed.data.id }, requestId);
  } catch (err) {
    return connectJsonError(err, requestId);
  }
}

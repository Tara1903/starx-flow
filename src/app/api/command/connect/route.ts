/**
 * StarX Command 2.0 — Connect Governance API (/api/command/connect)
 *
 * Strictly requires verified Command operator permission + step-up for emergency pause /
 * client suspension / publication edits. Never exposes raw customer tokens, secrets, or conversations!
 */
import { NextRequest } from 'next/server';
import { z } from 'zod';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { recordCommandAudit } from '@/lib/command/audit';
import { CONNECT_TOOLS } from '@/lib/connect/toolCatalog';
import { CONNECT_SCOPES, getCorrelationId } from '@/lib/connect/contracts';

const CommandConnectActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('suspend_client'), clientId: z.string().min(4).max(512), reason: z.string().min(3).max(200) }).strict(),
  z.object({ action: z.literal('reactivate_client'), clientId: z.string().min(4).max(512) }).strict(),
  z.object({ action: z.literal('toggle_kill_switch'), flagKey: z.enum(['connect.global_enabled', 'connect.mcp_enabled', 'connect.dev_api_enabled']), enabled: z.boolean() }).strict(),
  z.object({
    action: z.literal('update_publication_stage'),
    platformKey: z.string().min(2).max(64),
    displayName: z.string().min(2).max(100),
    stage: z.enum([
      'requirements_verified', 'implementation_complete', 'package_built',
      'package_validated', 'private_testing_complete', 'publisher_verified',
      'ready_for_submission', 'submitted', 'under_review', 'approved',
      'published', 'maintenance_active',
    ]),
    packageVersion: z.string().min(1).max(32).default('1.0.0'),
    blockerNote: z.string().max(300).optional(),
  }).strict(),
]);

export async function GET(req: NextRequest) {
  const correlationId = getCorrelationId(req);
  const auth = await verifyCommandPermission(req, 'integrations.read');
  if (!auth.ok) return auth.res;

  if (!isSupabaseAdminConfigured) {
    return commandOk({
      overview: { activeClients: 0, activeGrants: 0, activeWorkspaceKeys: 0, securityEvents24h: 0 },
      flags: [
        { flag_key: 'connect.global_enabled', enabled: false },
        { flag_key: 'connect.mcp_enabled', enabled: false },
        { flag_key: 'connect.dev_api_enabled', enabled: false },
      ],
      clients: [],
      publications: [],
      securityEvents: [],
      acquisition: [],
      toolCount: CONNECT_TOOLS.length,
      scopeCount: CONNECT_SCOPES.length,
    }, { correlationId });
  }

  const since24h = new Date(Date.now() - 86_400_000).toISOString();
  const [clientsRes, grantsCnt, keysCnt, secRes, flagsRes, pubsRes, acqRes] = await Promise.all([
    supabaseAdmin
      .from('connect_oauth_clients')
      .select('client_id, client_kind, client_name, verified_origin, trust_tier, status, allowed_scopes, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
    supabaseAdmin.from('connect_oauth_grants').select('id', { count: 'exact', head: true }).is('revoked_at', null),
    supabaseAdmin.from('developer_api_keys').select('id', { count: 'exact', head: true }).eq('domain_scope', 'workspace').eq('status', 'active'),
    supabaseAdmin
      .from('connect_security_events')
      .select('id, event_type, severity, client_id, organization_id, details_redacted_json, created_at')
      .gte('created_at', since24h)
      .order('created_at', { ascending: false })
      .limit(50),
    supabaseAdmin
      .from('feature_flags')
      .select('flag_key, enabled, description, updated_at')
      .in('flag_key', ['connect.global_enabled', 'connect.mcp_enabled', 'connect.dev_api_enabled']),
    supabaseAdmin.from('connect_publication_records').select('*').order('platform_key'),
    supabaseAdmin
      .from('connect_acquisition_events')
      .select('event_type, host_platform, created_at')
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  return commandOk({
    correlationId,
    overview: {
      activeClients: (clientsRes.data || []).filter((c) => c.status === 'active').length,
      activeGrants: grantsCnt.count ?? 0,
      activeWorkspaceKeys: keysCnt.count ?? 0,
      securityEvents24h: (secRes.data || []).length,
      toolCount: CONNECT_TOOLS.length,
      scopeCount: CONNECT_SCOPES.length,
    },
    flags: flagsRes.data || [],
    clients: clientsRes.data || [],
    publications: pubsRes.data || [],
    securityEvents: secRes.data || [],
    acquisition: acqRes.data || [],
    tools: CONNECT_TOOLS.map((t) => ({ id: t.id, group: t.group, scope: t.scope, riskClass: t.riskClass, availability: t.availability })),
  }, { correlationId });
}

export async function POST(req: NextRequest) {
  const correlationId = getCorrelationId(req);
  // Always enforce auth BEFORE parsing request body!
  const auth = await verifyCommandPermission(req, 'integrations.execute', { stepUpScope: 'security.suspend' });
  if (!auth.ok) return auth.res;

  const raw = await req.json().catch(() => null);
  const parsed = CommandConnectActionSchema.safeParse(raw);
  if (!parsed.success) {
    return commandError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid Connect command action.', correlationId);
  }

  const act = parsed.data;

  if (!isSupabaseAdminConfigured) {
    return commandOk({ action: act.action, simulated: true, correlationId }, { correlationId });
  }

  if (act.action === 'suspend_client') {
    const nowIso = new Date().toISOString();
    await supabaseAdmin.from('connect_oauth_clients').update({ status: 'suspended', updated_at: nowIso }).eq('client_id', act.clientId);
    await supabaseAdmin.from('connect_oauth_tokens').update({ revoked_at: nowIso }).eq('client_id', act.clientId);
    await recordCommandAudit({
      actorUserId: auth.actor.userId,
      actorType: 'human',
      actorRoles: auth.actor.roles,
      contextMode: 'platform',
      action: 'connect.client.suspended',
      targetType: 'connect_oauth_client',
      targetId: act.clientId,
      outcome: 'succeeded',
      reason: act.reason,
      correlationId,
    });
    return commandOk({ action: act.action, clientId: act.clientId, status: 'suspended' }, { correlationId });
  }

  if (act.action === 'reactivate_client') {
    await supabaseAdmin.from('connect_oauth_clients').update({ status: 'active', updated_at: new Date().toISOString() }).eq('client_id', act.clientId);
    await recordCommandAudit({
      actorUserId: auth.actor.userId,
      actorType: 'human',
      actorRoles: auth.actor.roles,
      contextMode: 'platform',
      action: 'connect.client.reactivated',
      targetType: 'connect_oauth_client',
      targetId: act.clientId,
      outcome: 'succeeded',
      correlationId,
    });
    return commandOk({ action: act.action, clientId: act.clientId, status: 'active' }, { correlationId });
  }

  if (act.action === 'toggle_kill_switch') {
    await supabaseAdmin
      .from('feature_flags')
      .update({ enabled: act.enabled, updated_by: auth.actor.userId, updated_at: new Date().toISOString() })
      .eq('flag_key', act.flagKey);
    await recordCommandAudit({
      actorUserId: auth.actor.userId,
      actorType: 'human',
      actorRoles: auth.actor.roles,
      contextMode: 'platform',
      action: `connect.flag.${act.enabled ? 'enabled' : 'disabled'}`,
      targetType: 'feature_flag',
      targetId: act.flagKey,
      outcome: 'succeeded',
      correlationId,
    });
    return commandOk({ action: act.action, flagKey: act.flagKey, enabled: act.enabled }, { correlationId });
  }

  if (act.action === 'update_publication_stage') {
    await supabaseAdmin.from('connect_publication_records').upsert(
      {
        platform_key: act.platformKey,
        display_name: act.displayName,
        stage: act.stage,
        package_version: act.packageVersion,
        blocker_note: act.blockerNote ?? null,
        updated_by: auth.actor.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'platform_key' }
    );
    return commandOk({ action: act.action, platformKey: act.platformKey, stage: act.stage }, { correlationId });
  }

  return commandError(400, 'UNKNOWN_ACTION', 'Unsupported action.', correlationId);
}

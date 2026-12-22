/**
 * StarX Connect V1 — Unified Tool Gateway Adapter
 *
 * Every externally initiated business mutation routes through the EXISTING
 * 20-step executeCapability() engine (src/lib/autopilot/gateway.ts) so approvals,
 * policy ceilings, idempotency, verification, credits, and immutable audit CANNOT be bypassed.
 *
 * Zero double-charging: connect_usage_attribution logs delegated_to_gateway=true and
 * credits_attributed=0 with UNIQUE(execution_id), because budgetController already settles once.
 */
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { executeCapability } from '@/lib/autopilot/gateway';
import type { TrustedExecutionContext } from '@/lib/autopilot/types';
import type { ConnectPrincipal } from './authContext';
import { ConnectError, sha256Hex } from './contracts';

const SCOPE_TO_INTERNAL_PERMISSIONS: Record<string, string[]> = {
  'workspace:read': ['workspace.read'],
  'workspace:configure': ['workspace.write', 'settings.write'],
  'crm:read': ['crm.read', 'tasks.read'],
  'crm:write': ['crm.write', 'tasks.write'],
  'appointments:read': ['calendar.read', 'appointments.read'],
  'appointments:write': ['calendar.write', 'appointments.write'],
  'knowledge:read': ['knowledge.read'],
  'knowledge:write': ['knowledge.write'],
  'agents:read': ['agents.read'],
  'agents:configure': ['agents.write'],
  'agents:execute': ['agents.execute'],
  'automations:read': ['workflows.read'],
  'automations:configure': ['workflows.write'],
  'analytics:read': ['analytics.read'],
  'orders:read': ['orders.read'],
  'orders:write': ['orders.write'],
  'integrations:read': ['integrations.read'],
  'integrations:configure': ['integrations.write'],
  'developer:read': ['developer.read'],
};

export function buildConnectExecutionContext(
  principal: ConnectPrincipal,
  correlationId: string,
  options?: { approvalId?: string }
): TrustedExecutionContext {
  const perms = new Set<string>();
  for (const sc of principal.scopes) {
    for (const p of SCOPE_TO_INTERNAL_PERMISSIONS[sc] || []) {
      perms.add(p);
    }
  }
  return {
    actorUserId: principal.userId,
    actorType: principal.actorType,
    domainScope: 'workspace',
    organizationId: principal.organizationId,
    workspaceId: principal.organizationId,
    roles: [principal.role],
    permissions: perms,
    isPlatformAdmin: false, // STRICT: External Connect tokens NEVER inherit platform admin authority!
    correlationId,
    sessionHash: sha256Hex(`${principal.clientId}:${principal.grantId || principal.apiKeyId || 'none'}`).slice(0, 32),
    approvalId: options?.approvalId,
    externalClientId: principal.clientId,
    connectGrantId: principal.grantId ?? undefined,
    connectApiKeyId: principal.apiKeyId ?? undefined,
    connectScopes: Array.from(principal.scopes),
  };
}

export async function recordConnectAttribution(input: {
  principal: ConnectPrincipal;
  executionId?: string | null;
  capabilityId: string;
  transport: 'mcp' | 'rest' | 'sdk' | 'oauth' | 'widget';
  status: string;
  delegatedToGateway: boolean;
  creditsAttributed?: number;
  latencyMs: number;
  requestId: string;
}): Promise<void> {
  if (!isSupabaseAdminConfigured) return;
  try {
    await supabaseAdmin.from('connect_usage_attribution').insert({
      execution_id: input.executionId ?? null,
      client_id: input.principal.clientId,
      api_key_id: input.principal.apiKeyId,
      user_id: input.principal.userId && /^[0-9a-f-]{36}$/i.test(input.principal.userId) ? input.principal.userId : null,
      organization_id: input.principal.organizationId,
      capability_id: input.capabilityId,
      transport: input.transport,
      status: input.status,
      delegated_to_gateway: input.delegatedToGateway,
      // Zero double-charge: delegated gateway runs settle inside budgetController.ts!
      credits_attributed: input.delegatedToGateway ? 0 : Math.max(0, input.creditsAttributed ?? 0),
      latency_ms: Math.max(0, Math.round(input.latencyMs)),
      request_id: input.requestId,
    });
  } catch {
    // Attribution uniqueness conflicts (replayed execution_id) safely ignore duplicate row
  }
}

export async function revalidateConnectGrantActive(principal: ConnectPrincipal): Promise<void> {
  if (!isSupabaseAdminConfigured) return;
  if (principal.authKind === 'oauth' && principal.grantId) {
    const { data } = await supabaseAdmin
      .from('connect_oauth_grants')
      .select('revoked_at')
      .eq('id', principal.grantId)
      .maybeSingle();
    if (!data || data.revoked_at !== null) {
      throw new ConnectError(401, 'GRANT_REVOKED', 'OAuth consent grant was revoked before execution.');
    }
  } else if (principal.authKind === 'api_key' && principal.apiKeyId) {
    const { data } = await supabaseAdmin
      .from('developer_api_keys')
      .select('status')
      .eq('id', principal.apiKeyId)
      .maybeSingle();
    if (!data || data.status !== 'active') {
      throw new ConnectError(401, 'KEY_REVOKED', 'Developer API key was revoked before execution.');
    }
  }
}

export async function executeThroughGateway(input: {
  principal: ConnectPrincipal;
  capabilityId: string;
  args: Record<string, unknown>;
  idempotencyKey?: string;
  approvalId?: string;
  correlationId: string;
  transport: 'mcp' | 'rest';
}) {
  const started = Date.now();
  // Live revocation re-check immediately prior to invoking Gateway
  await revalidateConnectGrantActive(input.principal);

  const ctx = buildConnectExecutionContext(input.principal, input.correlationId, {
    approvalId: input.approvalId,
  });

  const result = await executeCapability(ctx, input.capabilityId, input.args, {
    idempotencyKey: input.idempotencyKey,
    approvalId: input.approvalId,
  });

  await recordConnectAttribution({
    principal: input.principal,
    executionId: result.executionId,
    capabilityId: input.capabilityId,
    transport: input.transport,
    status: result.status,
    delegatedToGateway: true,
    creditsAttributed: 0,
    latencyMs: Date.now() - started,
    requestId: input.correlationId,
  });

  return result;
}

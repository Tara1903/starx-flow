import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';
import { createWorkforceAgent, listWorkforceAgents } from '@/lib/workforce/registry';
import {
  CROSS_APP_WORKFLOW_TEMPLATES,
  FOUNDER_INTERNAL_TEMPLATES,
  INDUSTRY_TEAM_TEMPLATES,
} from '@/lib/workforce/templates';
import { PROVIDER_ADAPTER_CATALOG, resolveProviderReadinessState } from '@/lib/workforce/adapters/catalog';
import { getWorkforceObservabilitySnapshot } from '@/lib/workforce/observability';
import { listTier2RootSecrets } from '@/lib/command/vault';

const ActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create_founder_agent'),
    templateKey: z.string().min(2).max(64),
  }),
  z.object({
    action: z.literal('set_scope_pause'),
    scopeKind: z.enum(['global', 'organization', 'agent', 'connection']),
    scopeRef: z.string().min(1).max(120),
    paused: z.boolean(),
    reason: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal('quarantine_expired_leases'),
  }),
  z.object({
    action: z.literal('update_global_budget'),
    monthlyCreditsLimit: z.number().int().min(0).max(500000),
    monthlyProviderRequestsLimit: z.number().int().min(0).max(500000),
    monthlyProviderTokensLimit: z.number().int().min(0).max(500000000),
    monthlyToolCallsLimit: z.number().int().min(0).max(500000),
    maxConcurrentTasks: z.number().int().min(1).max(20),
  }),
]);

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'overview.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const [platformAgents, customerFleetMeta, teamsRes, mcpRes, discToolsRes, pausedRes, obs, approvalsRes, budgetRes, fleetJobsRes] = await Promise.all([
    listWorkforceAgents({ domainScope: 'platform', organizationId: null, includeArchived: true }),
    // Privacy-minimized customer fleet metadata ONLY (zero private chats, prompts, or secrets!)
    supabaseAdmin
      .from('agents')
      .select('id, organization_id, role, lifecycle_state, autonomy_level, is_legacy_core_grandfathered, is_active, fleet_paused, updated_at')
      .eq('domain_scope', 'workspace')
      .order('updated_at', { ascending: false })
      .limit(100),
    supabaseAdmin.from('workforce_teams').select('id, domain_scope, organization_id, name, department_key, status, max_delegation_depth, created_at').limit(100),
    supabaseAdmin.from('workforce_mcp_servers').select('id, domain_scope, organization_id, endpoint_url, transport, server_name, health_status, status, last_negotiated_at').limit(50),
    supabaseAdmin.from('workforce_discovered_tools').select('id, mcp_server_id, domain_scope, tool_name, capability_id, assigned_risk_class, approval_state, injection_flagged').limit(100),
    supabaseAdmin.from('workforce_paused_scopes').select('id, domain_scope, scope_kind, scope_ref, reason, paused_at').is('resumed_at', null).limit(50),
    getWorkforceObservabilitySnapshot({ domainScope: 'platform', organizationId: null }),
    supabaseAdmin.from('autopilot_approvals').select('id, domain_scope, capability_id, risk_class, status, expires_at, created_at').order('created_at', { ascending: false }).limit(50),
    supabaseAdmin.from('workforce_budget_policies').select('*').limit(50),
    supabaseAdmin.from('receptionist_jobs').select('id, organization_id, target_id, status, attempts, fleet_trigger, fleet_outcome, created_at').eq('job_type', 'agent_execution').order('created_at', { ascending: false }).limit(50),
  ]);

  const integrationCatalog = PROVIDER_ADAPTER_CATALOG.map((spec) => ({
    providerKey: spec.providerKey,
    displayName: spec.displayName,
    tier: spec.tier,
    requiresExternalReview: spec.requiresExternalReview,
    readiness: resolveProviderReadinessState(spec),
  }));

  const divisionLinks = [
    { num: '01', name: 'Global Overview', href: '/command', workforceRole: 'Global activity, incidents & completed objectives' },
    { num: '02', name: 'Intelligence', href: '/command/intelligence-control', workforceRole: 'Provider routing, evals & grounding checks' },
    { num: '03', name: 'Vault', href: '/command/vault', workforceRole: 'Tier 1/2 key health (zero secret exposure)' },
    { num: '04', name: 'Website & CMS', href: '/command/website', workforceRole: 'Content Agent draft & scheduled publishing' },
    { num: '05', name: 'Commercial', href: '/command/commercial', workforceRole: 'Usage attribution & plan slot enforcement' },
    { num: '06', name: 'Customers', href: '/command/customers', workforceRole: 'Customer agent onboarding & fleet metadata' },
    { num: '07', name: 'Growth', href: '/command/growth', workforceRole: 'Research drafts (outbound sales PAUSED)' },
    { num: '08', name: 'Infrastructure', href: '/command/infrastructure', workforceRole: 'Durable queues, leases & recovery' },
    { num: '09', name: 'Integrations', href: '/command/integrations', workforceRole: 'MCP registry, OAuth health & revocation' },
    { num: '10', name: 'Configuration', href: '/command/platform-config', workforceRole: 'Templates, flags & rollout policies' },
    { num: '11', name: 'Governance', href: '/command/security', workforceRole: 'Permissions, incidents & emergency pause' },
    { num: '12', name: 'Executive Intelligence', href: '/command/executive', workforceRole: 'Founder workforce briefings & approvals' },
  ];

  return commandOk(
    {
      platformAgents,
      customerFleetMeta: customerFleetMeta.data || [],
      teams: teamsRes.data || [],
      mcpServers: mcpRes.data || [],
      discoveredTools: discToolsRes.data || [],
      pausedScopes: pausedRes.data || [],
      observability: obs,
      approvals: approvalsRes.data || [],
      budgetPolicies: budgetRes.data || [],
      durableFleetJobs: fleetJobsRes.data || [],
      integrationCatalog,
      founderTemplates: FOUNDER_INTERNAL_TEMPLATES,
      industryTemplates: INDUSTRY_TEAM_TEMPLATES,
      workflowTemplates: CROSS_APP_WORKFLOW_TEMPLATES,
      tier2SecretsStatus: listTier2RootSecrets(),
      divisionLinks,
      privacyNotice: 'Customer conversation contents, private prompts, and external OAuth tokens are excluded from platform visibility.',
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}

export async function POST(req: NextRequest) {
  const preAuth = await verifyCommandPermission(req, 'overview.read', { auditDenied: false });
  if (!preAuth.ok) return preAuth.res;

  const parsed = ActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return commandError(400, 'INVALID_PAYLOAD', parsed.error.issues[0]?.message || 'Invalid workforce command.', preAuth.actor.correlationId);
  }
  const body = parsed.data;

  if (body.action === 'create_founder_agent') {
    const auth = await verifyCommandPermission(req, 'ai.configure');
    if (!auth.ok) return auth.res;
    const tpl = FOUNDER_INTERNAL_TEMPLATES.find((t) => t.key === body.templateKey);
    if (!tpl) return commandError(404, 'TEMPLATE_NOT_FOUND', 'Unknown founder employee template.', auth.actor.correlationId);
    const res = await createWorkforceAgent({
      domainScope: 'platform',
      organizationId: null,
      actorUserId: auth.actor.userId,
      correlationId: auth.actor.correlationId,
      definition: {
        name: tpl.name,
        description: tpl.description,
        role: tpl.role,
        departmentKey: tpl.departmentKey,
        templateKey: tpl.key,
        instructions: `${tpl.description}\nResponsibilities: ${tpl.responsibilities}\nGuardrails: ${tpl.guardrails.join('; ')}`,
        responsibilities: tpl.responsibilities,
        permissions: tpl.permissions,
        allowedTools: tpl.allowedTools,
        prohibitedActions: tpl.prohibitedActions,
        autonomyLevel: Math.min(2, tpl.recommendedAutonomy) as 1 | 2,
        requireHumanApproval: true,
      },
    });
    if (!res.ok) return commandError(res.status, res.code, res.error, auth.actor.correlationId);
    return commandOk({ agent: res.agent }, { correlationId: auth.actor.correlationId });
  }

  if (body.action === 'set_scope_pause') {
    const auth = await verifyCommandPermission(req, 'security.suspend', { stepUpScope: 'security.suspend' });
    if (!auth.ok) return auth.res;
    const now = new Date().toISOString();
    if (body.paused) {
      await supabaseAdmin.from('workforce_paused_scopes').upsert(
        {
          domain_scope: body.scopeKind === 'global' ? 'platform' : 'workspace',
          organization_id: body.scopeKind === 'organization' ? body.scopeRef : null,
          scope_kind: body.scopeKind,
          scope_ref: body.scopeRef,
          reason: body.reason || 'Paused from Command Workforce Control Center',
          paused_by: auth.actor.userId,
          paused_at: now,
          resumed_at: null,
          resumed_by: null,
        },
        { onConflict: 'domain_scope,scope_kind,scope_ref' }
      );
    } else {
      await supabaseAdmin
        .from('workforce_paused_scopes')
        .update({ resumed_at: now, resumed_by: auth.actor.userId })
        .eq('scope_kind', body.scopeKind)
        .eq('scope_ref', body.scopeRef)
        .is('resumed_at', null);
    }
    await recordCommandAudit({
      actorUserId: auth.actor.userId,
      actorType: 'human',
      actorRoles: auth.actor.roles,
      action: `command.workforce.${body.paused ? 'pause' : 'resume'}.${body.scopeKind}`,
      targetType: 'workforce_paused_scope',
      targetId: body.scopeRef,
      outcome: 'succeeded',
      reason: body.reason ?? null,
      correlationId: auth.actor.correlationId,
    });
    return commandOk({ scopeKind: body.scopeKind, scopeRef: body.scopeRef, paused: body.paused }, { correlationId: auth.actor.correlationId });
  }

  if (body.action === 'quarantine_expired_leases') {
    const auth = await verifyCommandPermission(req, 'fleet.execute');
    if (!auth.ok) return auth.res;
    const { data } = await supabaseAdmin.rpc('quarantine_expired_external_leases');
    return commandOk({ result: data }, { correlationId: auth.actor.correlationId });
  }

  // update_global_budget
  const auth = await verifyCommandPermission(req, 'billing.execute', { stepUpScope: 'security.suspend' });
  if (!auth.ok) return auth.res;
  const { error } = await supabaseAdmin.from('workforce_budget_policies').upsert(
    {
      domain_scope: 'platform',
      organization_id: null,
      scope_level: 'global',
      scope_ref: 'global',
      monthly_credits_limit: body.monthlyCreditsLimit,
      monthly_provider_requests_limit: body.monthlyProviderRequestsLimit,
      monthly_provider_tokens_limit: body.monthlyProviderTokensLimit,
      monthly_tool_calls_limit: body.monthlyToolCallsLimit,
      max_concurrent_tasks: body.maxConcurrentTasks,
      updated_by: auth.actor.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'domain_scope,scope_level,scope_ref' }
  );
  if (error) return commandError(500, 'BUDGET_UPDATE_FAILED', error.message, auth.actor.correlationId);
  return commandOk({ updated: true }, { correlationId: auth.actor.correlationId });
}

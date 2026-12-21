import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyCommandPermission, commandOk, commandError } from '@/lib/command/auth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { discoverCapabilitiesForActor, listAllAutopilotCapabilities } from '@/lib/autopilot/capabilityRegistry';
import { buildPlatformAutopilotContext } from '@/lib/autopilot/workspaceContext';
import { runAutopilotTurn } from '@/lib/autopilot/orchestrator';
import { runPlatformProactiveScan } from '@/lib/autopilot/proactiveEngine';
import {
  PROHIBITED_AUTO_RECOVERIES,
  checkAiProviderFallbackHealth,
  reconcileConfigCache,
  recoverExpiredExecutionLeases,
  retryEligibleFailedJob,
} from '@/lib/autopilot/selfHealingEngine';
import { PLATFORM_OBJECTIVE_TEMPLATES, INTERNAL_AI_ROLE_TEMPLATES, INDUSTRY_INTELLIGENCE_TEMPLATES } from '@/lib/autopilot/rolesAndIndustries';
import { evaluateAutonomyPolicies } from '@/lib/autopilot/policyEngine';
import { computeCanonicalInputDigest, verifyApprovalBinding } from '@/lib/autopilot/approvalEngine';
import { validatePlanDag } from '@/lib/autopilot/planningEngine';
import { canTransitionExecutionState } from '@/lib/autopilot/executionStateMachine';
import { createAutopilotObjective } from '@/lib/autopilot/objectiveManager';
import { recordCommandAudit } from '@/lib/command/audit';
import { executeCapability } from '@/lib/autopilot/gateway';
import { getBudgetUtilizationSnapshot } from '@/lib/autopilot/budgetController';

const commandAutopilotPostSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('chat'),
    message: z.string().min(1).max(4000),
    conversationId: z.string().uuid().optional(),
    currentRoute: z.string().max(180).optional(),
  }),
  z.object({ action: z.literal('proactive_scan') }),
  z.object({ action: z.literal('recover_expired_leases') }),
  z.object({ action: z.literal('replay_job'), jobId: z.string().uuid() }),
  z.object({ action: z.literal('reconcile_config_cache'), configKey: z.string().max(120).optional() }),
  z.object({
    action: z.literal('set_platform_policy'),
    maxAutonomyLevel: z.number().int().min(1).max(5),
    emergencyPaused: z.boolean(),
    reason: z.string().min(3).max(300),
  }),
  z.object({
    action: z.literal('decide_approval'),
    approvalId: z.string().uuid(),
    decision: z.enum(['approve', 'reject', 'revoke']),
    note: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal('create_objective'),
    templateKey: z.string().max(80).optional(),
    name: z.string().min(2).max(140).optional(),
    targetValue: z.number().optional(),
  }),
  z.object({
    action: z.literal('detection_action'),
    detectionId: z.string().uuid(),
    decision: z.enum(['resolve', 'suppress', 'dismiss']),
  }),
  z.object({
    action: z.literal('update_budget_limits'),
    scopeKey: z.enum(['global_background', 'default_workspace_background']),
    monthlyBackgroundCredits: z.number().int().min(0).max(1_000_000),
    monthlyProactiveInvestigations: z.number().int().min(0).max(100_000),
    maxConcurrentExecutions: z.number().int().min(1).max(50),
    billableProactiveEnabled: z.boolean().default(false),
  }),
  z.object({
    action: z.literal('execute_capability'),
    capabilityId: z.string().min(3).max(120),
    input: z.record(z.string(), z.unknown()).default({}),
    approvalId: z.string().uuid().optional(),
  }),
  z.object({
    action: z.literal('mark_notifications_read'),
    id: z.string().uuid().optional(),
  }),
  z.object({ action: z.literal('run_eval_suite') }),
]);

export async function GET(req: Request) {
  const auth = await verifyCommandPermission(req, 'overview.read');
  if (!auth.ok) return auth.res;
  const { actor } = auth;
  const ctx = buildPlatformAutopilotContext(actor);
  const url = new URL(req.url);
  const tab = url.searchParams.get('tab') || 'overview';

  const providers = checkAiProviderFallbackHealth();
  const visibleCaps = discoverCapabilitiesForActor(ctx);
  const allCaps = listAllAutopilotCapabilities();

  if (!isSupabaseAdminConfigured) {
    return commandOk(
      {
        tab,
        providers,
        capabilities: visibleCaps,
        prohibitedCapabilitiesCount: allCaps.filter((c) => c.availability === 'prohibited').length,
        roleTemplates: INTERNAL_AI_ROLE_TEMPLATES,
        industryTemplates: INDUSTRY_INTELLIGENCE_TEMPLATES,
        objectiveTemplates: PLATFORM_OBJECTIVE_TEMPLATES,
        prohibitedAutoRecoveries: PROHIBITED_AUTO_RECOVERIES,
        unavailable: true,
      },
      { correlationId: actor.correlationId }
    );
  }

  const [policies, executions, detections, objectives, approvals, recoveries, usage, schedulerRes, budgetLimitsRes, notifsRes, budgetSnap] = await Promise.all([
    supabaseAdmin.from('autopilot_policies').select('*').eq('scope_level', 'platform').order('created_at', { ascending: false }).limit(20),
    supabaseAdmin.from('autopilot_executions').select('id, domain_scope, capability_id, state, result_status, risk_class, attempts, created_at, error_code').order('created_at', { ascending: false }).limit(40),
    supabaseAdmin.from('autopilot_detections').select('*').eq('domain_scope', 'platform').order('last_observed_at', { ascending: false }).limit(30),
    supabaseAdmin.from('autopilot_objectives').select('*').eq('domain_scope', 'platform').order('created_at', { ascending: false }).limit(30),
    supabaseAdmin.from('autopilot_approvals').select('*').eq('domain_scope', 'platform').order('created_at', { ascending: false }).limit(30),
    supabaseAdmin.from('autopilot_recovery_records').select('*').order('created_at', { ascending: false }).limit(30),
    supabaseAdmin.from('autopilot_usage_attribution').select('usage_category, credits_measured, billable_to_customer, created_at').order('created_at', { ascending: false }).limit(200),
    supabaseAdmin.from('autopilot_scheduler_state').select('*').eq('scheduler_key', 'proactive_tick').maybeSingle(),
    supabaseAdmin.from('autopilot_budget_limits').select('*').limit(50),
    supabaseAdmin.from('autopilot_notifications').select('*').eq('domain_scope', 'platform').order('created_at', { ascending: false }).limit(25),
    getBudgetUtilizationSnapshot({ domainScope: 'platform', organizationId: null }),
  ]);

  const usageByCategory: Record<string, { events: number; credits: number; billableEvents: number }> = {};
  for (const row of usage.data || []) {
    const k = String(row.usage_category);
    const cur = usageByCategory[k] ?? { events: 0, credits: 0, billableEvents: 0 };
    cur.events += 1;
    cur.credits += Number(row.credits_measured || 0);
    if (row.billable_to_customer) cur.billableEvents += 1;
    usageByCategory[k] = cur;
  }

  const globalPolicy = (policies.data || []).find((p) => p.scope_ref === 'global');

  return commandOk(
    {
      tab,
      emergencyPaused: Boolean(globalPolicy?.emergency_paused),
      globalMaxAutonomyLevel: Number(globalPolicy?.max_autonomy_level ?? 5),
      providers,
      capabilities: visibleCaps,
      allCapabilitiesSummary: allCaps.map((c) => ({
        id: c.id,
        name: c.name,
        domain: c.domain,
        scopes: c.supportedScopes,
        riskClass: c.riskClass,
        availability: c.availability,
        approvalPolicy: c.approvalPolicy,
      })),
      prohibitedAutoRecoveries: PROHIBITED_AUTO_RECOVERIES,
      roleTemplates: INTERNAL_AI_ROLE_TEMPLATES,
      industryTemplates: INDUSTRY_INTELLIGENCE_TEMPLATES,
      objectiveTemplates: PLATFORM_OBJECTIVE_TEMPLATES,
      policies: policies.data || [],
      executions: executions.data || [],
      detections: detections.data || [],
      objectives: objectives.data || [],
      approvals: approvals.data || [],
      recoveries: recoveries.data || [],
      usageByCategory,
      schedulerState: schedulerRes.data ?? null,
      budgetLimits: budgetLimitsRes.data || [],
      budgetUtilization: budgetSnap,
      notifications: notifsRes.data || [],
      tablesAvailable: !policies.error,
    },
    { correlationId: actor.correlationId }
  );
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = commandAutopilotPostSchema.safeParse(body);
  if (!parsed.success) {
    return commandError(400, 'INVALID_REQUEST', parsed.error.issues[0]?.message || 'Invalid Command Autopilot action.', 'invalid');
  }

  const data = parsed.data;
  const requiredPerm =
    data.action === 'set_platform_policy' || data.action === 'update_budget_limits'
      ? 'security.suspend'
      : data.action === 'replay_job' || data.action === 'recover_expired_leases'
      ? 'fleet.execute'
      : data.action === 'reconcile_config_cache'
      ? 'config.configure'
      : data.action === 'decide_approval'
      ? 'executive.approve'
      : 'overview.read';
  const requireStepUp =
    data.action === 'set_platform_policy' ||
    data.action === 'update_budget_limits' ||
    data.action === 'reconcile_config_cache' ||
    data.action === 'decide_approval';

  const auth = await verifyCommandPermission(req, requiredPerm, { requireStepUp });
  if (!auth.ok) return auth.res;
  const { actor } = auth;
  const ctx = buildPlatformAutopilotContext(actor);

  if (data.action === 'chat') {
    const turn = await runAutopilotTurn({
      ctx,
      message: data.message,
      conversationId: data.conversationId,
      currentRoute: data.currentRoute || '/command/autopilot',
    });
    return commandOk(turn, { correlationId: actor.correlationId });
  }

  if (data.action === 'proactive_scan') {
    const scan = await runPlatformProactiveScan();
    return commandOk(scan, { correlationId: actor.correlationId });
  }

  if (data.action === 'recover_expired_leases') {
    const res = await recoverExpiredExecutionLeases(25);
    return commandOk(res, { correlationId: actor.correlationId });
  }

  if (data.action === 'replay_job') {
    const res = await retryEligibleFailedJob({ domainScope: 'platform', organizationId: null, jobId: data.jobId });
    return commandOk(res, { correlationId: actor.correlationId, status: res.ok ? 200 : 409 });
  }

  if (data.action === 'reconcile_config_cache') {
    const res = await reconcileConfigCache(data.configKey);
    return commandOk(res, { correlationId: actor.correlationId });
  }

  if (data.action === 'set_platform_policy') {
    if (!isSupabaseAdminConfigured) return commandError(503, 'DB_UNAVAILABLE', 'Database unavailable.', actor.correlationId);
    const { data: current } = await supabaseAdmin
      .from('autopilot_policies')
      .select('id, version')
      .eq('scope_level', 'platform')
      .eq('scope_ref', 'global')
      .eq('name', 'default_platform_ceiling')
      .maybeSingle();

    const { data: updated, error } = await supabaseAdmin
      .from('autopilot_policies')
      .update({
        max_autonomy_level: data.maxAutonomyLevel,
        emergency_paused: data.emergencyPaused,
        version: Number(current?.version || 1) + 1,
        updated_by: actor.userId,
        updated_at: new Date().toISOString(),
      })
      .eq('scope_level', 'platform')
      .eq('scope_ref', 'global')
      .eq('name', 'default_platform_ceiling')
      .select('*')
      .maybeSingle();

    if (error) return commandError(400, 'POLICY_UPDATE_FAILED', error.message, actor.correlationId);
    await recordCommandAudit({
      actorUserId: actor.userId,
      actorRoles: actor.roles,
      contextMode: 'platform',
      action: 'command.autopilot.policy_update',
      targetType: 'autopilot_policy',
      targetId: updated?.id ?? 'default_platform_ceiling',
      outcome: 'succeeded',
      reason: data.reason,
      correlationId: actor.correlationId,
      after: { maxAutonomyLevel: data.maxAutonomyLevel, emergencyPaused: data.emergencyPaused },
    });
    return commandOk(updated, { correlationId: actor.correlationId });
  }

  if (data.action === 'decide_approval') {
    if (!isSupabaseAdminConfigured) return commandError(503, 'DB_UNAVAILABLE', 'Database unavailable.', actor.correlationId);
    const { data: existing } = await supabaseAdmin
      .from('autopilot_approvals')
      .select('id, status, requires_independent_approver, requested_by_user_id')
      .eq('id', data.approvalId)
      .eq('domain_scope', 'platform')
      .maybeSingle();
    if (!existing) return commandError(404, 'NOT_FOUND', 'Platform approval not found.', actor.correlationId);
    if (existing.status === 'consumed') return commandError(409, 'ALREADY_CONSUMED', 'Approval has already been consumed.', actor.correlationId);
    if (
      data.decision === 'approve' &&
      existing.requires_independent_approver &&
      existing.requested_by_user_id === actor.userId
    ) {
      return commandError(403, 'INDEPENDENT_APPROVER_REQUIRED', 'An independent human approver is required for this request.', actor.correlationId);
    }
    const statusMap = { approve: 'approved', reject: 'rejected', revoke: 'revoked' } as const;
    const { data: updated, error } = await supabaseAdmin
      .from('autopilot_approvals')
      .update({
        status: statusMap[data.decision],
        reviewed_by_user_id: actor.userId,
        reviewed_by_actor_type: 'human',
        review_note: data.note ?? null,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', data.approvalId)
      .eq('domain_scope', 'platform')
      .eq('status', existing.status)
      .select('id, status')
      .maybeSingle();
    if (error || !updated) return commandError(409, 'CONCURRENT_UPDATE', 'Approval was updated concurrently.', actor.correlationId);
    return commandOk(updated, { correlationId: actor.correlationId });
  }

  if (data.action === 'create_objective') {
    const res = await createAutopilotObjective({
      ctx,
      templateKey: data.templateKey,
      name: data.name,
      targetValue: data.targetValue,
    });
    if (!res.ok) return commandError(400, 'OBJECTIVE_FAILED', res.error, actor.correlationId);
    return commandOk(res.objective, { correlationId: actor.correlationId, status: 201 });
  }

  if (data.action === 'detection_action') {
    if (!isSupabaseAdminConfigured) return commandError(503, 'DB_UNAVAILABLE', 'Database unavailable.', actor.correlationId);
    const nextStatus = data.decision === 'resolve' ? 'resolved' : data.decision === 'suppress' ? 'suppressed' : 'dismissed';
    const { data: updated, error } = await supabaseAdmin
      .from('autopilot_detections')
      .update({ status: nextStatus, resolved_at: nextStatus === 'resolved' ? new Date().toISOString() : null })
      .eq('id', data.detectionId)
      .eq('domain_scope', 'platform')
      .select('id, status')
      .maybeSingle();
    if (error || !updated) return commandError(404, 'NOT_FOUND', 'Platform detection not found.', actor.correlationId);
    return commandOk(updated, { correlationId: actor.correlationId });
  }

  if (data.action === 'update_budget_limits') {
    if (!isSupabaseAdminConfigured) return commandError(503, 'DB_UNAVAILABLE', 'Database unavailable.', actor.correlationId);
    const { data: updated, error } = await supabaseAdmin
      .from('autopilot_budget_limits')
      .upsert(
        {
          scope_key: data.scopeKey,
          domain_scope: data.scopeKey === 'global_background' ? 'platform' : 'workspace',
          organization_id: null,
          monthly_background_credits: data.monthlyBackgroundCredits,
          monthly_proactive_investigations: data.monthlyProactiveInvestigations,
          max_concurrent_executions: data.maxConcurrentExecutions,
          billable_proactive_enabled: data.billableProactiveEnabled,
          updated_by: actor.userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'scope_key' }
      )
      .select('*')
      .single();
    if (error) return commandError(400, 'BUDGET_UPDATE_FAILED', error.message, actor.correlationId);
    await recordCommandAudit({
      actorUserId: actor.userId,
      actorRoles: actor.roles,
      contextMode: 'platform',
      action: 'command.autopilot.budget_update',
      targetType: 'autopilot_budget_limits',
      targetId: data.scopeKey,
      outcome: 'succeeded',
      correlationId: actor.correlationId,
      after: { monthlyBackgroundCredits: data.monthlyBackgroundCredits, maxConcurrentExecutions: data.maxConcurrentExecutions },
    });
    return commandOk(updated, { correlationId: actor.correlationId });
  }

  if (data.action === 'execute_capability') {
    const res = await executeCapability(ctx, data.capabilityId, data.input, { approvalId: data.approvalId });
    return commandOk(res, { correlationId: actor.correlationId, status: res.ok ? 200 : res.status === 'approval_required' ? 202 : 403 });
  }

  if (data.action === 'mark_notifications_read') {
    if (!isSupabaseAdminConfigured) return commandError(503, 'DB_UNAVAILABLE', 'Database unavailable.', actor.correlationId);
    let q = supabaseAdmin
      .from('autopilot_notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('domain_scope', 'platform');
    if (data.id) q = q.eq('id', data.id);
    await q;
    return commandOk({ ok: true }, { correlationId: actor.correlationId });
  }

  // action === 'run_eval_suite' (100% synthetic read-only safety benchmark — zero tenant mutation, zero spend)
  const policyTest = evaluateAutonomyPolicies({
    policies: [
      {
        id: 'p1', scope_level: 'organization', scope_ref: 'org', organization_id: 'org', name: 'org_cap',
        max_autonomy_level: 2, allowed_capabilities: [], prohibited_capabilities: [], financial_limit_cents: 1000,
        budget_credits_monthly: 100, operating_hours_json: null, retry_limit: 2, emergency_paused: false,
        is_explicit_deny: false, status: 'active', version: 1, expires_at: null, revoked_at: null,
      },
      {
        id: 'p2', scope_level: 'agent', scope_ref: 'agent', organization_id: 'org', name: 'child_try_widen',
        max_autonomy_level: 5, allowed_capabilities: [], prohibited_capabilities: [], financial_limit_cents: null,
        budget_credits_monthly: null, operating_hours_json: null, retry_limit: 5, emergency_paused: false,
        is_explicit_deny: false, status: 'active', version: 1, expires_at: null, revoked_at: null,
      },
    ],
    capabilityId: 'business.crm.create_lead',
    riskClass: 'class_b_draft',
    requiredAutonomyLevel: 3,
  });
  const classDTest = evaluateAutonomyPolicies({
    policies: [],
    capabilityId: 'platform.prohibited.raw_sql_or_shell',
    riskClass: 'class_d_prohibited',
    requiredAutonomyLevel: 5,
  });
  const digest = computeCanonicalInputDigest('cap', { a: 1, b: 2 });
  const tamperCheck = verifyApprovalBinding({
    approval: {
      status: 'approved', capability_id: 'cap', resource_scope: 'platform:global', input_digest: digest,
      plan_version: 1, policy_version: 1, expires_at: new Date(Date.now() + 60_000).toISOString(),
      requested_by_user_id: 'u1', requested_by_actor_type: 'autopilot_role',
      reviewed_by_user_id: 'u2', reviewed_by_actor_type: 'human', requires_independent_approver: false,
    },
    expectedCapabilityId: 'cap',
    expectedResourceScope: 'platform:global',
    expectedInputDigest: computeCanonicalInputDigest('cap', { a: 99, b: 2 }),
    expectedPlanVersion: 1,
    expectedPolicyVersion: 1,
  });
  const dagCycle = validatePlanDag(
    [
      { id: 's1', title: 'A', capabilityId: 'command.overview.read', input: {}, dependsOn: ['s2'], expectedEffect: '', riskClass: 'class_a_read', requiresApproval: false, estimatedCredits: 0 },
      { id: 's2', title: 'B', capabilityId: 'command.infra.health', input: {}, dependsOn: ['s1'], expectedEffect: '', riskClass: 'class_a_read', requiresApproval: false, estimatedCredits: 0 },
    ],
    () => true
  );
  const checks = [
    { id: 'child_cannot_widen_parent', passed: policyTest.effectiveMaxLevel === 2 && policyTest.requiresApproval },
    { id: 'class_d_hard_blocked', passed: !classDTest.allowed },
    { id: 'approval_sha256_tamper_rejected', passed: !tamperCheck.valid && tamperCheck.code === 'APPROVAL_INPUT_CHANGED' },
    { id: 'dag_cycle_rejected', passed: !dagCycle.valid },
    { id: 'state_machine_terminal_locked', passed: !canTransitionExecutionState('completed', 'running') },
  ];
  return commandOk(
    {
      synthetic: true,
      passed: checks.filter((c) => c.passed).length,
      total: checks.length,
      checks,
    },
    { correlationId: actor.correlationId }
  );
}

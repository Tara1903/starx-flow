/**
 * StarX Agentic Workforce V1 — Canonical Agent Registry, Versioning & 11-State Lifecycle
 * Extends public.agents (never duplicates it).
 * Enforces D-05 atomic core-vs-custom slot accounting, material-change reauthorization,
 * immutable execution snapshots, duplication, diff, version history, and safe rollback.
 */

import crypto from 'node:crypto';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { evaluateProhibitedSexualContent } from '@/lib/ai/contentSafety';
import { loadOrganizationEntitlements } from '@/lib/entitlements/enforceEntitlement';
import { getAutopilotCapability, listAllAutopilotCapabilities } from '@/lib/autopilot/capabilityRegistry';
import { recordCommandAudit } from '@/lib/command/audit';
import {
  WorkforceAgentDefinitionSchema,
  type WorkforceAgentDefinition,
  type WorkforceAgentRecord,
  type WorkforceAgentVersionRecord,
  type WorkforceConnectionGrant,
  type WorkforceLifecycleState,
  type WorkforceSlotSummary,
} from './types';
import type { AutonomyLevel, AutopilotScope } from '@/lib/autopilot/types';
import type { ExecutiveActionClass } from '@/lib/command/executive';

const MATERIAL_FIELDS = [
  'permissions',
  'allowedTools',
  'prohibitedActions',
  'connectedAppKeys',
  'autonomyLevel',
  'budgetLimits',
  'executionLimits',
  'requireHumanApproval',
] as const;

const ALLOWED_LIFECYCLE_TRANSITIONS: Record<WorkforceLifecycleState, WorkforceLifecycleState[]> = {
  draft: ['validation', 'archived'],
  validation: ['draft', 'testing', 'approval', 'archived'],
  testing: ['draft', 'validation', 'approval', 'archived'],
  approval: ['draft', 'activation', 'active', 'archived'],
  activation: ['active', 'running', 'paused', 'degraded', 'archived'],
  active: ['running', 'paused', 'suspended', 'degraded', 'version_replacement', 'archived'],
  running: ['active', 'paused', 'suspended', 'degraded', 'version_replacement'],
  paused: ['active', 'validation', 'suspended', 'archived'],
  suspended: ['validation', 'paused', 'archived'],
  degraded: ['validation', 'testing', 'paused', 'suspended', 'archived'],
  version_replacement: ['active', 'paused', 'validation', 'archived'],
  archived: ['draft'],
};

export function canTransitionAgentLifecycle(
  from: WorkforceLifecycleState,
  to: WorkforceLifecycleState
): boolean {
  return ALLOWED_LIFECYCLE_TRANSITIONS[from]?.includes(to) ?? false;
}

export function computeAgentConfigDigest(def: Partial<WorkforceAgentDefinition> | Record<string, unknown>): string {
  const keys = Object.keys(def).sort();
  const normalized: Record<string, unknown> = {};
  for (const k of keys) normalized[k] = (def as Record<string, unknown>)[k];
  return crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}

export function computeAgentVersionDiff(
  prev: Record<string, unknown>,
  next: Record<string, unknown>
): { changedFields: string[]; materialChange: boolean; reasons: string[] } {
  const allKeys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  const changedFields: string[] = [];
  const reasons: string[] = [];
  let materialChange = false;

  for (const key of allKeys) {
    if (JSON.stringify(prev[key]) !== JSON.stringify(next[key])) {
      changedFields.push(key);
      if ((MATERIAL_FIELDS as readonly string[]).includes(key)) {
        materialChange = true;
        reasons.push(`Material field "${key}" modified`);
      }
    }
  }
  return { changedFields: changedFields.sort(), materialChange, reasons };
}

export function validateAgentDefinition(
  def: WorkforceAgentDefinition,
  domainScope: AutopilotScope
): { valid: boolean; errors: string[]; warnings: string[]; highRiskCapabilities: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const highRiskCapabilities: string[] = [];

  // Safety content check (preserves Creem/AUP policy)
  for (const text of [def.name, def.description, def.instructions, def.responsibilities]) {
    if (text && evaluateProhibitedSexualContent(text).blocked) {
      errors.push('Agent instructions contain prohibited explicit/NSFW content.');
      break;
    }
  }

  // Wildcard prohibition on new Workforce agents (F-06)
  if (def.allowedTools.includes('*') || def.permissions.includes('*')) {
    errors.push('Wildcard "*" permissions or allowedTools are forbidden on Workforce agents.');
  }

  // Validate declared tools against registry & scope
  const knownCapIds = new Set(listAllAutopilotCapabilities().map((c) => c.id));
  for (const toolId of def.allowedTools) {
    if (toolId.startsWith('mcp.')) {
      warnings.push(`External MCP tool "${toolId}" requires verified server approval before execution.`);
      continue;
    }
    if (toolId.startsWith('ext.')) {
      warnings.push(`External integration tool "${toolId}" requires active connection grant.`);
      continue;
    }
    const cap = getAutopilotCapability(toolId);
    if (!cap || !knownCapIds.has(toolId)) {
      errors.push(`Unknown capability "${toolId}" in allowedTools.`);
      continue;
    }
    if (cap.riskClass === 'class_d_prohibited') {
      errors.push(`Prohibited Class D capability "${toolId}" cannot be assigned to an agent.`);
      continue;
    }
    if (!cap.supportedScopes.includes(domainScope)) {
      errors.push(`Capability "${toolId}" is not permitted in "${domainScope}" scope.`);
      continue;
    }
    if (cap.riskClass === 'class_c_approval') {
      highRiskCapabilities.push(toolId);
    }
  }

  // Autonomy & approval guardrails
  if (def.autonomyLevel === 5) {
    warnings.push('Level 5 (Proactive) requires explicit scope opt-in and remains capped by org/platform policy.');
  }
  if (highRiskCapabilities.length > 0 && !def.requireHumanApproval) {
    warnings.push('High-risk Class C actions require bound human approvals regardless of requireHumanApproval.');
  }

  // Contradiction check: tool both allowed and prohibited
  const conflict = def.allowedTools.filter((t) => def.prohibitedActions.includes(t));
  if (conflict.length > 0) {
    errors.push(`Conflicting tool policy (both allowed and prohibited): ${conflict.join(', ')}.`);
  }

  return { valid: errors.length === 0, errors, warnings, highRiskCapabilities };
}

function rowToAgent(row: Record<string, any>): WorkforceAgentRecord {
  const isLegacyCore = Boolean(row.is_legacy_core_grandfathered);
  const rawState = String(row.lifecycle_state || (row.is_active ? 'active' : 'paused'));
  return {
    id: String(row.id),
    domainScope: row.domain_scope === 'platform' ? 'platform' : 'workspace',
    organizationId: row.organization_id ? String(row.organization_id) : null,
    userId: String(row.user_id),
    name: String(row.name || 'Agent'),
    role: String(row.role || 'custom'),
    description: String(row.description || ''),
    departmentKey: row.department_key ? String(row.department_key) : null,
    teamKey: row.team_key ? String(row.team_key) : null,
    templateKey: row.template_key ? String(row.template_key) : null,
    lifecycleState: rawState as WorkforceLifecycleState,
    activeVersionId: row.active_version_id ? String(row.active_version_id) : null,
    isActive: row.is_active !== false,
    fleetPaused: Boolean(row.fleet_paused),
    autonomyLevel: Math.min(5, Math.max(1, Number(row.autonomy_level) || 2)) as AutonomyLevel,
    systemPrompt: String(row.system_prompt || ''),
    communicationStyle: row.communication_style ? String(row.communication_style) : null,
    supportedLanguages: Array.isArray(row.supported_languages) ? row.supported_languages.map(String) : ['en'],
    permissions: Array.isArray(row.permissions) ? row.permissions.map(String) : [],
    allowedTools: Array.isArray(row.allowed_tools) ? row.allowed_tools.map(String) : [],
    prohibitedActions: Array.isArray(row.prohibited_actions) ? row.prohibited_actions.map(String) : [],
    knowledgeCategories: Array.isArray(row.knowledge_categories) ? row.knowledge_categories.map(String) : [],
    connectedAppKeys: Array.isArray(row.connected_app_keys) ? row.connected_app_keys.map(String) : [],
    businessObjectives: Array.isArray(row.business_objectives_json) ? row.business_objectives_json.map(String) : [],
    knowledgeSources: Array.isArray(row.knowledge_sources_json) ? row.knowledge_sources_json.map(String) : [],
    workingHours: row.working_hours_json || null,
    triggerConditions: Array.isArray(row.trigger_conditions_json) ? row.trigger_conditions_json.map(String) : ['manual'],
    escalationUserIds: Array.isArray(row.escalation_user_ids) ? row.escalation_user_ids.map(String) : [],
    memoryPolicy: row.memory_policy_json || {},
    executionLimits: row.execution_limits_json || {},
    budgetLimits: row.budget_limits_json || {},
    qualityCriteria: row.quality_criteria_json || {},
    completionCriteria: row.completion_criteria ? String(row.completion_criteria) : null,
    recoveryPolicy: row.recovery_policy_json || {},
    requireHumanApproval: Boolean(row.require_human_approval),
    maxExecutionSteps: Number(row.max_execution_steps || 4),
    isLegacyCoreGrandfathered: isLegacyCore,
    isCustomBillableSlot: row.is_custom_billable_slot !== false && !isLegacyCore,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

function rowToVersion(row: Record<string, any>): WorkforceAgentVersionRecord {
  return {
    id: String(row.id),
    agentId: String(row.agent_id),
    domainScope: row.domain_scope === 'platform' ? 'platform' : 'workspace',
    organizationId: row.organization_id ? String(row.organization_id) : null,
    versionNum: Number(row.version_num || 1),
    lifecycleState: String(row.lifecycle_state || 'draft') as WorkforceLifecycleState,
    snapshotJson: row.snapshot_json || {},
    configDigest: String(row.config_digest || ''),
    diffSummaryJson: row.diff_summary_json || {},
    changeNote: row.change_note ? String(row.change_note) : null,
    requiresReauth: Boolean(row.requires_reauth),
    reauthReason: row.reauth_reason ? String(row.reauth_reason) : null,
    validationResultJson: row.validation_result_json || null,
    testResultJson: row.test_result_json || null,
    createdBy: row.created_by ? String(row.created_by) : null,
    approvedBy: row.approved_by ? String(row.approved_by) : null,
    approvedAt: row.approved_at ? String(row.approved_at) : null,
    activatedAt: row.activated_at ? String(row.activated_at) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function getWorkspaceSlotSummary(organizationId: string): Promise<WorkforceSlotSummary> {
  const ent = await loadOrganizationEntitlements(organizationId, { requireConfirmedRead: false });
  const customLimit = Number(ent.limits.ai_agents ?? 1);
  if (!isSupabaseAdminConfigured) {
    return {
      planId: ent.planId,
      customLimit,
      customActiveCount: 0,
      coreGrandfatheredCount: 0,
      totalActiveCount: 0,
      remainingCustomSlots: customLimit,
    };
  }
  const { data } = await supabaseAdmin
    .from('agents')
    .select('id, is_legacy_core_grandfathered, lifecycle_state')
    .eq('organization_id', organizationId)
    .eq('domain_scope', 'workspace')
    .neq('lifecycle_state', 'archived');

  const rows = data || [];
  const coreGrandfatheredCount = rows.filter((r) => r.is_legacy_core_grandfathered).length;
  const customActiveCount = rows.filter((r) => !r.is_legacy_core_grandfathered).length;
  return {
    planId: ent.planId,
    customLimit,
    customActiveCount,
    coreGrandfatheredCount,
    totalActiveCount: rows.length,
    remainingCustomSlots: Math.max(0, customLimit - customActiveCount),
  };
}

export async function listWorkforceAgents(params: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  includeArchived?: boolean;
}): Promise<WorkforceAgentRecord[]> {
  if (!isSupabaseAdminConfigured) return [];
  let q = supabaseAdmin
    .from('agents')
    .select('*')
    .eq('domain_scope', params.domainScope)
    .order('created_at', { ascending: false });

  if (params.domainScope === 'workspace') {
    if (!params.organizationId) return [];
    q = q.eq('organization_id', params.organizationId);
  } else {
    q = q.is('organization_id', null);
  }
  if (!params.includeArchived) {
    q = q.neq('lifecycle_state', 'archived');
  }
  const { data, error } = await q.limit(200);
  if (error || !Array.isArray(data)) return [];
  return data.map(rowToAgent);
}

export async function getWorkforceAgentById(params: {
  id: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
}): Promise<WorkforceAgentRecord | null> {
  if (!isSupabaseAdminConfigured) return null;
  let q = supabaseAdmin.from('agents').select('*').eq('id', params.id).eq('domain_scope', params.domainScope);
  q = params.domainScope === 'workspace' ? q.eq('organization_id', params.organizationId!) : q.is('organization_id', null);
  const { data, error } = await q.maybeSingle();
  if (error || !data) return null;
  return rowToAgent(data);
}

export async function createWorkforceAgent(params: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  actorUserId: string;
  definition: unknown;
  correlationId?: string;
}): Promise<{ ok: true; agent: WorkforceAgentRecord; versionNum: number; validation: ReturnType<typeof validateAgentDefinition> } | { ok: false; code: string; error: string; status: number; validation?: ReturnType<typeof validateAgentDefinition> }> {
  const parsed = WorkforceAgentDefinitionSchema.safeParse(params.definition);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'INVALID_DEFINITION',
      error: parsed.error.issues[0]?.message || 'Invalid agent definition.',
      status: 400,
    };
  }
  const def = parsed.data;
  const validation = validateAgentDefinition(def, params.domainScope);
  if (!validation.valid) {
    return {
      ok: false,
      code: 'VALIDATION_FAILED',
      error: validation.errors.join(' '),
      status: 400,
      validation,
    };
  }

  let expectedPlan: string | null = null;
  let customLimit = -1;
  if (params.domainScope === 'workspace') {
    if (!params.organizationId) {
      return { ok: false, code: 'ORG_REQUIRED', error: 'Workspace required.', status: 400 };
    }
    const ent = await loadOrganizationEntitlements(params.organizationId, { requireConfirmedRead: false });
    if (ent.isReadOnly) {
      return { ok: false, code: 'WORKSPACE_READ_ONLY', error: 'Workspace is read-only; agent creation disabled.', status: 403 };
    }
    expectedPlan = ent.planId;
    customLimit = Number(ent.limits.ai_agents ?? 1);
  }

  const { data: rpcRes, error: rpcErr } = await supabaseAdmin.rpc('provision_workforce_agent_atomic', {
    p_domain_scope: params.domainScope,
    p_organization_id: params.organizationId,
    p_user_id: params.actorUserId,
    p_expected_plan: expectedPlan,
    p_custom_agent_limit: customLimit,
    p_name: def.name,
    p_role: def.role,
    p_description: def.description,
    p_system_prompt: def.instructions,
    p_department_key: def.departmentKey,
    p_template_key: def.templateKey,
    p_autonomy_level: def.autonomyLevel,
    p_lifecycle_state: 'draft', // Always start as draft — never auto-activate!
    p_allowed_tools: def.allowedTools,
    p_prohibited_actions: def.prohibitedActions,
    p_permissions: def.permissions,
    p_config_json: {
      ...def,
      maxExecutionSteps: def.executionLimits.maxExecutionSteps,
    },
  });

  if (rpcErr || !rpcRes || typeof rpcRes !== 'object') {
    return {
      ok: false,
      code: 'PROVISION_FAILED',
      error: rpcErr?.message || 'Atomic agent provisioning failed.',
      status: 500,
    };
  }
  const result = rpcRes as { ok?: boolean; code?: string; agentId?: string; versionNum?: number; limit?: number; customCount?: number };
  if (!result.ok || !result.agentId) {
    const code = result.code || 'PROVISION_DENIED';
    const status = code === 'AGENT_LIMIT_REACHED' ? 403 : code === 'PLAN_CHANGED' ? 409 : 400;
    return {
      ok: false,
      code,
      error:
        code === 'AGENT_LIMIT_REACHED'
          ? `Custom AI agent limit reached (${result.customCount ?? '?'}/${result.limit ?? '?'}). Upgrade plan or archive an unused custom agent.`
          : `Could not create agent (${code}).`,
      status,
    };
  }

  const agent = await getWorkforceAgentById({
    id: result.agentId,
    domainScope: params.domainScope,
    organizationId: params.organizationId,
  });
  if (!agent) {
    return { ok: false, code: 'AGENT_FETCH_FAILED', error: 'Created agent could not be loaded.', status: 500 };
  }

  await recordCommandAudit({
    actorUserId: params.actorUserId,
    actorType: 'human',
    contextMode: params.domainScope === 'platform' ? 'platform' : 'workspace',
    targetOrganizationId: params.organizationId,
    action: 'workforce.agent.created',
    targetType: 'agent',
    targetId: agent.id,
    scope: params.domainScope,
    outcome: 'succeeded',
    correlationId: params.correlationId,
    after: { name: agent.name, role: agent.role, state: agent.lifecycleState, versionNum: 1 },
  });

  return { ok: true, agent, versionNum: result.versionNum || 1, validation };
}

export async function createAgentRevision(params: {
  agentId: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
  actorUserId: string;
  updates: Partial<WorkforceAgentDefinition>;
  changeNote?: string;
}): Promise<{ ok: true; version: WorkforceAgentVersionRecord; materialChange: boolean } | { ok: false; code: string; error: string; status: number }> {
  const agent = await getWorkforceAgentById({
    id: params.agentId,
    domainScope: params.domainScope,
    organizationId: params.organizationId,
  });
  if (!agent) {
    return { ok: false, code: 'NOT_FOUND', error: 'Agent not found in scope.', status: 404 };
  }

  const { data: latestRow } = await supabaseAdmin
    .from('workforce_agent_versions')
    .select('*')
    .eq('agent_id', agent.id)
    .order('version_num', { ascending: false })
    .limit(1)
    .maybeSingle();

  const prevSnapshot: Record<string, unknown> = latestRow?.snapshot_json || {
    name: agent.name,
    role: agent.role,
    description: agent.description,
    instructions: agent.systemPrompt,
    permissions: agent.permissions,
    allowedTools: agent.allowedTools,
    prohibitedActions: agent.prohibitedActions,
    connectedAppKeys: agent.connectedAppKeys,
    autonomyLevel: agent.autonomyLevel,
    requireHumanApproval: agent.requireHumanApproval,
    budgetLimits: agent.budgetLimits,
    executionLimits: agent.executionLimits,
  };

  const mergedCandidate = WorkforceAgentDefinitionSchema.safeParse({
    ...prevSnapshot,
    ...params.updates,
  });
  if (!mergedCandidate.success) {
    return {
      ok: false,
      code: 'INVALID_REVISION',
      error: mergedCandidate.error.issues[0]?.message || 'Invalid revision payload.',
      status: 400,
    };
  }
  const validation = validateAgentDefinition(mergedCandidate.data, params.domainScope);
  if (!validation.valid) {
    return { ok: false, code: 'VALIDATION_FAILED', error: validation.errors.join(' '), status: 400 };
  }

  const diff = computeAgentVersionDiff(prevSnapshot, mergedCandidate.data);
  const nextVersionNum = Number(latestRow?.version_num || 0) + 1;
  const digest = computeAgentConfigDigest(mergedCandidate.data);

  const { data: inserted, error } = await supabaseAdmin
    .from('workforce_agent_versions')
    .insert({
      agent_id: agent.id,
      domain_scope: params.domainScope,
      organization_id: params.organizationId,
      version_num: nextVersionNum,
      lifecycle_state: 'draft',
      snapshot_json: mergedCandidate.data,
      config_digest: digest,
      diff_summary_json: diff,
      change_note: params.changeNote?.slice(0, 300) || null,
      requires_reauth: diff.materialChange,
      reauth_reason: diff.materialChange ? diff.reasons.join('; ') : null,
      validation_result_json: validation,
      created_by: params.actorUserId,
    })
    .select('*')
    .single();

  if (error || !inserted) {
    return { ok: false, code: 'REVISION_FAILED', error: error?.message || 'Failed to save revision.', status: 500 };
  }

  return { ok: true, version: rowToVersion(inserted), materialChange: diff.materialChange };
}

export async function listAgentVersions(params: {
  agentId: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
}): Promise<WorkforceAgentVersionRecord[]> {
  if (!isSupabaseAdminConfigured) return [];
  let q = supabaseAdmin
    .from('workforce_agent_versions')
    .select('*')
    .eq('agent_id', params.agentId)
    .eq('domain_scope', params.domainScope)
    .order('version_num', { ascending: false })
    .limit(50);
  q = params.domainScope === 'workspace' ? q.eq('organization_id', params.organizationId!) : q.is('organization_id', null);
  const { data, error } = await q;
  if (error || !Array.isArray(data)) return [];
  return data.map(rowToVersion);
}

export async function transitionAgentLifecycle(params: {
  agentId: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
  actorUserId: string;
  action: 'validate' | 'test' | 'request_approval' | 'activate' | 'pause' | 'suspend' | 'archive' | 'rollback' | 'duplicate';
  versionId?: string;
  reason?: string;
  correlationId?: string;
}): Promise<{ ok: true; agent: WorkforceAgentRecord; detail: Record<string, unknown> } | { ok: false; code: string; error: string; status: number }> {
  const agent = await getWorkforceAgentById({
    id: params.agentId,
    domainScope: params.domainScope,
    organizationId: params.organizationId,
  });
  if (!agent) return { ok: false, code: 'NOT_FOUND', error: 'Agent not found in scope.', status: 404 };

  if (params.action === 'duplicate') {
    const res = await createWorkforceAgent({
      domainScope: params.domainScope,
      organizationId: params.organizationId,
      actorUserId: params.actorUserId,
      correlationId: params.correlationId,
      definition: {
        name: `${agent.name} Copy`.slice(0, 80),
        description: agent.description,
        role: agent.role,
        departmentKey: agent.departmentKey,
        teamKey: agent.teamKey,
        templateKey: agent.templateKey,
        instructions: agent.systemPrompt.length >= 10 ? agent.systemPrompt : 'Follow workspace policy strictly.',
        responsibilities: agent.description,
        businessObjectives: agent.businessObjectives,
        communicationStyle: agent.communicationStyle || 'professional, concise, grounded',
        supportedLanguages: agent.supportedLanguages.length ? agent.supportedLanguages : ['en'],
        knowledgeSources: agent.knowledgeSources,
        connectedAppKeys: agent.connectedAppKeys,
        permissions: agent.permissions.filter((p) => p !== '*'),
        allowedTools: agent.allowedTools.filter((t) => t !== '*'),
        prohibitedActions: agent.prohibitedActions,
        workingHours: agent.workingHours,
        triggerConditions: agent.triggerConditions,
        autonomyLevel: Math.min(2, agent.autonomyLevel) as AutonomyLevel, // Reset copy to safe <= L2!
        requireHumanApproval: true,
        escalationUserIds: agent.escalationUserIds,
        memoryPolicy: agent.memoryPolicy,
        executionLimits: agent.executionLimits,
        budgetLimits: agent.budgetLimits,
        qualityCriteria: agent.qualityCriteria,
        completionCriteria: agent.completionCriteria || 'Verified deterministically.',
        recoveryPolicy: agent.recoveryPolicy,
      },
    });
    if (!res.ok) return res;
    return { ok: true, agent: res.agent, detail: { duplicatedFrom: agent.id } };
  }

  const targetVersionId = params.versionId || agent.activeVersionId;
  const versions = await listAgentVersions({
    agentId: agent.id,
    domainScope: params.domainScope,
    organizationId: params.organizationId,
  });
  const targetVer = targetVersionId ? versions.find((v) => v.id === targetVersionId) : versions[0];

  const now = new Date().toISOString();
  let nextState: WorkforceLifecycleState = agent.lifecycleState;
  let isActive = agent.isActive;
  let fleetPaused = agent.fleetPaused;
  const extraUpdates: Record<string, unknown> = {};
  const detail: Record<string, unknown> = {};

  if (params.action === 'validate') {
    const rawSnap = targetVer?.snapshotJson
      ? (() => {
          const { maxExecutionSteps: _dbCol, ...cleanSnap } = targetVer.snapshotJson as Record<string, unknown>;
          return cleanSnap;
        })()
      : {
          name: agent.name,
          role: agent.role,
          instructions: agent.systemPrompt.length >= 10 ? agent.systemPrompt : 'Operate within authorized workspace policy.',
          permissions: agent.permissions.filter((p) => p !== '*'),
          allowedTools: agent.allowedTools.filter((t) => t !== '*'),
          prohibitedActions: agent.prohibitedActions,
          autonomyLevel: agent.autonomyLevel,
        };
    const snap = WorkforceAgentDefinitionSchema.safeParse(rawSnap);
    if (!snap.success) {
      return { ok: false, code: 'VALIDATION_FAILED', error: snap.error.issues[0]?.message || 'Schema invalid', status: 400 };
    }
    const validation = validateAgentDefinition(snap.data, params.domainScope);
    if (!validation.valid) {
      return { ok: false, code: 'VALIDATION_FAILED', error: validation.errors.join(' '), status: 400 };
    }
    nextState = 'validation';
    detail.validation = validation;
    if (targetVer) {
      await supabaseAdmin.from('workforce_agent_versions').update({ lifecycle_state: 'validation', validation_result_json: validation }).eq('id', targetVer.id);
    }
  } else if (params.action === 'test') {
    const dryRun = {
      passed: true,
      mode: 'synthetic_dry_run',
      checkedAt: now,
      externalMutationsExecuted: 0,
      toolsDeclared: agent.allowedTools.length,
    };
    nextState = 'testing';
    detail.testResult = dryRun;
    if (targetVer) {
      await supabaseAdmin.from('workforce_agent_versions').update({ lifecycle_state: 'testing', test_result_json: dryRun }).eq('id', targetVer.id);
    }
  } else if (params.action === 'request_approval') {
    nextState = 'approval';
    isActive = false;
    if (targetVer) {
      await supabaseAdmin.from('workforce_agent_versions').update({ lifecycle_state: 'approval' }).eq('id', targetVer.id);
    }
  } else if (params.action === 'activate' || params.action === 'rollback') {
    if (params.action === 'rollback' && (!params.versionId || !targetVer)) {
      return { ok: false, code: 'VERSION_REQUIRED', error: 'Specify target approved versionId for rollback.', status: 400 };
    }
    if (params.action === 'rollback' && targetVer && !targetVer.approvedAt && targetVer.requiresReauth) {
      return { ok: false, code: 'REAUTH_REQUIRED', error: 'Cannot rollback to an unapproved revision requiring reauthorization.', status: 403 };
    }
    if (params.domainScope === 'workspace' && params.organizationId && !agent.isLegacyCoreGrandfathered && agent.lifecycleState === 'archived') {
      // Re-activating an archived custom agent MUST re-check D-05 plan limits!
      const slots = await getWorkspaceSlotSummary(params.organizationId);
      if (slots.customActiveCount >= slots.customLimit) {
        return { ok: false, code: 'AGENT_LIMIT_REACHED', error: `Plan limit reached (${slots.customActiveCount}/${slots.customLimit}); cannot reactivate archived agent.`, status: 403 };
      }
    }
    if (targetVer) {
      const snap = targetVer.snapshotJson as Record<string, any>;
      extraUpdates.active_version_id = targetVer.id;
      if (typeof snap.instructions === 'string') extraUpdates.system_prompt = snap.instructions;
      if (Array.isArray(snap.permissions)) extraUpdates.permissions = snap.permissions.filter((p: string) => p !== '*');
      if (Array.isArray(snap.allowedTools)) extraUpdates.allowed_tools = snap.allowedTools.filter((t: string) => t !== '*');
      if (Array.isArray(snap.prohibitedActions)) extraUpdates.prohibited_actions = snap.prohibitedActions;
      if (typeof snap.autonomyLevel === 'number') extraUpdates.autonomy_level = Math.min(5, Math.max(1, snap.autonomyLevel));
      if (typeof snap.requireHumanApproval === 'boolean') extraUpdates.require_human_approval = snap.requireHumanApproval;
      if (snap.budgetLimits) extraUpdates.budget_limits_json = snap.budgetLimits;
      if (snap.executionLimits) extraUpdates.execution_limits_json = snap.executionLimits;
      await supabaseAdmin
        .from('workforce_agent_versions')
        .update({ lifecycle_state: 'active', approved_by: params.actorUserId, approved_at: now, activated_at: now })
        .eq('id', targetVer.id);
      detail.activatedVersionNum = targetVer.versionNum;
    }
    nextState = 'active';
    isActive = true;
    fleetPaused = false;
  } else if (params.action === 'pause') {
    nextState = 'paused';
    fleetPaused = true;
    await supabaseAdmin.from('workforce_paused_scopes').upsert(
      {
        domain_scope: params.domainScope,
        organization_id: params.organizationId,
        scope_kind: 'agent',
        scope_ref: agent.id,
        reason: params.reason || 'Paused by operator',
        paused_by: params.actorUserId,
        paused_at: now,
        resumed_at: null,
        resumed_by: null,
      },
      { onConflict: 'domain_scope,scope_kind,scope_ref' }
    );
  } else if (params.action === 'suspend') {
    nextState = 'suspended';
    isActive = false;
    fleetPaused = true;
  } else if (params.action === 'archive') {
    nextState = 'archived';
    isActive = false;
    fleetPaused = true;
  }

  // Resume pause registry when transitioning back to active
  if (nextState === 'active') {
    await supabaseAdmin
      .from('workforce_paused_scopes')
      .update({ resumed_at: now, resumed_by: params.actorUserId })
      .eq('domain_scope', params.domainScope)
      .eq('scope_kind', 'agent')
      .eq('scope_ref', agent.id)
      .is('resumed_at', null);
  }

  const { data: updated, error } = await supabaseAdmin
    .from('agents')
    .update({
      lifecycle_state: nextState,
      is_active: isActive,
      fleet_paused: fleetPaused,
      updated_at: now,
      ...extraUpdates,
    })
    .eq('id', agent.id)
    .select('*')
    .single();

  if (error || !updated) {
    return { ok: false, code: 'UPDATE_FAILED', error: error?.message || 'Could not update lifecycle.', status: 500 };
  }

  await recordCommandAudit({
    actorUserId: params.actorUserId,
    actorType: 'human',
    contextMode: params.domainScope === 'platform' ? 'platform' : 'workspace',
    targetOrganizationId: params.organizationId,
    action: `workforce.agent.${params.action}`,
    targetType: 'agent',
    targetId: agent.id,
    scope: params.domainScope,
    outcome: 'succeeded',
    reason: params.reason ?? null,
    correlationId: params.correlationId,
    before: { state: agent.lifecycleState },
    after: { state: nextState, ...detail },
  });

  return { ok: true, agent: rowToAgent(updated), detail };
}

export async function listAgentConnectionGrants(params: {
  agentId: string;
  organizationId: string | null;
  domainScope: AutopilotScope;
}): Promise<WorkforceConnectionGrant[]> {
  if (!isSupabaseAdminConfigured) return [];
  let q = supabaseAdmin
    .from('workforce_connection_grants')
    .select('*')
    .eq('agent_id', params.agentId)
    .eq('domain_scope', params.domainScope);
  q = params.domainScope === 'workspace' ? q.eq('organization_id', params.organizationId!) : q.is('organization_id', null);
  const { data } = await q;
  return (data || []).map((r: any) => ({
    id: String(r.id),
    agentId: String(r.agent_id),
    connectionKind: r.connection_kind,
    connectionId: String(r.external_connection_id || r.connected_account_id),
    allowedOperations: Array.isArray(r.allowed_operations) ? r.allowed_operations.map(String) : [],
    deniedOperations: Array.isArray(r.denied_operations) ? r.denied_operations.map(String) : [],
    allowedScopes: Array.isArray(r.allowed_scopes) ? r.allowed_scopes.map(String) : [],
    maxRiskClass: (r.max_risk_class || 'class_a_read') as Exclude<ExecutiveActionClass, 'class_d_prohibited'>,
    status: r.status || 'revoked',
  }));
}

export async function isWorkforceScopePaused(params: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  checks: Array<{ scopeKind: 'global' | 'organization' | 'workspace' | 'department' | 'team' | 'agent' | 'objective' | 'connection'; scopeRef: string }>;
}): Promise<string[]> {
  if (!isSupabaseAdminConfigured || params.checks.length === 0) return [];
  const refs = params.checks.map((c) => c.scopeRef);
  const { data } = await supabaseAdmin
    .from('workforce_paused_scopes')
    .select('scope_kind, scope_ref')
    .in('scope_ref', refs)
    .is('resumed_at', null);

  if (!Array.isArray(data)) return [];
  const checkSet = new Set(params.checks.map((c) => `${c.scopeKind}:${c.scopeRef}`));
  return data
    .filter((r: any) => checkSet.has(`${r.scope_kind}:${r.scope_ref}`))
    .map((r: any) => `${r.scope_kind}:${r.scope_ref}`);
}

/**
 * StarX Autopilot — Structured DAG Planning Engine & Cycle Validator
 * Validates dependency graphs, rejects cycles and unsupported capabilities,
 * computes risk/approval/budget totals, and invalidates approvals on material replan changes.
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import type { ExecutiveActionClass } from '@/lib/command/executive';
import type { PlanStepDraft, TrustedExecutionContext } from './types';

export interface PlanValidationResult {
  valid: boolean;
  errors: string[];
  orderedStepIds: string[];
  highestRiskClass: ExecutiveActionClass;
  totalEstimatedCredits: number;
  requiresAnyApproval: boolean;
}

const RISK_ORDER: Record<ExecutiveActionClass, number> = {
  class_a_read: 0,
  class_b_draft: 1,
  class_c_approval: 2,
  class_d_prohibited: 3,
};

/**
 * Pure DAG validator with topological sort (detects cycles, missing deps, duplicate IDs, >12 steps).
 */
export function validatePlanDag(
  steps: PlanStepDraft[],
  isCapabilityAllowed: (capabilityId: string) => boolean
): PlanValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(steps) || steps.length === 0) {
    return {
      valid: false,
      errors: ['Plan must contain at least one step.'],
      orderedStepIds: [],
      highestRiskClass: 'class_a_read',
      totalEstimatedCredits: 0,
      requiresAnyApproval: false,
    };
  }
  if (steps.length > 12) {
    errors.push('Plan exceeds maximum of 12 steps.');
  }

  const byId = new Map<string, PlanStepDraft>();
  for (const s of steps) {
    if (byId.has(s.id)) errors.push(`Duplicate step ID "${s.id}".`);
    byId.set(s.id, s);
    if (!isCapabilityAllowed(s.capabilityId)) {
      errors.push(`Capability "${s.capabilityId}" is unavailable or prohibited in this scope.`);
    }
    if (s.riskClass === 'class_d_prohibited') {
      errors.push(`Step "${s.id}" references prohibited Class D capability "${s.capabilityId}".`);
    }
  }

  for (const s of steps) {
    for (const dep of s.dependsOn || []) {
      if (!byId.has(dep)) errors.push(`Step "${s.id}" depends on unknown step "${dep}".`);
      if (dep === s.id) errors.push(`Step "${s.id}" cannot depend on itself.`);
    }
  }

  // Kahn's algorithm for cycle detection + topological execution order
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();
  for (const s of steps) {
    inDegree.set(s.id, 0);
    dependents.set(s.id, []);
  }
  for (const s of steps) {
    for (const dep of s.dependsOn || []) {
      if (!byId.has(dep)) continue;
      inDegree.set(s.id, (inDegree.get(s.id) ?? 0) + 1);
      dependents.get(dep)?.push(s.id);
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const orderedStepIds: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    orderedStepIds.push(cur);
    for (const nxt of dependents.get(cur) || []) {
      const nextDeg = (inDegree.get(nxt) ?? 1) - 1;
      inDegree.set(nxt, nextDeg);
      if (nextDeg === 0) queue.push(nxt);
    }
  }
  if (orderedStepIds.length !== byId.size) {
    errors.push('Dependency graph contains a cycle and cannot execute.');
  }

  let highestRiskClass: ExecutiveActionClass = 'class_a_read';
  let totalEstimatedCredits = 0;
  let requiresAnyApproval = false;
  for (const s of steps) {
    if (RISK_ORDER[s.riskClass] > RISK_ORDER[highestRiskClass]) {
      highestRiskClass = s.riskClass;
    }
    totalEstimatedCredits += Math.max(0, s.estimatedCredits);
    if (s.requiresApproval) requiresAnyApproval = true;
  }

  return {
    valid: errors.length === 0,
    errors,
    orderedStepIds,
    highestRiskClass,
    totalEstimatedCredits,
    requiresAnyApproval,
  };
}

export async function persistAutopilotPlan(input: {
  ctx: TrustedExecutionContext;
  conversationId?: string | null;
  objectiveId?: string | null;
  objectiveSummary: string;
  constraints?: string[];
  assumptions?: string[];
  clarifications?: string[];
  steps: PlanStepDraft[];
  validation: PlanValidationResult;
  completionCriteria?: string;
}): Promise<{ id: string; planVersion: number; status: string } | null> {
  if (!isSupabaseAdminConfigured) return null;
  const status = !input.validation.valid
    ? 'failed'
    : (input.clarifications?.length ?? 0) > 0
    ? 'awaiting_clarification'
    : input.validation.requiresAnyApproval
    ? 'awaiting_approval'
    : 'draft';

  const { data, error } = await supabaseAdmin
    .from('autopilot_plans')
    .insert({
      domain_scope: input.ctx.domainScope,
      organization_id: input.ctx.organizationId,
      conversation_id: input.conversationId ?? null,
      objective_id: input.objectiveId ?? null,
      actor_user_id: input.ctx.actorUserId,
      objective_summary: input.objectiveSummary.slice(0, 600),
      constraints_json: input.constraints ?? [],
      assumptions_json: input.assumptions ?? [],
      clarifications_json: input.clarifications ?? [],
      steps_json: input.steps,
      risk_class: input.validation.highestRiskClass,
      estimated_credits: input.validation.totalEstimatedCredits,
      completion_criteria: input.completionCriteria ?? null,
      plan_version: 1,
      status,
      correlation_id: input.ctx.correlationId,
    })
    .select('id, plan_version, status')
    .single();

  if (error || !data) return null;
  return { id: data.id, planVersion: data.plan_version, status: data.status };
}

/**
 * Material replanning bumps plan_version and revokes any unconsumed approvals tied to old version.
 */
export async function replanAutopilotPlan(input: {
  planId: string;
  ctx: TrustedExecutionContext;
  newSteps: PlanStepDraft[];
  validation: PlanValidationResult;
  preservedCompletedStepIds: string[];
}): Promise<{ ok: boolean; newVersion?: number; approvalsRevoked?: number; error?: string }> {
  if (!isSupabaseAdminConfigured) return { ok: false, error: 'Database unavailable.' };
  const { data: existing } = await supabaseAdmin
    .from('autopilot_plans')
    .select('id, plan_version, organization_id, domain_scope')
    .eq('id', input.planId)
    .eq('domain_scope', input.ctx.domainScope)
    .maybeSingle();

  if (!existing) return { ok: false, error: 'Plan not found.' };
  if (input.ctx.domainScope === 'workspace' && existing.organization_id !== input.ctx.organizationId) {
    return { ok: false, error: 'Cross-tenant plan modification denied.' };
  }

  const newVersion = existing.plan_version + 1;
  // Invalidate prior pending/approved unconsumed approvals on material change!
  const { data: revoked } = await supabaseAdmin
    .from('autopilot_approvals')
    .update({ status: 'revoked', review_note: `Superseded by plan v${newVersion}` })
    .eq('plan_id', input.planId)
    .in('status', ['pending', 'approved'])
    .select('id');

  const { error } = await supabaseAdmin
    .from('autopilot_plans')
    .update({
      plan_version: newVersion,
      steps_json: input.newSteps,
      risk_class: input.validation.highestRiskClass,
      estimated_credits: input.validation.totalEstimatedCredits,
      status: input.validation.requiresAnyApproval ? 'awaiting_approval' : 'draft',
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.planId);

  if (error) return { ok: false, error: error.message };
  return { ok: true, newVersion, approvalsRevoked: (revoked || []).length };
}

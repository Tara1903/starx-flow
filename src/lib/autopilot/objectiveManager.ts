/**
 * StarX Autopilot — Persistent Objective Manager (Level 5 Goal Tracking)
 * Supports natural-language goals and all 15 customer + 11 platform templates.
 * Writes objective observations with explicit data completeness (0..1) and evaluates deadlines/targets.
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { CUSTOMER_OBJECTIVE_TEMPLATES, PLATFORM_OBJECTIVE_TEMPLATES } from './rolesAndIndustries';
import type { AutopilotScope, AutonomyLevel, ObjectiveStatus, TrustedExecutionContext } from './types';

export interface CreateObjectiveInput {
  ctx: TrustedExecutionContext;
  templateKey?: string;
  name?: string;
  naturalGoal?: string;
  metricKey?: string;
  targetValue?: number;
  unit?: string;
  direction?: 'increase' | 'decrease' | 'maintain';
  monitoringIntervalMinutes?: number;
  autonomyLevel?: AutonomyLevel;
  budgetCredits?: number;
  executionLimit?: number;
  deadlineAt?: string | null;
}

export function findObjectiveTemplate(scope: AutopilotScope, templateKey: string) {
  const list = scope === 'platform' ? PLATFORM_OBJECTIVE_TEMPLATES : CUSTOMER_OBJECTIVE_TEMPLATES;
  return list.find((t) => t.key === templateKey);
}

/**
 * Pure objective evaluation transition calculator (unit-testable).
 */
export function evaluateObjectiveStatus(input: {
  direction: 'increase' | 'decrease' | 'maintain';
  targetValue: number;
  currentValue: number | null;
  deadlineAt: string | null;
  currentStatus: ObjectiveStatus;
  nowMs?: number;
}): ObjectiveStatus {
  const nowMs = input.nowMs ?? Date.now();
  if (input.currentStatus === 'paused' || input.currentStatus === 'cancelled') return input.currentStatus;
  if (input.deadlineAt && Date.parse(input.deadlineAt) <= nowMs) {
    if (input.currentValue !== null) {
      const met =
        input.direction === 'decrease'
          ? input.currentValue <= input.targetValue
          : input.direction === 'increase'
          ? input.currentValue >= input.targetValue
          : Math.abs(input.currentValue - input.targetValue) <= 0.01;
      if (met) return 'achieved';
    }
    return 'expired';
  }
  if (input.currentValue === null) return 'monitoring';
  if (input.direction === 'decrease') {
    if (input.currentValue <= input.targetValue) return 'achieved';
    return input.currentValue > Math.max(1, input.targetValue * 1.5) ? 'at_risk' : 'monitoring';
  }
  if (input.direction === 'increase') {
    if (input.currentValue >= input.targetValue) return 'achieved';
    return input.currentValue < input.targetValue * 0.5 ? 'at_risk' : 'monitoring';
  }
  return Math.abs(input.currentValue - input.targetValue) <= Math.max(1, input.targetValue * 0.1)
    ? 'achieved'
    : 'at_risk';
}

export async function createAutopilotObjective(input: CreateObjectiveInput) {
  if (!isSupabaseAdminConfigured) return { ok: false as const, error: 'Database unavailable.' };
  const tpl = input.templateKey ? findObjectiveTemplate(input.ctx.domainScope, input.templateKey) : undefined;
  const name = (input.name || tpl?.name || '').trim();
  const naturalGoal = (input.naturalGoal || tpl?.naturalGoal || name).trim();
  const metricKey = (input.metricKey || tpl?.metricKey || 'custom_metric').trim();
  if (name.length < 2) return { ok: false as const, error: 'Objective name is required (min 2 chars).' };

  // Safe ceiling: never silently activate Level 4/5 without explicit opt-in capped at 2 by default unless requested
  const requestedAutonomy = input.autonomyLevel ?? (tpl?.recommendedAutonomy ? Math.min(tpl.recommendedAutonomy, 3) : 2);
  const clampedAutonomy = Math.min(5, Math.max(1, requestedAutonomy)) as AutonomyLevel;

  const { data, error } = await supabaseAdmin
    .from('autopilot_objectives')
    .insert({
      domain_scope: input.ctx.domainScope,
      organization_id: input.ctx.organizationId,
      owner_user_id: input.ctx.actorUserId,
      template_key: tpl?.key ?? input.templateKey ?? null,
      name: name.slice(0, 140),
      natural_goal: naturalGoal.slice(0, 2000),
      metric_key: metricKey.slice(0, 80),
      target_value: input.targetValue ?? tpl?.defaultTarget ?? 0,
      unit: (input.unit || tpl?.unit || 'count').slice(0, 32),
      direction: input.direction || tpl?.direction || 'decrease',
      monitoring_interval_minutes: Math.min(10080, Math.max(15, input.monitoringIntervalMinutes ?? tpl?.monitoringIntervalMinutes ?? 120)),
      allowed_capabilities: tpl?.allowedCapabilities ?? [],
      autonomy_level: clampedAutonomy,
      budget_credits: Math.max(0, input.budgetCredits ?? 50),
      execution_limit: Math.max(0, input.executionLimit ?? 20),
      status: 'active',
      deadline_at: input.deadlineAt ?? null,
    })
    .select('*')
    .single();

  if (error || !data) return { ok: false as const, error: error?.message || 'Could not create objective.' };
  return { ok: true as const, objective: data };
}

export async function recordObjectiveObservation(input: {
  objectiveId: string;
  observedValue: number | null;
  dataCompleteness: number;
  evidence: Record<string, unknown>;
  sourceRef?: string;
}) {
  if (!isSupabaseAdminConfigured) return { ok: false as const, error: 'Database unavailable.' };
  const { data: obj } = await supabaseAdmin
    .from('autopilot_objectives')
    .select('id, direction, target_value, deadline_at, status')
    .eq('id', input.objectiveId)
    .maybeSingle();
  if (!obj) return { ok: false as const, error: 'Objective not found.' };

  const nextStatus = evaluateObjectiveStatus({
    direction: obj.direction,
    targetValue: Number(obj.target_value),
    currentValue: input.observedValue,
    deadlineAt: obj.deadline_at,
    currentStatus: obj.status as ObjectiveStatus,
  });

  const nowIso = new Date().toISOString();
  await supabaseAdmin.from('autopilot_objective_observations').insert({
    objective_id: obj.id,
    observed_value: input.observedValue,
    data_completeness: Math.min(1, Math.max(0, input.dataCompleteness)),
    status_snapshot: nextStatus,
    evidence_json: input.evidence,
    source_ref: input.sourceRef ?? 'autopilot_monitor',
    observed_at: nowIso,
  });

  await supabaseAdmin
    .from('autopilot_objectives')
    .update({
      current_value: input.observedValue,
      status: nextStatus,
      last_evaluated_at: nowIso,
      achieved_at: nextStatus === 'achieved' ? nowIso : null,
      updated_at: nowIso,
    })
    .eq('id', obj.id);

  return { ok: true as const, status: nextStatus, observedValue: input.observedValue };
}

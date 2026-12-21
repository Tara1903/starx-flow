/**
 * StarX Autopilot — Hierarchical 5-Level Autonomy & Policy Engine
 * Enforces:
 *   1. More permissive child policy NEVER overrides a restrictive parent ceiling.
 *   2. Explicit denials ALWAYS take precedence across all 9 hierarchy levels.
 *   3. Safe Level 2 (Copilot) default for new customer organizations.
 *   4. Emergency pause blocks mutations across affected scope while allowing Class A reads.
 *   5. Operating hours, financial caps, expiration, and revocation enforced server-side.
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  POLICY_HIERARCHY_ORDER,
  type AutonomyLevel,
  type PolicyHierarchyLevel,
  type TrustedExecutionContext,
} from './types';

export interface AutopilotPolicyRow {
  id: string;
  scope_level: PolicyHierarchyLevel;
  scope_ref: string;
  organization_id: string | null;
  name: string;
  max_autonomy_level: AutonomyLevel;
  allowed_capabilities: string[];
  prohibited_capabilities: string[];
  financial_limit_cents: number | null;
  budget_credits_monthly: number | null;
  operating_hours_json: { timezone?: string; startHour?: number; endHour?: number; days?: number[] } | null;
  retry_limit: number;
  emergency_paused: boolean;
  is_explicit_deny: boolean;
  status: 'draft' | 'active' | 'paused' | 'revoked' | 'expired';
  version: number;
  expires_at: string | null;
  revoked_at: string | null;
}

export interface EffectiveAutonomyDecision {
  allowed: boolean;
  effectiveMaxLevel: AutonomyLevel;
  requiresApproval: boolean;
  emergencyPaused: boolean;
  retryLimit: number;
  financialLimitCents: number | null;
  policyVersion: number;
  reason: string;
  appliedPolicies: string[];
}

export function isWithinOperatingHours(
  hours: AutopilotPolicyRow['operating_hours_json'],
  now = new Date()
): boolean {
  if (!hours || typeof hours.startHour !== 'number' || typeof hours.endHour !== 'number') return true;
  const tz = hours.timezone || 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: 'numeric',
      hour12: false,
      weekday: 'short',
    }).formatToParts(now);
    const hourVal = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
    const weekdayStr = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
    const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const dayVal = dayMap[weekdayStr] ?? 1;
    if (Array.isArray(hours.days) && hours.days.length > 0 && !hours.days.includes(dayVal)) {
      return false;
    }
    if (hours.startHour <= hours.endHour) {
      return hourVal >= hours.startHour && hourVal < hours.endHour;
    }
    return hourVal >= hours.startHour || hourVal < hours.endHour;
  } catch {
    return true;
  }
}

/**
 * Pure deterministic policy evaluation (unit-testable with zero DB mocks).
 */
export function evaluateAutonomyPolicies(input: {
  policies: AutopilotPolicyRow[];
  capabilityId: string;
  riskClass: 'class_a_read' | 'class_b_draft' | 'class_c_approval' | 'class_d_prohibited';
  requiredAutonomyLevel: AutonomyLevel;
  estimatedCostCents?: number;
  now?: Date;
  defaultOrgLevel?: AutonomyLevel;
}): EffectiveAutonomyDecision {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const isRead = input.riskClass === 'class_a_read';

  // Class D is unconditionally forbidden regardless of any policy
  if (input.riskClass === 'class_d_prohibited') {
    return {
      allowed: false,
      effectiveMaxLevel: 1,
      requiresApproval: false,
      emergencyPaused: false,
      retryLimit: 0,
      financialLimitCents: 0,
      policyVersion: 1,
      reason: 'Class D prohibited capability can never be authorized.',
      appliedPolicies: ['class_d_hard_block'],
    };
  }

  // Filter active, non-expired, non-revoked policies sorted from platform -> action
  const rank = new Map<PolicyHierarchyLevel, number>(POLICY_HIERARCHY_ORDER.map((l, i) => [l, i]));
  const active = input.policies
    .filter((p) => {
      if (p.status !== 'active') return false;
      if (p.revoked_at) return false;
      if (p.expires_at && Date.parse(p.expires_at) <= nowMs) return false;
      return true;
    })
    .sort((a, b) => (rank.get(a.scope_level) ?? 0) - (rank.get(b.scope_level) ?? 0));

  let effectiveMax: AutonomyLevel = input.defaultOrgLevel ?? 2; // Safe Level 2 Copilot default!
  let retryLimit = 3;
  let financialLimitCents: number | null = null;
  let policyVersion = 1;
  let emergencyPaused = false;
  const appliedPolicies: string[] = [];

  for (const p of active) {
    appliedPolicies.push(`${p.scope_level}:${p.name}@v${p.version}`);
    policyVersion = Math.max(policyVersion, p.version);

    // 1. Explicit deny always wins across entire hierarchy
    if (p.is_explicit_deny || p.prohibited_capabilities.includes(input.capabilityId) || p.prohibited_capabilities.includes('*')) {
      return {
        allowed: false,
        effectiveMaxLevel: 1,
        requiresApproval: false,
        emergencyPaused: p.emergency_paused,
        retryLimit: 0,
        financialLimitCents: 0,
        policyVersion,
        reason: `Explicitly denied by ${p.scope_level} policy "${p.name}".`,
        appliedPolicies,
      };
    }

    // 2. Emergency pause blocks non-read execution immediately
    if (p.emergency_paused && !isRead) {
      emergencyPaused = true;
      return {
        allowed: false,
        effectiveMaxLevel: 1,
        requiresApproval: false,
        emergencyPaused: true,
        retryLimit: 0,
        financialLimitCents: 0,
        policyVersion,
        reason: `Emergency pause active on ${p.scope_level} policy "${p.name}".`,
        appliedPolicies,
      };
    }

    // 3. Restrictive parent ceiling: take MINIMUM (never allow child to widen parent!)
    effectiveMax = Math.min(effectiveMax, p.max_autonomy_level) as AutonomyLevel;
    retryLimit = Math.min(retryLimit, p.retry_limit);
    if (p.financial_limit_cents !== null) {
      financialLimitCents =
        financialLimitCents === null ? p.financial_limit_cents : Math.min(financialLimitCents, p.financial_limit_cents);
    }

    // 4. Optional allowlist restriction when populated
    if (p.allowed_capabilities.length > 0 && !p.allowed_capabilities.includes('*') && !p.allowed_capabilities.includes(input.capabilityId)) {
      if (!isRead) {
        return {
          allowed: false,
          effectiveMaxLevel: effectiveMax,
          requiresApproval: true,
          emergencyPaused: false,
          retryLimit,
          financialLimitCents,
          policyVersion,
          reason: `Capability "${input.capabilityId}" is outside allowed list for ${p.scope_level} policy "${p.name}".`,
          appliedPolicies,
        };
      }
    }

    // 5. Operating hours check for mutations
    if (!isRead && !isWithinOperatingHours(p.operating_hours_json, now)) {
      return {
        allowed: false,
        effectiveMaxLevel: effectiveMax,
        requiresApproval: true,
        emergencyPaused: false,
        retryLimit,
        financialLimitCents,
        policyVersion,
        reason: `Outside permitted operating hours defined by ${p.scope_level} policy "${p.name}".`,
        appliedPolicies,
      };
    }
  }

  // 6. Financial limit enforcement
  if (
    financialLimitCents !== null &&
    typeof input.estimatedCostCents === 'number' &&
    input.estimatedCostCents > financialLimitCents
  ) {
    return {
      allowed: false,
      effectiveMaxLevel: effectiveMax,
      requiresApproval: true,
      emergencyPaused: false,
      retryLimit,
      financialLimitCents,
      policyVersion,
      reason: `Estimated amount (${input.estimatedCostCents}¢) exceeds policy limit (${financialLimitCents}¢); approval required.`,
      appliedPolicies,
    };
  }

  // 7. Autonomy level check: Level 1/2 cannot mutate without approval; Level 3+ requires approval when risk/threshold demands
  if (!isRead && effectiveMax < input.requiredAutonomyLevel) {
    return {
      allowed: effectiveMax >= 2,
      effectiveMaxLevel: effectiveMax,
      requiresApproval: true,
      emergencyPaused,
      retryLimit,
      financialLimitCents,
      policyVersion,
      reason: `Effective autonomy (Level ${effectiveMax}) is below required Level ${input.requiredAutonomyLevel} for "${input.capabilityId}".`,
      appliedPolicies,
    };
  }

  const requiresApproval = input.riskClass === 'class_c_approval' || (effectiveMax === 3 && !isRead);
  return {
    allowed: true,
    effectiveMaxLevel: effectiveMax,
    requiresApproval,
    emergencyPaused: false,
    retryLimit,
    financialLimitCents,
    policyVersion,
    reason: requiresApproval
      ? `Permitted at Level ${effectiveMax} with mandatory approval gate.`
      : `Permitted autonomously at Level ${effectiveMax}.`,
    appliedPolicies,
  };
}

/**
 * Loads applicable hierarchical policies from Supabase and evaluates effective autonomy.
 */
export async function resolveEffectiveAutonomy(
  ctx: TrustedExecutionContext,
  capabilityId: string,
  riskClass: 'class_a_read' | 'class_b_draft' | 'class_c_approval' | 'class_d_prohibited',
  requiredAutonomyLevel: AutonomyLevel,
  estimatedCostCents?: number
): Promise<EffectiveAutonomyDecision> {
  if (!isSupabaseAdminConfigured) {
    return evaluateAutonomyPolicies({
      policies: [],
      capabilityId,
      riskClass,
      requiredAutonomyLevel,
      estimatedCostCents,
      defaultOrgLevel: ctx.domainScope === 'platform' && ctx.isPlatformAdmin ? 3 : 2,
    });
  }

  try {
    let query = supabaseAdmin
      .from('autopilot_policies')
      .select('*')
      .eq('status', 'active')
      .limit(40);

    if (ctx.organizationId) {
      query = query.or(`scope_level.eq.platform,organization_id.eq.${ctx.organizationId}`);
    } else {
      query = query.eq('scope_level', 'platform');
    }

    const { data, error } = await query;
    if (error) {
      // Fail closed for mutations when policy store is unreachable
      return {
        allowed: riskClass === 'class_a_read',
        effectiveMaxLevel: 1,
        requiresApproval: true,
        emergencyPaused: false,
        retryLimit: 0,
        financialLimitCents: 0,
        policyVersion: 0,
        reason: 'Policy store unavailable; mutations fail closed.',
        appliedPolicies: ['fail_closed'],
      };
    }

    const rows = (data || []) as AutopilotPolicyRow[];
    const hasOrgPolicy = Boolean(
      ctx.organizationId &&
        rows.some(
          (p) =>
            (p.scope_level === 'organization' || p.scope_level === 'workspace') &&
            p.organization_id === ctx.organizationId
        )
    );
    // Apply only policies matching the active platform ceiling, org, role, or objective.
    // `new_organization_default` supplies the safe Level 2 default only until an org explicitly opts in.
    const scoped = rows.filter((p) => {
      if (p.scope_level === 'platform') {
        if (p.scope_ref === 'new_organization_default') {
          return ctx.domainScope === 'workspace' && !hasOrgPolicy;
        }
        return p.scope_ref === 'global';
      }
      if (p.scope_level === 'organization' || p.scope_level === 'workspace') {
        return p.organization_id === ctx.organizationId;
      }
      if (p.scope_level === 'department') {
        return (
          Boolean(ctx.departmentId && p.scope_ref === ctx.departmentId) &&
          (ctx.domainScope === 'platform' || p.organization_id === ctx.organizationId)
        );
      }
      if (p.scope_level === 'role') {
        return (
          Boolean(ctx.agentRoleKey && p.scope_ref === ctx.agentRoleKey) &&
          (ctx.domainScope === 'platform' || !p.organization_id || p.organization_id === ctx.organizationId)
        );
      }
      if (p.scope_level === 'agent') {
        return (
          Boolean(ctx.agentId && p.scope_ref === ctx.agentId) &&
          (ctx.domainScope === 'platform' || p.organization_id === ctx.organizationId)
        );
      }
      if (p.scope_level === 'objective') {
        return (
          Boolean(ctx.objectiveId && p.scope_ref === ctx.objectiveId) &&
          (ctx.domainScope === 'platform' || !p.organization_id || p.organization_id === ctx.organizationId)
        );
      }
      if (p.scope_level === 'capability' || p.scope_level === 'action') {
        return (
          p.scope_ref === capabilityId &&
          (ctx.domainScope === 'platform' || !p.organization_id || p.organization_id === ctx.organizationId)
        );
      }
      return p.organization_id === ctx.organizationId;
    });

    const platformMaxRow = scoped.find((p) => p.scope_level === 'platform' && p.scope_ref === 'global');
    const orgRow = scoped.find((p) => p.scope_level === 'organization' || p.scope_level === 'workspace');
    const defaultOrgRow = scoped.find((p) => p.scope_level === 'platform' && p.scope_ref === 'new_organization_default');
    const defaultLevel: AutonomyLevel =
      ctx.domainScope === 'platform' && ctx.isPlatformAdmin
        ? (platformMaxRow?.max_autonomy_level ?? 3)
        : (orgRow?.max_autonomy_level ?? defaultOrgRow?.max_autonomy_level ?? 2);

    return evaluateAutonomyPolicies({
      policies: scoped,
      capabilityId,
      riskClass,
      requiredAutonomyLevel,
      estimatedCostCents,
      defaultOrgLevel: defaultLevel,
    });
  } catch {
    return {
      allowed: riskClass === 'class_a_read',
      effectiveMaxLevel: 1,
      requiresApproval: true,
      emergencyPaused: false,
      retryLimit: 0,
      financialLimitCents: 0,
      policyVersion: 0,
      reason: 'Policy evaluation error; mutations fail closed.',
      appliedPolicies: ['fail_closed'],
    };
  }
}

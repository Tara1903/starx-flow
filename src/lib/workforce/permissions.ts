/**
 * StarX Agentic Workforce V1 — Strict Privilege Intersection & Non-Escalation Engine
 * Remediates F-05 (department/team/agent scope filtering) & F-06 (no wildcard external grants).
 *
 * Effective Permissions = Actor ∩ Org ∩ Workspace ∩ Department ∩ Team ∩ Agent Version
 *                        ∩ Connection Grant ∩ OAuth Scopes ∩ Objective ∩ Capability Class
 *
 * Invariants:
 *  1. Explicit denial ALWAYS wins at every level.
 *  2. Legacy wildcard '*' NEVER grants access to newly discovered external or MCP tools.
 *  3. Delegation (supervisor -> specialist) can NEVER expand privileges.
 *  4. Missing or ambiguous authorization ALWAYS fails closed.
 */

import type { ExecutiveActionClass } from '@/lib/command/executive';
import type { AutonomyLevel } from '@/lib/autopilot/types';
import type { WorkforceConnectionGrant } from './types';

export const RISK_RANK: Record<ExecutiveActionClass, number> = {
  class_a_read: 0,
  class_b_draft: 1,
  class_c_approval: 2,
  class_d_prohibited: 3,
};

export interface PermissionIntersectionInput {
  capabilityId: string;
  riskClass: ExecutiveActionClass;
  requiredPermissions: string[];
  isExternalOrMcp: boolean;
  connectionId?: string | null;
  requiredExternalScope?: string | null;
  requiredAutonomyLevel: AutonomyLevel;

  actorPermissions: ReadonlySet<string>;
  orgAllowedCapabilities?: string[] | null;
  orgDeniedCapabilities?: string[] | null;
  departmentDeniedCapabilities?: string[] | null;
  teamAllowedCapabilities?: string[] | null;
  teamDeniedCapabilities?: string[] | null;
  agentAllowedTools: string[];
  agentPermissions: string[];
  agentProhibitedActions: string[];
  agentAutonomyLevel: AutonomyLevel;
  parentCeilingAutonomy: AutonomyLevel;
  parentAllowedTools?: string[] | null; // Present when delegated from a supervisor!

  connectionGrant?: WorkforceConnectionGrant | null;
  connectionGrantedScopes?: string[] | null;
  connectionStatus?: string | null;
  pausedScopes?: string[];
}

export interface PermissionIntersectionDecision {
  allowed: boolean;
  effectiveAutonomy: AutonomyLevel;
  requiresApproval: boolean;
  code: string;
  reason: string;
  appliedChecks: string[];
}

const HARD_PROHIBITED_PREFIX = 'platform.prohibited.';

function hasPermStrict(set: ReadonlySet<string>, perm: string, isExternalOrMcp: boolean): boolean {
  if (set.has(perm)) return true;
  // Wildcard '*' is STRICTLY forbidden for external/MCP capabilities (F-06 fix!)
  if (isExternalOrMcp) return false;
  return set.has('*');
}

function listMatchesCap(list: string[], capId: string): boolean {
  return list.includes(capId);
}

/**
 * Pure deterministic privilege-intersection evaluator (fail-closed by construction).
 */
export function evaluateWorkforcePermissionIntersection(
  input: PermissionIntersectionInput
): PermissionIntersectionDecision {
  const appliedChecks: string[] = [];

  // 1. Class D & prohibited prefix unconditionally blocked
  if (
    input.riskClass === 'class_d_prohibited' ||
    input.capabilityId.startsWith(HARD_PROHIBITED_PREFIX)
  ) {
    return {
      allowed: false,
      effectiveAutonomy: 1,
      requiresApproval: false,
      code: 'PROHIBITED_CLASS_D',
      reason: `Capability "${input.capabilityId}" is unconditionally prohibited.`,
      appliedChecks: ['class_d_hard_block'],
    };
  }
  appliedChecks.push('class_d_pass');

  // 2. Active pause checks at any level
  if (input.pausedScopes && input.pausedScopes.length > 0 && input.riskClass !== 'class_a_read') {
    return {
      allowed: false,
      effectiveAutonomy: 1,
      requiresApproval: false,
      code: 'SCOPE_PAUSED',
      reason: `Execution paused by scope(s): ${input.pausedScopes.join(', ')}.`,
      appliedChecks,
    };
  }
  appliedChecks.push('pause_pass');

  // 3. Explicit denials ALWAYS take precedence across org, department, team, agent
  const explicitDenies: Array<[string, string[] | null | undefined]> = [
    ['org_deny', input.orgDeniedCapabilities],
    ['department_deny', input.departmentDeniedCapabilities],
    ['team_deny', input.teamDeniedCapabilities],
    ['agent_prohibited', input.agentProhibitedActions],
  ];
  for (const [label, list] of explicitDenies) {
    if (Array.isArray(list) && (list.includes('*') || listMatchesCap(list, input.capabilityId))) {
      return {
        allowed: false,
        effectiveAutonomy: 1,
        requiresApproval: false,
        code: 'EXPLICIT_DENY',
        reason: `Explicitly denied at ${label} for "${input.capabilityId}".`,
        appliedChecks: [...appliedChecks, label],
      };
    }
  }
  appliedChecks.push('explicit_deny_pass');

  // 4. Actor permission check (no wildcard for external/MCP!)
  if (!input.actorPermissions || input.actorPermissions.size === 0) {
    return {
      allowed: false,
      effectiveAutonomy: 1,
      requiresApproval: false,
      code: 'ACTOR_AUTH_MISSING',
      reason: 'Missing actor authorization; failing closed.',
      appliedChecks,
    };
  }
  const actorMissing = input.requiredPermissions.filter(
    (p) => !hasPermStrict(input.actorPermissions, p, input.isExternalOrMcp)
  );
  if (actorMissing.length > 0) {
    return {
      allowed: false,
      effectiveAutonomy: 1,
      requiresApproval: false,
      code: 'ACTOR_PERMISSION_DENIED',
      reason: `Actor lacks required permission(s): ${actorMissing.join(', ')}.`,
      appliedChecks,
    };
  }
  appliedChecks.push('actor_perm_pass');

  // 5. Agent declared permission check (zero implicit wildcard for external/MCP)
  const agentPermSet = new Set(input.agentPermissions || []);
  const agentMissing = input.requiredPermissions.filter(
    (p) => !hasPermStrict(agentPermSet, p, input.isExternalOrMcp)
  );
  if (agentMissing.length > 0 && !input.agentAllowedTools.includes(input.capabilityId)) {
    return {
      allowed: false,
      effectiveAutonomy: 1,
      requiresApproval: false,
      code: 'AGENT_PERMISSION_DENIED',
      reason: `Agent lacks required permission(s) for "${input.capabilityId}": ${agentMissing.join(', ')}.`,
      appliedChecks,
    };
  }
  appliedChecks.push('agent_perm_pass');

  // 6. Explicit allowlists (must intersect — missing allowlist for external tools fails closed!)
  if (input.isExternalOrMcp) {
    if (!input.agentAllowedTools.includes(input.capabilityId)) {
      return {
        allowed: false,
        effectiveAutonomy: 1,
        requiresApproval: false,
        code: 'EXTERNAL_TOOL_NOT_ALLOWED',
        reason: `External/MCP capability "${input.capabilityId}" is not explicitly listed in agent allowedTools (wildcards forbidden).`,
        appliedChecks,
      };
    }
  } else if (
    input.agentAllowedTools.length > 0 &&
    !input.agentAllowedTools.includes(input.capabilityId)
  ) {
    return {
      allowed: false,
      effectiveAutonomy: 1,
      requiresApproval: false,
      code: 'TOOL_NOT_IN_AGENT_ALLOWLIST',
      reason: `Capability "${input.capabilityId}" is outside agent's allowedTools list.`,
      appliedChecks,
    };
  }

  if (
    Array.isArray(input.orgAllowedCapabilities) &&
    input.orgAllowedCapabilities.length > 0 &&
    !input.orgAllowedCapabilities.includes('*') &&
    !input.orgAllowedCapabilities.includes(input.capabilityId)
  ) {
    return {
      allowed: false,
      effectiveAutonomy: 1,
      requiresApproval: false,
      code: 'ORG_ALLOWLIST_DENIED',
      reason: `Capability "${input.capabilityId}" is outside organization allowlist.`,
      appliedChecks,
    };
  }

  if (
    Array.isArray(input.teamAllowedCapabilities) &&
    input.teamAllowedCapabilities.length > 0 &&
    !input.teamAllowedCapabilities.includes(input.capabilityId)
  ) {
    return {
      allowed: false,
      effectiveAutonomy: 1,
      requiresApproval: false,
      code: 'TEAM_ALLOWLIST_DENIED',
      reason: `Capability "${input.capabilityId}" is outside team allowlist.`,
      appliedChecks,
    };
  }

  // 7. Delegation non-escalation: if supervisor delegates, child cannot invoke tools outside parent's grant
  if (Array.isArray(input.parentAllowedTools)) {
    if (!input.parentAllowedTools.includes(input.capabilityId)) {
      return {
        allowed: false,
        effectiveAutonomy: 1,
        requiresApproval: false,
        code: 'DELEGATION_ESCALATION_BLOCKED',
        reason: `Delegated task cannot invoke "${input.capabilityId}" beyond supervisor's authorized capabilities.`,
        appliedChecks,
      };
    }
  }
  appliedChecks.push('allowlist_and_delegation_pass');

  // 8. Independent external connection grant & OAuth scope enforcement
  if (input.isExternalOrMcp || input.connectionId) {
    if (input.connectionStatus !== 'connected') {
      return {
        allowed: false,
        effectiveAutonomy: 1,
        requiresApproval: false,
        code: 'CONNECTION_NOT_ACTIVE',
        reason: `External connection status is "${input.connectionStatus ?? 'missing'}"; must be "connected".`,
        appliedChecks,
      };
    }
    const grant = input.connectionGrant;
    if (!grant || grant.status !== 'active') {
      return {
        allowed: false,
        effectiveAutonomy: 1,
        requiresApproval: false,
        code: 'CONNECTION_GRANT_MISSING_OR_REVOKED',
        reason: 'Agent lacks an active explicit grant for this external connection.',
        appliedChecks,
      };
    }
    if (grant.deniedOperations.includes('*') || grant.deniedOperations.includes(input.capabilityId)) {
      return {
        allowed: false,
        effectiveAutonomy: 1,
        requiresApproval: false,
        code: 'CONNECTION_OP_DENIED',
        reason: `Operation "${input.capabilityId}" is explicitly denied on this connection grant.`,
        appliedChecks,
      };
    }
    if (
      !grant.allowedOperations.includes(input.capabilityId) &&
      !(grant.allowedOperations.length > 0 && grant.allowedOperations.includes('read_only') && input.riskClass === 'class_a_read')
    ) {
      return {
        allowed: false,
        effectiveAutonomy: 1,
        requiresApproval: false,
        code: 'CONNECTION_OP_NOT_GRANTED',
        reason: `Operation "${input.capabilityId}" is not explicitly granted on this connection.`,
        appliedChecks,
      };
    }
    if (RISK_RANK[input.riskClass] > RISK_RANK[grant.maxRiskClass]) {
      return {
        allowed: false,
        effectiveAutonomy: 1,
        requiresApproval: false,
        code: 'CONNECTION_RISK_CEILING_EXCEEDED',
        reason: `Operation risk (${input.riskClass}) exceeds connection grant ceiling (${grant.maxRiskClass}).`,
        appliedChecks,
      };
    }
    if (input.requiredExternalScope) {
      const grantHasScope = grant.allowedScopes.includes(input.requiredExternalScope);
      const connHasScope = Array.isArray(input.connectionGrantedScopes)
        ? input.connectionGrantedScopes.includes(input.requiredExternalScope)
        : false;
      if (!grantHasScope || !connHasScope) {
        return {
          allowed: false,
          effectiveAutonomy: 1,
          requiresApproval: false,
          code: 'OAUTH_SCOPE_MISSING',
          reason: `Required external scope "${input.requiredExternalScope}" is missing from connection or agent grant.`,
          appliedChecks,
        };
      }
    }
    appliedChecks.push('connection_grant_pass');
  }

  // 9. Effective autonomy = MINIMUM of parent ceiling and agent level (never widened!)
  const effectiveAutonomy = Math.min(input.parentCeilingAutonomy, input.agentAutonomyLevel) as AutonomyLevel;
  const requiresApproval =
    input.riskClass === 'class_c_approval' ||
    (input.isExternalOrMcp && input.riskClass !== 'class_a_read') ||
    (effectiveAutonomy <= 3 && input.riskClass !== 'class_a_read');

  if (input.riskClass !== 'class_a_read' && effectiveAutonomy < input.requiredAutonomyLevel) {
    return {
      allowed: effectiveAutonomy >= 2,
      effectiveAutonomy,
      requiresApproval: true,
      code: effectiveAutonomy >= 2 ? 'APPROVAL_REQUIRED_BELOW_LEVEL' : 'AUTONOMY_INSUFFICIENT',
      reason: `Effective autonomy (Level ${effectiveAutonomy}) is below required Level ${input.requiredAutonomyLevel}; approval required.`,
      appliedChecks: [...appliedChecks, 'autonomy_gate'],
    };
  }

  return {
    allowed: true,
    effectiveAutonomy,
    requiresApproval,
    code: 'ALLOWED',
    reason: requiresApproval
      ? `Authorized via strict intersection (Level ${effectiveAutonomy}, approval required).`
      : `Authorized via strict intersection (Level ${effectiveAutonomy}).`,
    appliedChecks: [...appliedChecks, 'autonomy_pass'],
  };
}

/**
 * Verifies a supervisor cannot delegate capabilities or autonomy beyond its own effective grant.
 */
export function verifyDelegationNonEscalation(input: {
  supervisorAllowedTools: string[];
  supervisorAutonomy: AutonomyLevel;
  childAllowedTools: string[];
  childAutonomy: AutonomyLevel;
}): {
  ok: boolean;
  effectiveChildTools: string[];
  effectiveChildAutonomy: AutonomyLevel;
  blockedTools: string[];
} {
  const supSet = new Set(input.supervisorAllowedTools.filter((t) => t !== '*'));
  const effectiveChildTools = input.childAllowedTools.filter((t) => t !== '*' && supSet.has(t));
  const blockedTools = input.childAllowedTools.filter((t) => t === '*' || !supSet.has(t));
  const effectiveChildAutonomy = Math.min(input.supervisorAutonomy, input.childAutonomy) as AutonomyLevel;
  return {
    ok: blockedTools.length === 0,
    effectiveChildTools,
    effectiveChildAutonomy,
    blockedTools,
  };
}

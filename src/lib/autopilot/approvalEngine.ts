/**
 * StarX Autopilot — Cryptographically Bound Approval Engine
 * Binds every approval to: actor, capability, exact SHA-256 input digest,
 * resource scope, plan version, policy version, expiration, and single-use consumption.
 * Enforces anti-self-approval while preserving legitimate single-founder human approval.
 */

import crypto from 'node:crypto';
import type { ExecutiveActionClass } from '@/lib/command/executive';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import type { AutopilotScope, TrustedExecutionContext } from './types';

export function computeCanonicalInputDigest(capabilityId: string, input: Record<string, unknown>): string {
  const sortDeep = (val: unknown): unknown => {
    if (Array.isArray(val)) return val.map(sortDeep);
    if (val && typeof val === 'object') {
      const sorted: Record<string, unknown> = {};
      for (const k of Object.keys(val as Record<string, unknown>).sort()) {
        sorted[k] = sortDeep((val as Record<string, unknown>)[k]);
      }
      return sorted;
    }
    return val;
  };
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ capabilityId, input: sortDeep(input) }))
    .digest('hex');
}

export interface ApprovalBindingCheck {
  approval: {
    status: string;
    capability_id: string;
    resource_scope: string;
    input_digest: string;
    plan_version: number;
    policy_version: number;
    expires_at: string;
    requested_by_user_id: string | null;
    requested_by_actor_type: string;
    reviewed_by_user_id: string | null;
    reviewed_by_actor_type: string | null;
    requires_independent_approver: boolean;
  };
  expectedCapabilityId: string;
  expectedResourceScope: string;
  expectedInputDigest: string;
  expectedPlanVersion: number;
  expectedPolicyVersion: number;
  nowMs?: number;
}

/**
 * Pure deterministic binding verifier (unit-testable with zero DB).
 */
export function verifyApprovalBinding(check: ApprovalBindingCheck): { valid: boolean; code?: string; reason?: string } {
  const { approval } = check;
  const nowMs = check.nowMs ?? Date.now();

  if (approval.status === 'consumed') return { valid: false, code: 'APPROVAL_REUSED', reason: 'Approval has already been consumed.' };
  if (approval.status === 'revoked') return { valid: false, code: 'APPROVAL_REVOKED', reason: 'Approval was revoked.' };
  if (approval.status !== 'approved') return { valid: false, code: 'APPROVAL_NOT_APPROVED', reason: `Approval status is "${approval.status}".` };
  if (Date.parse(approval.expires_at) <= nowMs) return { valid: false, code: 'APPROVAL_EXPIRED', reason: 'Approval has expired.' };

  if (approval.reviewed_by_actor_type && approval.reviewed_by_actor_type !== 'human') {
    return { valid: false, code: 'AI_SELF_APPROVAL_BLOCKED', reason: 'AI or automated actors cannot approve actions.' };
  }

  if (
    approval.requires_independent_approver &&
    approval.requested_by_user_id &&
    approval.reviewed_by_user_id === approval.requested_by_user_id
  ) {
    return { valid: false, code: 'INDEPENDENT_APPROVER_REQUIRED', reason: 'This action requires a second independent human approver.' };
  }

  if (approval.capability_id !== check.expectedCapabilityId) {
    return { valid: false, code: 'APPROVAL_CAPABILITY_MISMATCH', reason: 'Approval does not match requested capability.' };
  }
  if (approval.resource_scope !== check.expectedResourceScope) {
    return { valid: false, code: 'APPROVAL_SCOPE_MISMATCH', reason: 'Approval resource scope no longer matches.' };
  }
  if (approval.input_digest !== check.expectedInputDigest) {
    return { valid: false, code: 'APPROVAL_INPUT_CHANGED', reason: 'Inputs changed materially after approval; re-approval required.' };
  }
  if (approval.plan_version !== check.expectedPlanVersion) {
    return { valid: false, code: 'APPROVAL_PLAN_VERSION_CHANGED', reason: 'Plan version changed after approval.' };
  }
  if (approval.policy_version !== check.expectedPolicyVersion) {
    return { valid: false, code: 'APPROVAL_POLICY_VERSION_CHANGED', reason: 'Policy version changed after approval.' };
  }

  return { valid: true };
}

export async function createBoundApprovalRequest(input: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  executionId?: string | null;
  planId?: string | null;
  requestedByUserId: string | null;
  requestedByActorType: string;
  capabilityId: string;
  resourceScope: string;
  params: Record<string, unknown>;
  planVersion?: number;
  policyVersion?: number;
  estimatedCredits?: number;
  estimatedCostCents?: number;
  riskClass: ExecutiveActionClass;
  requiresIndependentApprover?: boolean;
  reason: string;
  expectedEffects?: Record<string, unknown>;
  reversible?: boolean;
  ttlMinutes?: number;
}): Promise<{ id: string; inputDigest: string; expiresAt: string }> {
  const inputDigest = computeCanonicalInputDigest(input.capabilityId, input.params);
  const expiresAt = new Date(Date.now() + (input.ttlMinutes ?? 24 * 60) * 60_000).toISOString();

  if (!isSupabaseAdminConfigured) {
    return { id: crypto.randomUUID(), inputDigest, expiresAt };
  }

  const { data, error } = await supabaseAdmin
    .from('autopilot_approvals')
    .insert({
      domain_scope: input.domainScope,
      organization_id: input.organizationId,
      execution_id: input.executionId ?? null,
      plan_id: input.planId ?? null,
      requested_by_user_id: input.requestedByUserId,
      requested_by_actor_type: input.requestedByActorType,
      capability_id: input.capabilityId,
      resource_scope: input.resourceScope,
      input_digest: inputDigest,
      plan_version: input.planVersion ?? 1,
      policy_version: input.policyVersion ?? 1,
      estimated_credits: input.estimatedCredits ?? 0,
      estimated_cost_cents: input.estimatedCostCents ?? 0,
      risk_class: input.riskClass,
      requires_independent_approver: Boolean(input.requiresIndependentApprover),
      reason: input.reason.slice(0, 500),
      expected_effects_json: input.expectedEffects ?? {},
      reversible: Boolean(input.reversible),
      status: 'pending',
      expires_at: expiresAt,
    })
    .select('id')
    .single();

  if (error || !data) throw new Error('Could not persist bound approval request.');
  return { id: data.id, inputDigest, expiresAt };
}

export async function verifyAndConsumeApproval(input: {
  approvalId: string;
  ctx: TrustedExecutionContext;
  capabilityId: string;
  resourceScope: string;
  params: Record<string, unknown>;
  planVersion?: number;
  policyVersion?: number;
}): Promise<{ ok: boolean; code?: string; reason?: string }> {
  if (!isSupabaseAdminConfigured) {
    return { ok: false, code: 'APPROVAL_STORE_UNAVAILABLE', reason: 'Approval store unavailable.' };
  }

  const { data: row, error } = await supabaseAdmin
    .from('autopilot_approvals')
    .select('*')
    .eq('id', input.approvalId)
    .eq('domain_scope', input.ctx.domainScope)
    .maybeSingle();

  if (error || !row) return { ok: false, code: 'APPROVAL_NOT_FOUND', reason: 'Approval record not found.' };
  if (input.ctx.domainScope === 'workspace' && row.organization_id !== input.ctx.organizationId) {
    return { ok: false, code: 'APPROVAL_TENANT_MISMATCH', reason: 'Approval belongs to another workspace.' };
  }

  const check = verifyApprovalBinding({
    approval: row,
    expectedCapabilityId: input.capabilityId,
    expectedResourceScope: input.resourceScope,
    expectedInputDigest: computeCanonicalInputDigest(input.capabilityId, input.params),
    expectedPlanVersion: input.planVersion ?? 1,
    expectedPolicyVersion: input.policyVersion ?? 1,
  });

  if (!check.valid) return { ok: false, code: check.code, reason: check.reason };

  // Atomic single-use consumption (prevents replay race)
  const { data: consumed, error: updErr } = await supabaseAdmin
    .from('autopilot_approvals')
    .update({ status: 'consumed', consumed_at: new Date().toISOString() })
    .eq('id', input.approvalId)
    .eq('status', 'approved')
    .select('id')
    .maybeSingle();

  if (updErr || !consumed) {
    return { ok: false, code: 'APPROVAL_REUSED', reason: 'Approval was already consumed concurrently.' };
  }
  return { ok: true };
}

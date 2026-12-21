/**
 * StarX Autopilot — Canonical 20-Step Unified Tool Gateway
 * Single server-authoritative execution entrypoint for Customer Autopilot,
 * Command Autopilot, Proactive Engine, Self-Healing, future Agentic Workforce (Phase 4),
 * and future StarX Connect (Phase 5).
 * NEVER trusts model-supplied actor/role/tenant/permission claims.
 * NEVER marks queued or unverified mutations as verified completed.
 */

import crypto from 'node:crypto';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { recordCommandAudit, redactAuditValue } from '@/lib/command/audit';
import { loadOrganizationEntitlements } from '@/lib/entitlements/enforceEntitlement';
import { getAutopilotCapability } from './capabilityRegistry';
import { resolveEffectiveAutonomy } from './policyEngine';
import { computeCanonicalInputDigest, createBoundApprovalRequest, verifyAndConsumeApproval } from './approvalEngine';
import { reserveAutopilotBudget, settleAutopilotBudget } from './budgetController';
import { generateLeaseToken } from './executionStateMachine';
import { stripSecretsFromText } from './contextAndMemory';
import type { GatewayResponse, TrustedExecutionContext } from './types';

const MAX_TRIGGER_DEPTH = 3;

async function recordExecutionEvent(
  executionId: string,
  eventType: string,
  summary: string,
  fromState?: string,
  toState?: string,
  evidence?: Record<string, unknown>
) {
  if (!isSupabaseAdminConfigured) return;
  try {
    await supabaseAdmin.from('autopilot_execution_events').insert({
      execution_id: executionId,
      event_type: eventType,
      from_state: fromState ?? null,
      to_state: toState ?? null,
      summary: stripSecretsFromText(summary).slice(0, 400),
      evidence_redacted_json: (redactAuditValue(evidence ?? {}) as Record<string, unknown>) || {},
    });
  } catch {
    // Non-fatal telemetry write
  }
}

export async function executeCapability<TOutput = unknown>(
  ctx: TrustedExecutionContext,
  capabilityId: string,
  rawInput: unknown,
  options?: {
    idempotencyKey?: string;
    planId?: string;
    planVersion?: number;
    workerId?: string;
    approvalId?: string;
  }
): Promise<GatewayResponse<TOutput>> {
  const correlationId = ctx.correlationId || crypto.randomUUID();
  const executionId = crypto.randomUUID();
  const idempotencyKey = options?.idempotencyKey || `${ctx.domainScope}:${capabilityId}:${executionId}`;

  // Step 1-2: Guard recursive event loops & trusted identity presence
  if ((ctx.triggerDepth ?? 0) > MAX_TRIGGER_DEPTH) {
    return {
      ok: false,
      status: 'permanent_failure',
      verified: false,
      executionId,
      capabilityId,
      deduplicated: false,
      errorCode: 'MAX_TRIGGER_DEPTH_EXCEEDED',
      errorMessage: 'Recursive trigger depth exceeded safety ceiling.',
      correlationId,
    };
  }

  if (!ctx.actorUserId) {
    return {
      ok: false,
      status: 'authorization_failure',
      verified: false,
      executionId,
      capabilityId,
      deduplicated: false,
      errorCode: 'UNAUTHENTICATED_ACTOR',
      errorMessage: 'Trusted server actor identity required.',
      correlationId,
    };
  }

  // Step 3-5: Capability resolution & availability
  const cap = getAutopilotCapability(capabilityId);
  if (!cap) {
    return {
      ok: false,
      status: 'validation_failure',
      verified: false,
      executionId,
      capabilityId,
      deduplicated: false,
      errorCode: 'UNKNOWN_CAPABILITY',
      errorMessage: `Capability "${capabilityId}" is not registered.`,
      correlationId,
    };
  }

  if (cap.availability === 'prohibited' || cap.riskClass === 'class_d_prohibited') {
    await recordCommandAudit({
      actorUserId: ctx.actorUserId,
      actorType: ctx.actorType === 'human' ? 'human' : 'system',
      actorRoles: ctx.roles,
      contextMode: ctx.domainScope === 'platform' ? 'platform' : 'workspace',
      targetOrganizationId: ctx.organizationId,
      action: 'autopilot.capability.blocked_class_d',
      targetType: 'autopilot_capability',
      targetId: capabilityId,
      outcome: 'denied',
      reason: 'Class D prohibited capability blocked unconditionally.',
      correlationId,
    });
    return {
      ok: false,
      status: 'authorization_failure',
      verified: false,
      executionId,
      capabilityId,
      deduplicated: false,
      errorCode: 'PROHIBITED_CLASS_D',
      errorMessage: `Capability "${capabilityId}" is strictly prohibited by platform safety policy.`,
      correlationId,
    };
  }

  if (!cap.supportedScopes.includes(ctx.domainScope)) {
    return {
      ok: false,
      status: 'authorization_failure',
      verified: false,
      executionId,
      capabilityId,
      deduplicated: false,
      errorCode: 'SCOPE_MISMATCH',
      errorMessage: `Capability "${capabilityId}" is not available in "${ctx.domainScope}" scope.`,
      correlationId,
    };
  }

  if (!cap.supportedActorTypes.includes(ctx.actorType)) {
    return {
      ok: false,
      status: 'authorization_failure',
      verified: false,
      executionId,
      capabilityId,
      deduplicated: false,
      errorCode: 'ACTOR_TYPE_DENIED',
      errorMessage: `Actor type "${ctx.actorType}" cannot invoke "${capabilityId}".`,
      correlationId,
    };
  }

  // Step 4: Effective RBAC permission check
  const permOk = ctx.permissions.has('*') || cap.requiredPermissions.every((p) => ctx.permissions.has(p));
  if (!permOk) {
    return {
      ok: false,
      status: 'authorization_failure',
      verified: false,
      executionId,
      capabilityId,
      deduplicated: false,
      errorCode: 'PERMISSION_DENIED',
      errorMessage: `Missing required permission(s): ${cap.requiredPermissions.join(', ')}.`,
      correlationId,
    };
  }

  // Step 6: Strict Zod input validation
  const parsed = cap.inputSchema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      status: 'validation_failure',
      verified: false,
      executionId,
      capabilityId,
      deduplicated: false,
      errorCode: 'INVALID_INPUT',
      errorMessage: parsed.error.issues[0]?.message || 'Invalid capability input.',
      correlationId,
    };
  }
  const cleanInput = parsed.data as Record<string, unknown>;
  const inputDigest = computeCanonicalInputDigest(capabilityId, cleanInput);
  const resourceScope = ctx.domainScope === 'platform' ? 'platform:global' : `workspace:${ctx.organizationId}`;

  // Step 8-9: Hierarchical 5-level autonomy & risk policy evaluation
  const policyDecision = await resolveEffectiveAutonomy(
    ctx,
    capabilityId,
    cap.riskClass,
    cap.requiredAutonomyLevel
  );

  if (!policyDecision.allowed) {
    return {
      ok: false,
      status: policyDecision.emergencyPaused ? 'cancelled' : 'authorization_failure',
      verified: false,
      executionId,
      capabilityId,
      deduplicated: false,
      errorCode: policyDecision.emergencyPaused ? 'EMERGENCY_PAUSED' : 'POLICY_DENIED',
      errorMessage: policyDecision.reason,
      correlationId,
    };
  }

  // Step 10: Bound approval check / creation
  const needsApproval =
    cap.approvalPolicy === 'human_approval_required' ||
    cap.approvalPolicy === 'step_up' ||
    policyDecision.requiresApproval;

  const suppliedApprovalId = options?.approvalId ?? ctx.approvalId;
  if (needsApproval) {
    if (!suppliedApprovalId) {
      const approvalReq = await createBoundApprovalRequest({
        domainScope: ctx.domainScope,
        organizationId: ctx.organizationId,
        planId: options?.planId ?? null,
        requestedByUserId: ctx.actorUserId,
        requestedByActorType: ctx.actorType,
        capabilityId,
        resourceScope,
        params: cleanInput,
        planVersion: options?.planVersion ?? 1,
        policyVersion: policyDecision.policyVersion,
        estimatedCredits: cap.estimatedCredits,
        riskClass: cap.riskClass,
        reason: policyDecision.reason,
        expectedEffects: { sideEffects: cap.sideEffects },
        reversible: cap.reversible,
      });

      return {
        ok: false,
        status: 'approval_required',
        verified: false,
        executionId,
        capabilityId,
        deduplicated: false,
        approvalId: approvalReq.id,
        errorCode: 'APPROVAL_REQUIRED',
        errorMessage: `Bound approval required before executing "${cap.name}".`,
        correlationId,
      };
    }

    const approvalCheck = await verifyAndConsumeApproval({
      approvalId: suppliedApprovalId,
      ctx,
      capabilityId,
      resourceScope,
      params: cleanInput,
      planVersion: options?.planVersion ?? 1,
      policyVersion: policyDecision.policyVersion,
    });
    if (!approvalCheck.ok) {
      return {
        ok: false,
        status: 'authorization_failure',
        verified: false,
        executionId,
        capabilityId,
        deduplicated: false,
        errorCode: approvalCheck.code || 'APPROVAL_INVALID',
        errorMessage: approvalCheck.reason || 'Bound approval validation failed.',
        correlationId,
      };
    }
  }

  // Step 11: Commercial entitlement check for workspace mutations
  if (ctx.domainScope === 'workspace' && ctx.organizationId && cap.riskClass !== 'class_a_read' && !ctx.simulationOnly) {
    try {
      const ent = await loadOrganizationEntitlements(ctx.organizationId, { requireConfirmedRead: false });
      if (ent.isReadOnly) {
        return {
          ok: false,
          status: 'commercial_restriction',
          verified: false,
          executionId,
          capabilityId,
          deduplicated: false,
          errorCode: 'WORKSPACE_READ_ONLY',
          errorMessage: 'Workspace is currently read-only; mutations are disabled.',
          correlationId,
        };
      }
    } catch {
      return {
        ok: false,
        status: 'commercial_restriction',
        verified: false,
        executionId,
        capabilityId,
        deduplicated: false,
        errorCode: 'ENTITLEMENT_UNAVAILABLE',
        errorMessage: 'Workspace entitlements could not be verified.',
        correlationId,
      };
    }
  }

  // Step 12: Atomic budget reservation (global, org, role, objective ceilings — non-billable proactive!)
  // Pass executionId: null here because autopilot_executions is inserted in Step 14 (and never for idempotent_read);
  // execution_id is linked immediately after durable execution insert to avoid FK 23503 violations.
  const shouldPersistExecution = isSupabaseAdminConfigured && !ctx.simulationOnly && cap.idempotencyPolicy !== 'idempotent_read';
  const budget = await reserveAutopilotBudget({
    domainScope: ctx.domainScope,
    organizationId: ctx.organizationId,
    objectiveId: ctx.objectiveId,
    executionId: null,
    agentRoleKey: ctx.agentRoleKey,
    idempotencyKey,
    usageCategory: cap.usageCategory,
    reservedCredits: cap.estimatedCredits,
    billableToCustomer: false,
  });
  if (!budget.allowed) {
    return {
      ok: false,
      status: 'budget_exceeded',
      verified: false,
      executionId,
      capabilityId,
      deduplicated: false,
      errorCode: budget.code || 'BUDGET_EXCEEDED',
      errorMessage: budget.reason || 'Autopilot budget ceiling reached.',
      correlationId,
    };
  }

  // Step 13-14: Idempotency check & durable execution intent reservation
  const lease = generateLeaseToken(options?.workerId || 'gateway-sync');
  if (shouldPersistExecution) {
    const existing = await supabaseAdmin
      .from('autopilot_executions')
      .select('id, input_digest, state, result_status, output_redacted_json, verification_json')
      .eq('domain_scope', ctx.domainScope)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existing.data) {
      if (existing.data.input_digest !== inputDigest) {
        return {
          ok: false,
          status: 'conflict',
          verified: false,
          executionId: existing.data.id,
          capabilityId,
          deduplicated: false,
          errorCode: 'IDEMPOTENCY_MISMATCH',
          errorMessage: 'Idempotency key was already bound to different input.',
          correlationId,
        };
      }
      return {
        ok: existing.data.state === 'completed',
        status: (existing.data.result_status as GatewayResponse['status']) || 'success',
        verified: Boolean((existing.data.verification_json as { verified?: boolean } | null)?.verified),
        executionId: existing.data.id,
        capabilityId,
        deduplicated: true,
        data: existing.data.output_redacted_json as TOutput,
        verificationEvidence: (existing.data.verification_json as Record<string, unknown>) || undefined,
        correlationId,
      };
    }

    const { error: insErr } = await supabaseAdmin.from('autopilot_executions').insert({
      id: executionId,
      domain_scope: ctx.domainScope,
      organization_id: ctx.organizationId,
      plan_id: options?.planId ?? null,
      objective_id: ctx.objectiveId ?? null,
      actor_user_id: ctx.actorUserId,
      actor_type: ctx.actorType,
      capability_id: cap.id,
      capability_version: cap.version,
      idempotency_key: idempotencyKey,
      input_digest: inputDigest,
      input_redacted_json: (redactAuditValue(cleanInput) as Record<string, unknown>) || {},
      state: 'running',
      risk_class: cap.riskClass,
      policy_version: policyDecision.policyVersion,
      approval_id: suppliedApprovalId ?? null,
      lease_owner: lease.leaseOwner,
      lease_token: lease.leaseToken,
      lease_expires_at: new Date(Date.now() + 60_000).toISOString(),
      attempts: 1,
      max_attempts: Math.min(cap.maxRetries, policyDecision.retryLimit),
      trigger_depth: ctx.triggerDepth ?? 0,
      correlation_id: correlationId,
      started_at: new Date().toISOString(),
    });
    if (insErr?.code === '23505') {
      // Concurrent duplicate race: return winner row without executing side effect twice!
      const winner = await supabaseAdmin
        .from('autopilot_executions')
        .select('id, input_digest, state, result_status, output_redacted_json, verification_json')
        .eq('domain_scope', ctx.domainScope)
        .eq('idempotency_key', idempotencyKey)
        .maybeSingle();
      if (winner.data) {
        if (winner.data.input_digest !== inputDigest) {
          return {
            ok: false,
            status: 'conflict',
            verified: false,
            executionId: winner.data.id,
            capabilityId,
            deduplicated: false,
            errorCode: 'IDEMPOTENCY_MISMATCH',
            errorMessage: 'Concurrent idempotency key bound to different input.',
            correlationId,
          };
        }
        return {
          ok: winner.data.state === 'completed',
          status: (winner.data.result_status as GatewayResponse['status']) || 'conflict',
          verified: Boolean((winner.data.verification_json as { verified?: boolean } | null)?.verified),
          executionId: winner.data.id,
          capabilityId,
          deduplicated: true,
          data: winner.data.output_redacted_json as TOutput,
          verificationEvidence: (winner.data.verification_json as Record<string, unknown>) || undefined,
          correlationId,
        };
      }
    }
    if (insErr) {
      await settleAutopilotBudget({
        reservationId: budget.reservationId,
        idempotencyKey,
        domainScope: ctx.domainScope,
        organizationId: ctx.organizationId,
        objectiveId: ctx.objectiveId,
        executionId: null,
        usageCategory: cap.usageCategory,
        capabilityId: cap.id,
        settledCredits: 0,
        outcome: 'released',
        billableToCustomer: budget.billableToCustomer,
      });
      return {
        ok: false,
        status: 'retryable_failure',
        verified: false,
        executionId,
        capabilityId,
        deduplicated: false,
        errorCode: 'EXECUTION_PERSIST_FAILED',
        errorMessage: 'Could not persist execution intent; mutation aborted safely.',
        correlationId,
      };
    }
    if (budget.reservationId && !budget.reservationId.startsWith('mem:') && !budget.reservationId.startsWith('dup:')) {
      await supabaseAdmin
        .from('autopilot_budget_reservations')
        .update({ execution_id: executionId, updated_at: new Date().toISOString() })
        .eq('id', budget.reservationId);
    }
    await recordExecutionEvent(executionId, 'started', `Executing ${cap.name}`, 'queued', 'running');
  }

  // Step 14b: Re-verify emergency pause & policy revocation right before mutation handler runs
  if (cap.riskClass !== 'class_a_read' && !ctx.simulationOnly) {
    const freshPolicy = await resolveEffectiveAutonomy(ctx, capabilityId, cap.riskClass, cap.requiredAutonomyLevel);
    if (!freshPolicy.allowed || freshPolicy.policyVersion !== policyDecision.policyVersion) {
      if (isSupabaseAdminConfigured && cap.idempotencyPolicy !== 'idempotent_read') {
        await supabaseAdmin
          .from('autopilot_executions')
          .update({
            state: 'cancelled',
            result_status: 'cancelled',
            error_code: freshPolicy.emergencyPaused ? 'EMERGENCY_PAUSED' : 'POLICY_CHANGED_PRE_EXECUTION',
            error_message: freshPolicy.reason,
            updated_at: new Date().toISOString(),
          })
          .eq('id', executionId)
          .eq('lease_token', lease.leaseToken);
      }
      await settleAutopilotBudget({
        reservationId: budget.reservationId,
        idempotencyKey,
        domainScope: ctx.domainScope,
        organizationId: ctx.organizationId,
        objectiveId: ctx.objectiveId,
        executionId: shouldPersistExecution ? executionId : null,
        usageCategory: cap.usageCategory,
        capabilityId: cap.id,
        settledCredits: 0,
        outcome: 'released',
        billableToCustomer: budget.billableToCustomer,
      });
      return {
        ok: false,
        status: 'cancelled',
        verified: false,
        executionId,
        capabilityId,
        deduplicated: false,
        errorCode: freshPolicy.emergencyPaused ? 'EMERGENCY_PAUSED' : 'POLICY_CHANGED_PRE_EXECUTION',
        errorMessage: freshPolicy.reason,
        correlationId,
      };
    }
  }

  // Step 15: Execute through canonical service handler
  let handlerResult;
  try {
    handlerResult = await cap.handler(cleanInput, ctx, executionId);
  } catch (err) {
    handlerResult = {
      status: 'unknown_external_outcome' as const,
      verified: false,
      errorCode: 'HANDLER_EXCEPTION',
      errorMessage: stripSecretsFromText(err instanceof Error ? err.message : 'Execution error').slice(0, 300),
    };
  }

  // Step 16-17: Independent outcome verification (never trust bare submission!)
  let verified = handlerResult.verified;
  let verificationEvidence: Record<string, unknown> = handlerResult.verificationEvidence || {};
  if (handlerResult.status === 'success' && cap.verify) {
    try {
      const check = await cap.verify(cleanInput, handlerResult, ctx);
      verified = check.verified;
      verificationEvidence = { ...verificationEvidence, ...check.evidence };
      if (!verified) {
        handlerResult.status = 'verification_failure';
        handlerResult.errorCode = 'POST_EXECUTION_VERIFY_FAILED';
        handlerResult.errorMessage = 'Mutation ran but independent state verification did not confirm expected outcome.';
      }
    } catch {
      verified = false;
      handlerResult.status = 'verification_failure';
      handlerResult.errorMessage = 'Verification check threw an error.';
    }
  }

  const finalState =
    handlerResult.status === 'success' && verified
      ? 'completed'
      : handlerResult.status === 'unknown_external_outcome'
      ? 'unknown_external_outcome'
      : handlerResult.status === 'partial_completion'
      ? 'partially_completed'
      : 'failed';

  // Persist execution outcome & event
  if (isSupabaseAdminConfigured && !ctx.simulationOnly && cap.idempotencyPolicy !== 'idempotent_read') {
    await supabaseAdmin
      .from('autopilot_executions')
      .update({
        state: finalState,
        result_status: handlerResult.status,
        output_redacted_json: (redactAuditValue(handlerResult.data ?? null) as Record<string, unknown>) ?? null,
        verification_json: { verified, evidence: redactAuditValue(verificationEvidence) },
        external_ref: handlerResult.externalRef ?? null,
        error_code: handlerResult.errorCode ?? null,
        error_message: handlerResult.errorMessage ? stripSecretsFromText(handlerResult.errorMessage).slice(0, 300) : null,
        completed_at: finalState === 'completed' || finalState === 'failed' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', executionId)
      .eq('lease_token', lease.leaseToken);
    await recordExecutionEvent(
      executionId,
      finalState === 'completed' ? 'verified' : 'failed',
      finalState === 'completed' ? `Verified outcome for ${cap.name}` : handlerResult.errorMessage || finalState,
      'running',
      finalState,
      verificationEvidence
    );
  }

  // Step 18: Settle usage attribution atomically
  await settleAutopilotBudget({
    reservationId: budget.reservationId,
    idempotencyKey,
    domainScope: ctx.domainScope,
    organizationId: ctx.organizationId,
    objectiveId: ctx.objectiveId,
    executionId: shouldPersistExecution ? executionId : null,
    usageCategory: cap.usageCategory,
    capabilityId: cap.id,
    settledCredits: handlerResult.status === 'success' ? cap.estimatedCredits : 0,
    outcome:
      handlerResult.status === 'unknown_external_outcome'
        ? 'unknown_settlement'
        : handlerResult.status === 'success'
        ? 'settled'
        : 'released',
    billableToCustomer: budget.billableToCustomer,
  });

  // Step 19: Immutable audit evidence (always for mutations!)
  if (cap.riskClass !== 'class_a_read' && !ctx.simulationOnly) {
    await recordCommandAudit({
      actorUserId: ctx.actorUserId,
      actorType: ctx.actorType === 'human' ? 'human' : 'system',
      actorRoles: ctx.roles,
      contextMode: ctx.domainScope === 'platform' ? 'platform' : 'workspace',
      targetOrganizationId: ctx.organizationId,
      action: `autopilot.${cap.id}`,
      targetType: 'autopilot_execution',
      targetId: executionId,
      scope: ctx.domainScope,
      outcome: handlerResult.status === 'success' && verified ? 'succeeded' : 'failed',
      correlationId,
      reason: handlerResult.errorMessage ?? null,
      after: { status: handlerResult.status, verified, riskClass: cap.riskClass },
    });
  }

  // Step 20: Return explicit structured result
  return {
    ok: handlerResult.status === 'success' && verified,
    status: handlerResult.status,
    verified,
    executionId,
    capabilityId: cap.id,
    deduplicated: false,
    data: handlerResult.data as TOutput,
    errorCode: handlerResult.errorCode,
    errorMessage: handlerResult.errorMessage,
    verificationEvidence,
    correlationId,
  };
}

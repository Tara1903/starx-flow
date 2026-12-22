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
import { isWorkforceScopePaused, listAgentConnectionGrants, getWorkforceAgentById } from '@/lib/workforce/registry';
import { evaluateWorkforcePermissionIntersection } from '@/lib/workforce/permissions';
import { invokePinnedMcpTool } from '@/lib/workforce/mcp/client';
import { PROVIDER_ADAPTER_CATALOG } from '@/lib/workforce/adapters/catalog';
import { executeExternalRestOperation } from '@/lib/workforce/adapters/customRestAdapter';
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

  // Step 3-5: Capability resolution & availability (incl. dynamic approved MCP capabilities)
  const isMcpCapability = capabilityId.startsWith('mcp.');
  const isExternalCapability = capabilityId.startsWith('ext.') || isMcpCapability;

  let cap = getAutopilotCapability(capabilityId);
  if (!cap && isMcpCapability && isSupabaseAdminConfigured) {
    // Dynamically resolve ONLY hash-pinned, approved remote MCP tools from registry
    const { data: mcpTool } = await supabaseAdmin
      .from('workforce_discovered_tools')
      .select('*, server:workforce_mcp_servers(id, connection_id, status)')
      .eq('capability_id', capabilityId)
      .eq('domain_scope', ctx.domainScope)
      .maybeSingle();

    if (mcpTool && (ctx.domainScope === 'platform' || mcpTool.organization_id === ctx.organizationId)) {
      if (mcpTool.approval_state === 'drift_suspended') {
        return {
          ok: false,
          status: 'authorization_failure',
          verified: false,
          executionId,
          capabilityId,
          deduplicated: false,
          errorCode: 'TOOL_SCHEMA_DRIFT',
          errorMessage: 'MCP tool suspended due to identity/schema/description drift.',
          correlationId,
        };
      }
      if (mcpTool.approval_state !== 'approved_read' && mcpTool.approval_state !== 'approved_write') {
        return {
          ok: false,
          status: 'authorization_failure',
          verified: false,
          executionId,
          capabilityId,
          deduplicated: false,
          errorCode: 'TOOL_QUARANTINED',
          errorMessage: `MCP tool is not approved for execution (${mcpTool.approval_state}).`,
          correlationId,
        };
      }
      const { z } = await import('zod');
      const srvConnId = (mcpTool.server as { connection_id?: string } | null)?.connection_id;
      cap = {
        id: capabilityId,
        version: String(mcpTool.approved_schema_sha256 || '').slice(0, 12) || '1.0.0',
        name: `MCP: ${mcpTool.tool_name}`,
        description: String(mcpTool.description_sanitized || 'Approved remote MCP tool'),
        domain: 'mcp_external',
        supportedScopes: [ctx.domainScope],
        supportedActorTypes: ['human', 'autopilot_role', 'proactive_engine', 'cron', 'system'],
        requiredPermissions: mcpTool.assigned_risk_class === 'class_a_read' ? ['workspace.read'] : ['workspace.write'],
        riskClass: mcpTool.assigned_risk_class,
        requiredAutonomyLevel: mcpTool.assigned_risk_class === 'class_a_read' ? 1 : 3,
        approvalPolicy: mcpTool.assigned_risk_class === 'class_a_read' ? 'none' : 'human_approval_required',
        usageCategory: 'tool_execution',
        estimatedCredits: 0,
        availability: 'new_internal',
        externalDependency: srvConnId || undefined,
        idempotencyPolicy: mcpTool.assigned_risk_class === 'class_a_read' ? 'idempotent_read' : 'idempotency_key_required',
        timeoutMs: 12000,
        maxRetries: 1,
        reversible: false,
        sideEffects: `Remote MCP tool invocation (${mcpTool.tool_name}).`,
        redactionFields: [],
        inputSchema: z.record(z.string(), z.unknown()),
        handler: async (input, execCtx) => {
          const out = await invokePinnedMcpTool({
            capabilityId,
            domainScope: execCtx.domainScope,
            organizationId: execCtx.organizationId,
            args: input,
            allowTestLoopback: process.env.NODE_ENV !== 'production' && process.env.ALLOW_TEST_MCP_LOOPBACK === 'true',
          });
          return {
            status: out.status,
            verified: out.ok && out.status === 'success',
            data: out.data,
            errorCode: out.errorCode,
            errorMessage: out.errorMessage,
          };
        },
      };
    }
  }

  if (!cap && capabilityId.startsWith('ext.')) {
    const parts = capabilityId.split('.');
    const providerKey = parts[1];
    const spec = PROVIDER_ADAPTER_CATALOG.find((p) => p.providerKey === providerKey);
    const op = spec?.operations.find((o) => o.id === capabilityId);
    if (spec && op) {
      cap = {
        id: op.id,
        version: '1.0.0',
        name: `${spec.displayName}: ${op.name}`,
        description: op.description,
        domain: `ext_${providerKey}`,
        supportedScopes: ['workspace', 'platform'],
        supportedActorTypes: ['human', 'autopilot_role', 'proactive_engine', 'cron', 'system'],
        requiredPermissions: op.isReadOnly ? ['workspace.read'] : ['workspace.write'],
        riskClass: op.riskClass,
        requiredAutonomyLevel: op.isReadOnly ? 1 : 3,
        approvalPolicy: op.isReadOnly ? 'none' : 'human_approval_required',
        usageCategory: 'tool_execution',
        estimatedCredits: 0,
        availability: spec.tier === 'tier1_extensible' ? 'new_internal' : 'external_dependency',
        externalDependency: ctx.connectionId,
        idempotencyPolicy: op.isReadOnly ? 'idempotent_read' : 'idempotency_key_required',
        timeoutMs: 12000,
        maxRetries: op.isReadOnly ? 1 : 0,
        reversible: false,
        sideEffects: op.description,
        redactionFields: [],
        inputSchema: op.inputSchema,
        handler: async (input, execCtx) => {
          if (!execCtx.connectionId) {
            return { status: 'authorization_failure', verified: false, errorCode: 'CONNECTION_ID_REQUIRED', errorMessage: 'Select an authorized external connection.' };
          }
          const path = typeof input.path === 'string' ? input.path : op.pathTemplate;
          const out = await executeExternalRestOperation({
            connectionId: execCtx.connectionId,
            domainScope: execCtx.domainScope,
            organizationId: execCtx.organizationId,
            operationId: op.id,
            method: (typeof input.method === 'string' ? input.method : op.method) as 'GET' | 'POST' | 'PATCH' | 'PUT',
            path,
            body: (input.body as Record<string, unknown> | undefined),
            allowTestLoopback: process.env.NODE_ENV !== 'production' && process.env.ALLOW_TEST_MCP_LOOPBACK === 'true',
          });
          return {
            status: out.status,
            verified: out.ok && out.status === 'success',
            data: out.data,
            errorCode: out.errorCode,
            errorMessage: out.errorMessage,
          };
        },
      };
    }
  }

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

  const isExternalConnectActor =
    (ctx.actorType === 'external_oauth_client' || ctx.actorType === 'developer_api_key') &&
    ctx.domainScope === 'workspace' &&
    Boolean(ctx.organizationId) &&
    Boolean(ctx.externalClientId) &&
    Array.isArray(ctx.connectScopes) &&
    ctx.connectScopes.length > 0 &&
    !ctx.isPlatformAdmin &&
    cap.supportedScopes.includes('workspace');

  if (!cap.supportedActorTypes.includes(ctx.actorType) && !isExternalConnectActor) {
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

  // Step 14b: Re-verify emergency pause, Workforce paused scopes, Connect grant revocation, policy drift & connection grant right before mutation runs
  if (cap.riskClass !== 'class_a_read' && !ctx.simulationOnly) {
    if (isSupabaseAdminConfigured && (ctx.connectGrantId || ctx.connectApiKeyId)) {
      let revokedReason: string | null = null;
      if (ctx.connectGrantId) {
        const { data: gRow } = await supabaseAdmin
          .from('connect_oauth_grants')
          .select('revoked_at')
          .eq('id', ctx.connectGrantId)
          .maybeSingle();
        if (!gRow || gRow.revoked_at !== null) revokedReason = 'CONNECT_GRANT_REVOKED';
      } else if (ctx.connectApiKeyId) {
        const { data: kRow } = await supabaseAdmin
          .from('developer_api_keys')
          .select('status')
          .eq('id', ctx.connectApiKeyId)
          .maybeSingle();
        if (!kRow || kRow.status !== 'active') revokedReason = 'CONNECT_KEY_REVOKED';
      }
      if (revokedReason) {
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
          status: 'authorization_failure',
          verified: false,
          executionId,
          capabilityId,
          deduplicated: false,
          errorCode: revokedReason,
          errorMessage: 'External authorization was revoked before mutation executed.',
          correlationId,
        };
      }
    }
    const scopeChecks: Array<{ scopeKind: 'global' | 'organization' | 'workspace' | 'department' | 'team' | 'agent' | 'objective' | 'connection'; scopeRef: string }> = [
      { scopeKind: 'global', scopeRef: 'global' },
    ];
    if (ctx.organizationId) scopeChecks.push({ scopeKind: 'organization', scopeRef: ctx.organizationId });
    if (ctx.departmentId) scopeChecks.push({ scopeKind: 'department', scopeRef: ctx.departmentId });
    if (ctx.teamId) scopeChecks.push({ scopeKind: 'team', scopeRef: ctx.teamId });
    if (ctx.agentId) scopeChecks.push({ scopeKind: 'agent', scopeRef: ctx.agentId });
    if (ctx.objectiveId) scopeChecks.push({ scopeKind: 'objective', scopeRef: ctx.objectiveId });
    const connRef = ctx.connectionId || cap.externalDependency;
    if (connRef) scopeChecks.push({ scopeKind: 'connection', scopeRef: connRef });

    const activePaused = await isWorkforceScopePaused({
      domainScope: ctx.domainScope,
      organizationId: ctx.organizationId,
      checks: scopeChecks,
    });

    if (activePaused.length > 0) {
      if (isSupabaseAdminConfigured && cap.idempotencyPolicy !== 'idempotent_read') {
        await supabaseAdmin
          .from('autopilot_executions')
          .update({
            state: 'cancelled',
            result_status: 'cancelled',
            error_code: 'WORKFORCE_SCOPE_PAUSED',
            error_message: `Paused scope(s): ${activePaused.join(', ')}`,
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
        errorCode: 'WORKFORCE_SCOPE_PAUSED',
        errorMessage: `Execution blocked by paused scope(s): ${activePaused.join(', ')}.`,
        correlationId,
      };
    }

    // Strict privilege intersection check when invoked by a Workforce agent or external/MCP tool
    if (ctx.agentId && (isExternalCapability || ctx.parentAllowedTools)) {
      const agentRec = await getWorkforceAgentById({
        id: ctx.agentId,
        domainScope: ctx.domainScope,
        organizationId: ctx.organizationId,
      });
      const grants = agentRec
        ? await listAgentConnectionGrants({ agentId: agentRec.id, domainScope: ctx.domainScope, organizationId: ctx.organizationId })
        : [];
      const connId = ctx.connectionId || cap.externalDependency || null;
      const grant = connId ? grants.find((g) => g.connectionId === connId) ?? null : null;
      let connStatus: string | null = null;
      let connScopes: string[] = [];
      if (connId && isSupabaseAdminConfigured) {
        const { data: extConn } = await supabaseAdmin
          .from('workforce_external_connections')
          .select('status, granted_scopes')
          .eq('id', connId)
          .maybeSingle();
        if (extConn) {
          connStatus = String(extConn.status);
          connScopes = Array.isArray(extConn.granted_scopes) ? extConn.granted_scopes.map(String) : [];
        }
      }
      const intersection = evaluateWorkforcePermissionIntersection({
        capabilityId: cap.id,
        riskClass: cap.riskClass,
        requiredPermissions: cap.requiredPermissions,
        isExternalOrMcp: isExternalCapability,
        connectionId: connId,
        requiredAutonomyLevel: cap.requiredAutonomyLevel,
        actorPermissions: ctx.permissions,
        agentAllowedTools: agentRec?.allowedTools || [],
        agentPermissions: agentRec?.permissions || [],
        agentProhibitedActions: agentRec?.prohibitedActions || [],
        agentAutonomyLevel: agentRec?.autonomyLevel || 2,
        parentCeilingAutonomy: policyDecision.effectiveMaxLevel,
        parentAllowedTools: ctx.parentAllowedTools,
        connectionGrant: grant,
        connectionGrantedScopes: connScopes,
        connectionStatus: connStatus,
        pausedScopes: activePaused,
      });
      if (!intersection.allowed) {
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
          status: 'authorization_failure',
          verified: false,
          executionId,
          capabilityId,
          deduplicated: false,
          errorCode: intersection.code,
          errorMessage: intersection.reason,
          correlationId,
        };
      }
    }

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
    agentId: ctx.agentId ?? null,
    agentRoleKey: ctx.agentRoleKey ?? null,
    teamId: ctx.teamId ?? null,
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

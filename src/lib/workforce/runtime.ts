/**
 * StarX Agentic Workforce V1 — Durable Serverless Task Graph Runtime (M08)
 *
 * Designed strictly for Vercel serverless execution bounds (no infinite loops!):
 *  1. Enqueues DAG graphs with immutable agent-version snapshots.
 *  2. Executes at most N ready nodes per tick under bounded wall-clock budget (<=25s).
 *  3. Atomic leases via claim_workforce_task_nodes (SKIP LOCKED).
 *  4. Every action executes exclusively through the canonical 20-step Unified Tool Gateway.
 *  5. Expired external-mutation leases enter `unknown_external_outcome` quarantine (ZERO blind retries!).
 *  6. Live pause/cancel/revocation immediately halts remaining queued nodes.
 */

import crypto from 'node:crypto';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { executeCapability } from '@/lib/autopilot/gateway';
import { redactAuditValue } from '@/lib/command/audit';
import { stripSecretsFromText } from '@/lib/autopilot/contextAndMemory';
import type { AutopilotScope, TrustedExecutionContext } from '@/lib/autopilot/types';
import { recordTypedAgentMessage } from './supervisor';
import { isWorkforceScopePaused } from './registry';

export interface EnqueueTaskGraphNode {
  nodeKey: string;
  title: string;
  agentId: string;
  agentVersionId?: string | null;
  capabilityId: string;
  isExternalMutation?: boolean;
  dependsOnKeys?: string[];
  input?: Record<string, unknown>;
  maxAttempts?: number;
}

export async function enqueueWorkforceTaskGraph(params: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  actorUserId: string;
  teamId?: string | null;
  rootAgentId?: string | null;
  objectiveId?: string | null;
  title: string;
  triggerSource?: string;
  idempotencyKey: string;
  budgetCredits?: number;
  maxDelegationDepth?: number;
  snapshot?: Record<string, unknown>;
  nodes: EnqueueTaskGraphNode[];
}): Promise<{ ok: true; graphId: string; deduplicated: boolean } | { ok: false; code: string; error: string }> {
  if (!isSupabaseAdminConfigured) return { ok: false, code: 'DB_UNAVAILABLE', error: 'Database unavailable.' };
  if (params.nodes.length === 0 || params.nodes.length > 100) {
    return { ok: false, code: 'INVALID_NODE_COUNT', error: 'Task graph must contain 1–100 nodes.' };
  }

  // Strict pre-admission DAG validation: unique keys, valid deps, zero self-deps or cycles (Scenario R)
  const keySet = new Set<string>();
  for (const n of params.nodes) {
    if (keySet.has(n.nodeKey)) {
      return { ok: false, code: 'DUPLICATE_NODE_KEY', error: `Duplicate task nodeKey "${n.nodeKey}".` };
    }
    keySet.add(n.nodeKey);
  }
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const n of params.nodes) {
    inDegree.set(n.nodeKey, 0);
    adj.set(n.nodeKey, []);
  }
  for (const n of params.nodes) {
    for (const dep of n.dependsOnKeys ?? []) {
      if (dep === n.nodeKey) {
        return { ok: false, code: 'CYCLIC_DAG', error: `Task node "${n.nodeKey}" cannot depend on itself.` };
      }
      if (!keySet.has(dep)) {
        return { ok: false, code: 'UNKNOWN_DEPENDENCY', error: `Task node "${n.nodeKey}" depends on unknown node "${dep}".` };
      }
      adj.get(dep)!.push(n.nodeKey);
      inDegree.set(n.nodeKey, (inDegree.get(n.nodeKey) ?? 0) + 1);
    }
  }
  const queue = Array.from(inDegree.entries()).filter(([, d]) => d === 0).map(([k]) => k);
  let visited = 0;
  while (queue.length > 0) {
    const cur = queue.shift()!;
    visited++;
    for (const nxt of adj.get(cur) || []) {
      const rem = (inDegree.get(nxt) ?? 0) - 1;
      inDegree.set(nxt, rem);
      if (rem === 0) queue.push(nxt);
    }
  }
  if (visited !== params.nodes.length) {
    return { ok: false, code: 'CYCLIC_DAG', error: 'Task graph contains a circular dependency and cannot execute.' };
  }

  // Verify every referenced agent belongs strictly to the caller's scope/workspace
  const uniqueAgentIds = Array.from(new Set(params.nodes.map((n) => n.agentId)));
  let agentCheck = supabaseAdmin
    .from('agents')
    .select('id')
    .eq('domain_scope', params.domainScope)
    .in('id', uniqueAgentIds);
  agentCheck = params.domainScope === 'workspace' && params.organizationId
    ? agentCheck.eq('organization_id', params.organizationId)
    : agentCheck.is('organization_id', null);
  const { data: validAgents, error: agErr } = await agentCheck;
  if (agErr || !validAgents || validAgents.length !== uniqueAgentIds.length) {
    return { ok: false, code: 'AGENT_SCOPE_MISMATCH', error: 'One or more task nodes reference an agent outside your authorized workspace.' };
  }

  // Idempotency lookup
  const { data: existing } = await supabaseAdmin
    .from('workforce_task_graphs')
    .select('id')
    .eq('domain_scope', params.domainScope)
    .eq('idempotency_key', params.idempotencyKey)
    .maybeSingle();
  if (existing?.id) return { ok: true, graphId: existing.id, deduplicated: true };

  // Atomic hierarchical budget check before admitting graph!
  const { data: budRes } = await supabaseAdmin.rpc('admit_workforce_budget_slot', {
    p_domain_scope: params.domainScope,
    p_organization_id: params.organizationId,
    p_team_id: params.teamId ?? null,
    p_agent_id: params.rootAgentId ?? null,
    p_credits: 0,
    p_provider_requests: 0,
    p_provider_tokens: 0,
    p_tool_calls: params.nodes.length,
  });
  if (budRes && (budRes as { admitted?: boolean }).admitted === false) {
    return {
      ok: false,
      code: String((budRes as { code?: string }).code || 'BUDGET_EXCEEDED'),
      error: `Workforce budget denied (${(budRes as { code?: string }).code || 'cap reached'}).`,
    };
  }

  const correlationId = crypto.randomUUID();
  const { data: graph, error: gErr } = await supabaseAdmin
    .from('workforce_task_graphs')
    .insert({
      domain_scope: params.domainScope,
      organization_id: params.organizationId,
      team_id: params.teamId ?? null,
      root_agent_id: params.rootAgentId ?? null,
      objective_id: params.objectiveId ?? null,
      correlation_id: correlationId,
      title: params.title.slice(0, 160),
      trigger_source: params.triggerSource || 'manual',
      idempotency_key: params.idempotencyKey,
      state: 'queued',
      max_delegation_depth: Math.min(5, Math.max(1, params.maxDelegationDepth ?? 3)),
      budget_credits: Math.max(0, params.budgetCredits ?? 25),
      snapshot_json: params.snapshot ?? {},
      created_by: params.actorUserId,
    })
    .select('id, correlation_id')
    .single();

  if (gErr?.code === '23505') {
    const { data: winner } = await supabaseAdmin
      .from('workforce_task_graphs')
      .select('id')
      .eq('domain_scope', params.domainScope)
      .eq('idempotency_key', params.idempotencyKey)
      .maybeSingle();
    if (winner?.id) return { ok: true, graphId: winner.id, deduplicated: true };
  }
  if (gErr || !graph) return { ok: false, code: 'GRAPH_INSERT_FAILED', error: gErr?.message || 'Could not enqueue graph.' };

  // Root nodes (no deps) start 'ready'; dependent nodes start 'pending'
  const nodeRows = params.nodes.map((n) => ({
    graph_id: graph.id,
    domain_scope: params.domainScope,
    organization_id: params.organizationId,
    node_key: n.nodeKey,
    title: n.title.slice(0, 160),
    agent_id: n.agentId,
    agent_version_id: n.agentVersionId ?? null,
    capability_id: n.capabilityId,
    is_external_mutation: Boolean(n.isExternalMutation),
    depends_on_keys: n.dependsOnKeys ?? [],
    input_redacted_json: (redactAuditValue(n.input ?? {}) as Record<string, unknown>) || {},
    state: (n.dependsOnKeys ?? []).length === 0 ? 'ready' : 'pending',
    max_attempts: Math.min(5, Math.max(1, n.maxAttempts ?? 3)),
  }));

  const { error: nErr } = await supabaseAdmin.from('workforce_task_nodes').insert(nodeRows);
  if (nErr) {
    await supabaseAdmin.from('workforce_task_graphs').update({ state: 'failed' }).eq('id', graph.id);
    return { ok: false, code: 'NODES_INSERT_FAILED', error: nErr.message };
  }

  for (const n of params.nodes) {
    await recordTypedAgentMessage({
      graphId: graph.id,
      domainScope: params.domainScope,
      organizationId: params.organizationId,
      correlationId: graph.correlation_id,
      fromAgentId: params.rootAgentId ?? null,
      toAgentId: n.agentId,
      messageType: 'task_assignment',
      payload: { nodeKey: n.nodeKey, capabilityId: n.capabilityId, title: n.title },
      delegationDepth: n.agentId === params.rootAgentId ? 0 : 1,
    });
  }

  return { ok: true, graphId: graph.id, deduplicated: false };
}

/**
 * Advances ready DAG nodes strictly through Unified Tool Gateway within bounded wall-clock budget.
 */
export async function runWorkforceStepBatch(params: {
  ctx: TrustedExecutionContext;
  workerId?: string;
  maxNodes?: number;
  deadlineMs?: number;
}): Promise<{
  processed: number;
  completed: number;
  awaitingApproval: number;
  quarantined: number;
  failed: number;
  recoveredLeases: Record<string, unknown> | null;
}> {
  if (!isSupabaseAdminConfigured) {
    return { processed: 0, completed: 0, awaitingApproval: 0, quarantined: 0, failed: 0, recoveredLeases: null };
  }

  // First sweep expired leases safely (quarantine external mutations, never blind retry!)
  const { data: recovered } = await supabaseAdmin.rpc('quarantine_expired_external_leases');

  const deadlineAt = Date.now() + Math.min(25_000, Math.max(3_000, params.deadlineMs ?? 20_000));
  const workerId = params.workerId || `wf-worker-${crypto.randomBytes(4).toString('hex')}`;

  const { data: claimed, error: claimErr } = await supabaseAdmin.rpc('claim_workforce_task_nodes', {
    p_worker_id: workerId,
    p_domain_scope: params.ctx.domainScope,
    p_organization_id: params.ctx.organizationId,
    p_limit: Math.min(10, Math.max(1, params.maxNodes ?? 5)),
    p_lease_seconds: 60,
  });
  if (claimErr) {
    console.error('[WorkforceRuntime] claim_workforce_task_nodes failed:', claimErr.code, claimErr.message);
  }

  const nodes = Array.isArray(claimed) ? (claimed as Array<Record<string, any>>) : [];
  let completed = 0;
  let awaitingApproval = 0;
  let quarantined = 0;
  let failed = 0;

  for (const node of nodes) {
    if (Date.now() > deadlineAt) break;

    const now = new Date().toISOString();
    // Re-check live pause scopes before invoking node!
    const paused = await isWorkforceScopePaused({
      domainScope: params.ctx.domainScope,
      organizationId: params.ctx.organizationId,
      checks: [
        { scopeKind: 'global', scopeRef: 'global' },
        ...(params.ctx.organizationId ? [{ scopeKind: 'organization' as const, scopeRef: params.ctx.organizationId }] : []),
        ...(node.agent_id ? [{ scopeKind: 'agent' as const, scopeRef: String(node.agent_id) }] : []),
      ],
    });
    if (paused.length > 0) {
      await supabaseAdmin
        .from('workforce_task_nodes')
        .update({ state: 'paused', lease_owner: null, lease_token: null, lease_expires_at: null, updated_at: now })
        .eq('id', node.id)
        .eq('lease_token', node.lease_token);
      continue;
    }

    await supabaseAdmin
      .from('workforce_task_graphs')
      .update({ state: 'running', started_at: now, updated_at: now })
      .eq('id', node.graph_id)
      .eq('state', 'queued');

    // Load parent graph metadata & enforce shared parent budget ceiling (Sec. 4 & Sec. 9!)
    const { data: parentGraph } = await supabaseAdmin
      .from('workforce_task_graphs')
      .select('id, root_agent_id, correlation_id, budget_credits, snapshot_json, state')
      .eq('id', node.graph_id)
      .maybeSingle();

    if (parentGraph?.state === 'cancelled' || parentGraph?.state === 'paused') {
      await supabaseAdmin
        .from('workforce_task_nodes')
        .update({ state: parentGraph.state === 'cancelled' ? 'cancelled' : 'paused', lease_owner: null, lease_token: null, lease_expires_at: null, updated_at: now })
        .eq('id', node.id)
        .eq('lease_token', node.lease_token);
      continue;
    }

    const prevSnap = (parentGraph?.snapshot_json && typeof parentGraph.snapshot_json === 'object')
      ? (parentGraph.snapshot_json as Record<string, unknown>)
      : {};
    const parentCreditsSpent = Number(prevSnap.creditsConsumed ?? 0);
    const parentCreditsLimit = Number(parentGraph?.budget_credits ?? 25);
    if (parentCreditsLimit >= 0 && parentCreditsSpent > parentCreditsLimit) {
      await supabaseAdmin
        .from('workforce_task_nodes')
        .update({ state: 'failed', error_code: 'PARENT_GRAPH_BUDGET_EXHAUSTED', error_message_redacted: 'Shared parent task graph budget exhausted.', lease_owner: null, lease_token: null, lease_expires_at: null, completed_at: now, updated_at: now })
        .eq('id', node.id)
        .eq('lease_token', node.lease_token);
      await supabaseAdmin
        .from('workforce_task_graphs')
        .update({ state: 'failed', updated_at: now })
        .eq('id', node.graph_id);
      failed++;
      continue;
    }

    // Gather structured results from completed predecessor dependencies (Sec. 4 handoff!)
    const depKeys = Array.isArray(node.depends_on_keys) ? node.depends_on_keys.map(String) : [];
    const upstreamOutputs: Record<string, unknown> = {};
    if (depKeys.length > 0) {
      const { data: depNodes } = await supabaseAdmin
        .from('workforce_task_nodes')
        .select('node_key, output_redacted_json, agent_id')
        .eq('graph_id', node.graph_id)
        .in('node_key', depKeys);
      for (const dn of depNodes || []) {
        upstreamOutputs[String(dn.node_key)] = dn.output_redacted_json ?? null;
      }
      await recordTypedAgentMessage({
        graphId: String(node.graph_id),
        domainScope: params.ctx.domainScope,
        organizationId: params.ctx.organizationId,
        correlationId: String(parentGraph?.correlation_id || params.ctx.correlationId),
        fromAgentId: depNodes?.[0]?.agent_id ? String(depNodes[0].agent_id) : null,
        toAgentId: node.agent_id ? String(node.agent_id) : null,
        messageType: 'context_reference',
        payload: { nodeKey: node.node_key, dependencyKeys: depKeys, handoffPresent: true },
        delegationDepth: node.agent_id === parentGraph?.root_agent_id ? 0 : 1,
      });
    }

    const gwRes = await executeCapability(
      {
        ...params.ctx,
        agentId: node.agent_id || params.ctx.agentId,
        agentVersionId: node.agent_version_id || params.ctx.agentVersionId,
        delegationDepth: node.agent_id === parentGraph?.root_agent_id ? 0 : 1,
        parentExecutionId: node.execution_id || undefined,
      },
      String(node.capability_id),
      node.input_redacted_json || {},
      {
        idempotencyKey: `wf:${node.graph_id}:${node.node_key}`,
        workerId,
      }
    );

    let nextState = 'failed';
    if (gwRes.ok && gwRes.verified) {
      nextState = 'completed';
      completed++;
    } else if (gwRes.status === 'approval_required') {
      nextState = 'awaiting_approval';
      awaitingApproval++;
    } else if (gwRes.status === 'unknown_external_outcome') {
      nextState = 'unknown_external_outcome';
      quarantined++;
    } else if (gwRes.status === 'retryable_failure' && !node.is_external_mutation && Number(node.attempts) < Number(node.max_attempts)) {
      nextState = 'retry_scheduled';
    } else {
      failed++;
    }

    // Only populate FK execution_id when the row exists in autopilot_executions (read fast-paths may be ephemeral)
    let persistedExecutionId: string | null = null;
    if (gwRes.executionId) {
      const { data: exCheck } = await supabaseAdmin
        .from('autopilot_executions')
        .select('id')
        .eq('id', gwRes.executionId)
        .maybeSingle();
      persistedExecutionId = exCheck?.id ? String(exCheck.id) : null;
    }

    // Lease-fenced write prevents stale workers from overwriting newer state!
    const { error: nodeUpdErr } = await supabaseAdmin
      .from('workforce_task_nodes')
      .update({
        state: nextState,
        execution_id: persistedExecutionId,
        approval_id: gwRes.approvalId || null,
        verified: Boolean(gwRes.verified),
        output_redacted_json: (redactAuditValue(gwRes.data ?? null) as Record<string, unknown>) ?? null,
        checkpoint_json: { lastStatus: gwRes.status, gatewayExecutionId: gwRes.executionId || null, completedAt: now },
        error_code: gwRes.errorCode ?? null,
        error_message_redacted: gwRes.errorMessage ? stripSecretsFromText(gwRes.errorMessage).slice(0, 300) : null,
        lease_owner: null,
        lease_token: null,
        lease_expires_at: null,
        next_attempt_at: nextState === 'retry_scheduled' ? new Date(Date.now() + 30_000 * Number(node.attempts || 1)).toISOString() : now,
        completed_at: nextState === 'completed' || nextState === 'failed' ? now : null,
        updated_at: now,
      })
      .eq('id', node.id)
      .eq('lease_token', node.lease_token);
    if (nodeUpdErr) {
      console.error('[WorkforceRuntime] node update failed:', nodeUpdErr.code, nodeUpdErr.message);
    }

    // Log typed inter-agent message
    await recordTypedAgentMessage({
      graphId: String(node.graph_id),
      domainScope: params.ctx.domainScope,
      organizationId: params.ctx.organizationId,
      correlationId: params.ctx.correlationId,
      fromAgentId: node.agent_id || null,
      messageType:
        nextState === 'completed'
          ? 'result_submission'
          : nextState === 'awaiting_approval'
          ? 'approval_request'
          : nextState === 'unknown_external_outcome'
          ? 'escalation'
          : 'failure',
      payload: { nodeKey: node.node_key, status: gwRes.status, verified: gwRes.verified, errorCode: gwRes.errorCode ?? null },
    });

    // Unblock dependent nodes ONLY after verified completion
    if (nextState === 'completed') {
      const { data: allNodes } = await supabaseAdmin
        .from('workforce_task_nodes')
        .select('id, node_key, agent_id, depends_on_keys, state, output_redacted_json')
        .eq('graph_id', node.graph_id);

      const stateByKey = new Map<string, string>();
      for (const n of allNodes || []) stateByKey.set(String(n.node_key), String(n.state));

      for (const candidate of allNodes || []) {
        if (candidate.state !== 'pending') continue;
        const deps = Array.isArray(candidate.depends_on_keys) ? candidate.depends_on_keys.map(String) : [];
        if (deps.length > 0 && deps.every((d) => stateByKey.get(d) === 'completed')) {
          await supabaseAdmin
            .from('workforce_task_nodes')
            .update({ state: 'ready', updated_at: now })
            .eq('id', candidate.id)
            .eq('state', 'pending');
        }
      }

      // Track shared parent budget consumption cumulatively (never multiplied by child delegation)
      let stepCredits = 0;
      if (gwRes.executionId) {
        const { data: resRow } = await supabaseAdmin
          .from('autopilot_budget_reservations')
          .select('settled_credits')
          .eq('execution_id', gwRes.executionId)
          .maybeSingle();
        stepCredits = Math.max(0, Number(resRow?.settled_credits ?? 0));
      }
      const nextCredits = parentCreditsSpent + stepCredits;
      const updatedSnap: Record<string, unknown> = {
        ...prevSnap,
        creditsConsumed: nextCredits,
        lastCompletedNode: node.node_key,
        lastUpstreamKeys: depKeys,
      };

      // Close graph with consolidated supervisor outcome when all nodes are terminal completed
      const allDone = (allNodes || []).every((n) => n.state === 'completed' || n.state === 'skipped');
      if (allDone) {
        const outcomeByNode: Record<string, unknown> = {};
        for (const n of allNodes || []) {
          outcomeByNode[String(n.node_key)] = {
            agentId: n.agent_id,
            state: n.state,
            hasOutput: Boolean(n.output_redacted_json),
          };
        }
        updatedSnap.supervisorOutcome = {
          completedAt: now,
          totalNodes: (allNodes || []).length,
          completedNodes: (allNodes || []).filter((n) => n.state === 'completed').length,
          creditsConsumed: nextCredits,
          nodes: outcomeByNode,
        };
        await recordTypedAgentMessage({
          graphId: String(node.graph_id),
          domainScope: params.ctx.domainScope,
          organizationId: params.ctx.organizationId,
          correlationId: String(parentGraph?.correlation_id || params.ctx.correlationId),
          fromAgentId: parentGraph?.root_agent_id ? String(parentGraph.root_agent_id) : (node.agent_id || null),
          messageType: 'completion',
          payload: updatedSnap.supervisorOutcome as Record<string, unknown>,
        });
        await supabaseAdmin
          .from('workforce_task_graphs')
          .update({ state: 'completed', snapshot_json: updatedSnap, completed_at: now, updated_at: now })
          .eq('id', node.graph_id);
      } else {
        await supabaseAdmin
          .from('workforce_task_graphs')
          .update({ snapshot_json: updatedSnap, updated_at: now })
          .eq('id', node.graph_id);
      }
    } else if (nextState === 'awaiting_approval') {
      await supabaseAdmin.from('workforce_task_graphs').update({ state: 'awaiting_approval', updated_at: now }).eq('id', node.graph_id);
    } else if (nextState === 'unknown_external_outcome') {
      await supabaseAdmin.from('workforce_task_graphs').update({ state: 'unknown_external_outcome', updated_at: now }).eq('id', node.graph_id);
    } else if (nextState === 'failed') {
      await supabaseAdmin.from('workforce_task_graphs').update({ state: 'failed', updated_at: now }).eq('id', node.graph_id);
    }
  }

  return {
    processed: nodes.length,
    completed,
    awaitingApproval,
    quarantined,
    failed,
    recoveredLeases: (recovered as Record<string, unknown>) || null,
  };
}

export async function controlWorkforceTaskGraph(params: {
  graphId: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
  action: 'pause' | 'resume' | 'cancel';
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseAdminConfigured) return { ok: false, error: 'Database unavailable.' };
  const now = new Date().toISOString();
  const nextGraphState = params.action === 'pause' ? 'paused' : params.action === 'resume' ? 'running' : 'cancelled';
  let q = supabaseAdmin.from('workforce_task_graphs').update({ state: nextGraphState, updated_at: now }).eq('id', params.graphId).eq('domain_scope', params.domainScope);
  q = params.domainScope === 'workspace' ? q.eq('organization_id', params.organizationId!) : q.is('organization_id', null);
  const { error } = await q;
  if (error) return { ok: false, error: error.message };

  if (params.action === 'cancel') {
    await supabaseAdmin
      .from('workforce_task_nodes')
      .update({ state: 'cancelled', lease_owner: null, lease_token: null, lease_expires_at: null, updated_at: now })
      .eq('graph_id', params.graphId)
      .in('state', ['pending', 'ready', 'retry_scheduled', 'paused', 'awaiting_approval']);
  } else if (params.action === 'pause') {
    await supabaseAdmin
      .from('workforce_task_nodes')
      .update({ state: 'paused', updated_at: now })
      .eq('graph_id', params.graphId)
      .in('state', ['ready', 'retry_scheduled']);
  } else {
    await supabaseAdmin
      .from('workforce_task_nodes')
      .update({ state: 'ready', updated_at: now })
      .eq('graph_id', params.graphId)
      .eq('state', 'paused');
  }
  return { ok: true };
}

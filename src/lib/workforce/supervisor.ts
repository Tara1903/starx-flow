/**
 * StarX Agentic Workforce V1 — Teams, Departments & Typed Supervisor Delegation Engine (M09)
 *
 * Security & efficiency guarantees:
 *  1. Strict DAG cycle prevention (Kahn topological sort) and max depth/task caps.
 *  2. Circular agent delegation detection (`A -> B -> A` rejected pre-execution).
 *  3. Privilege intersection: supervisor can NEVER grant child agents wider permissions.
 *  4. Typed 12-message protocol (zero uncontrolled agent-to-agent token-burning chat).
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { screenUntrustedContent } from '@/lib/autopilot/contextAndMemory';
import { validatePlanDag } from '@/lib/autopilot/planningEngine';
import { listAllAutopilotCapabilities } from '@/lib/autopilot/capabilityRegistry';
import { verifyDelegationNonEscalation } from './permissions';
import type { AutonomyLevel, AutopilotScope, PlanStepDraft } from '@/lib/autopilot/types';
import type { AgentMessageType } from './types';

export interface DelegationEdge {
  fromAgentId: string;
  toAgentId: string;
}

/**
 * Detects circular delegation paths (e.g. A -> B -> A) and enforces max depth.
 */
export function validateDelegationChain(
  edges: DelegationEdge[],
  rootAgentId: string,
  maxDepth = 3
): { valid: boolean; maxObservedDepth: number; error?: string } {
  const capped = Math.min(5, Math.max(1, maxDepth));
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    if (e.fromAgentId === e.toAgentId) {
      return { valid: false, maxObservedDepth: 0, error: `Self-delegation cycle detected on agent ${e.fromAgentId}.` };
    }
    const list = adj.get(e.fromAgentId) || [];
    list.push(e.toAgentId);
    adj.set(e.fromAgentId, list);
  }

  let maxObservedDepth = 0;
  const visiting = new Set<string>();
  const visited = new Set<string>();

  const dfs = (node: string, depth: number): string | null => {
    if (depth > capped) {
      return `Delegation depth (${depth}) exceeds maximum allowed ceiling (${capped}).`;
    }
    maxObservedDepth = Math.max(maxObservedDepth, depth);
    visiting.add(node);
    for (const nxt of adj.get(node) || []) {
      if (visiting.has(nxt)) {
        return `Circular delegation detected: ${node} -> ${nxt}.`;
      }
      const err = dfs(nxt, depth + 1);
      if (err) return err;
    }
    visiting.delete(node);
    visited.add(node);
    return null;
  };

  const rootErr = dfs(rootAgentId, 0);
  if (rootErr) return { valid: false, maxObservedDepth, error: rootErr };
  // Check disconnected subgraphs for cycles too
  for (const e of edges) {
    if (!visited.has(e.fromAgentId)) {
      const err = dfs(e.fromAgentId, 0);
      if (err) return { valid: false, maxObservedDepth, error: err };
    }
  }
  return { valid: true, maxObservedDepth };
}

export async function recordTypedAgentMessage(params: {
  graphId: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
  correlationId: string;
  parentExecutionId?: string | null;
  fromAgentId?: string | null;
  toAgentId?: string | null;
  toHumanUserId?: string | null;
  messageType: AgentMessageType;
  payload: Record<string, unknown>;
  provenance?: Record<string, unknown>;
  delegationDepth?: number;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  if (!isSupabaseAdminConfigured) return { ok: false, error: 'Database unavailable.' };

  // Enforce per-graph message budget to prevent infinite token/message loops
  const { data: graph } = await supabaseAdmin
    .from('workforce_task_graphs')
    .select('id, messages_count, max_messages')
    .eq('id', params.graphId)
    .maybeSingle();

  if (!graph) return { ok: false, error: 'Task graph not found.' };
  if (Number(graph.messages_count || 0) >= Number(graph.max_messages || 50)) {
    return { ok: false, error: 'COMMUNICATION_BUDGET_EXCEEDED' };
  }

  const safePayload = JSON.parse(screenUntrustedContent(JSON.stringify(params.payload)).sanitized === '[UNTRUSTED_CONTENT_FLAGGED: instruction-override pattern neutralized]'
    ? JSON.stringify({ flagged: true, notice: 'Payload screened for prompt-injection pattern.' })
    : JSON.stringify(params.payload));

  const { data, error } = await supabaseAdmin
    .from('workforce_agent_messages')
    .insert({
      graph_id: params.graphId,
      domain_scope: params.domainScope,
      organization_id: params.organizationId,
      correlation_id: params.correlationId,
      parent_execution_id: params.parentExecutionId ?? null,
      from_agent_id: params.fromAgentId ?? null,
      to_agent_id: params.toAgentId ?? null,
      to_human_user_id: params.toHumanUserId ?? null,
      message_type: params.messageType,
      payload_redacted_json: safePayload,
      provenance_json: params.provenance ?? {},
      delegation_depth: Math.min(5, Math.max(0, params.delegationDepth ?? 0)),
    })
    .select('id')
    .single();

  if (error || !data) return { ok: false, error: error?.message || 'Message insert failed.' };

  await supabaseAdmin
    .from('workforce_task_graphs')
    .update({ messages_count: Number(graph.messages_count || 0) + 1, updated_at: new Date().toISOString() })
    .eq('id', params.graphId);

  return { ok: true, id: data.id };
}

export interface SupervisorPlanNodeInput {
  nodeKey: string;
  title: string;
  agentId: string;
  agentAllowedTools: string[];
  agentAutonomy: AutonomyLevel;
  capabilityId: string;
  input: Record<string, unknown>;
  dependsOnKeys: string[];
  isExternalMutation?: boolean;
  riskClass: PlanStepDraft['riskClass'];
  requiresApproval: boolean;
}

export function validateSupervisorTaskGraph(params: {
  domainScope: AutopilotScope;
  supervisorAgentId: string;
  supervisorAllowedTools: string[];
  supervisorAutonomy: AutonomyLevel;
  maxTasks: number;
  maxDelegationDepth: number;
  nodes: SupervisorPlanNodeInput[];
}): {
  valid: boolean;
  errors: string[];
  orderedNodeKeys: string[];
  effectiveNodePermissions: Record<string, { allowedTools: string[]; autonomy: AutonomyLevel }>;
} {
  const errors: string[] = [];
  if (params.nodes.length === 0) {
    return { valid: false, errors: ['Task graph must contain at least one task node.'], orderedNodeKeys: [], effectiveNodePermissions: {} };
  }
  if (params.nodes.length > Math.min(100, params.maxTasks)) {
    errors.push(`Task count (${params.nodes.length}) exceeds limit (${params.maxTasks}).`);
  }

  const allowedCapIds = new Set(
    listAllAutopilotCapabilities()
      .filter((c) => c.supportedScopes.includes(params.domainScope) && c.riskClass !== 'class_d_prohibited')
      .map((c) => c.id)
  );

  const stepsForDag: PlanStepDraft[] = params.nodes.map((n) => ({
    id: n.nodeKey,
    title: n.title,
    capabilityId: n.capabilityId,
    input: n.input,
    dependsOn: n.dependsOnKeys,
    expectedEffect: n.title,
    riskClass: n.riskClass,
    requiresApproval: n.requiresApproval,
    estimatedCredits: 0,
  }));

  const dagCheck = validatePlanDag(stepsForDag, (id) => id.startsWith('mcp.') || id.startsWith('ext.') || allowedCapIds.has(id));
  if (!dagCheck.valid) errors.push(...dagCheck.errors);

  const delegationEdges: DelegationEdge[] = params.nodes
    .filter((n) => n.agentId !== params.supervisorAgentId)
    .map((n) => ({ fromAgentId: params.supervisorAgentId, toAgentId: n.agentId }));
  const delCheck = validateDelegationChain(delegationEdges, params.supervisorAgentId, params.maxDelegationDepth);
  if (!delCheck.valid && delCheck.error) errors.push(delCheck.error);

  const effectiveNodePermissions: Record<string, { allowedTools: string[]; autonomy: AutonomyLevel }> = {};
  for (const n of params.nodes) {
    const nonEsc = verifyDelegationNonEscalation({
      supervisorAllowedTools: params.supervisorAllowedTools,
      supervisorAutonomy: params.supervisorAutonomy,
      childAllowedTools: n.agentAllowedTools.length ? n.agentAllowedTools : [n.capabilityId],
      childAutonomy: n.agentAutonomy,
    });
    if (!nonEsc.effectiveChildTools.includes(n.capabilityId)) {
      errors.push(`Delegation escalation blocked on node "${n.nodeKey}" (${n.capabilityId} outside supervisor scope).`);
    }
    effectiveNodePermissions[n.nodeKey] = {
      allowedTools: nonEsc.effectiveChildTools,
      autonomy: nonEsc.effectiveChildAutonomy,
    };
  }

  return {
    valid: errors.length === 0,
    errors,
    orderedNodeKeys: dagCheck.orderedStepIds,
    effectiveNodePermissions,
  };
}

export async function createWorkforceTeam(params: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  actorUserId: string;
  name: string;
  description?: string;
  departmentKey?: string | null;
  industryTemplateKey?: string | null;
  supervisorAgentId?: string | null;
  memberAgentIds: Array<{ agentId: string; role: 'supervisor' | 'specialist' | 'reviewer' }>;
  allowedCapabilities?: string[];
  deniedCapabilities?: string[];
  maxDelegationDepth?: number;
  maxTasksPerRun?: number;
}): Promise<{ ok: true; team: Record<string, unknown> } | { ok: false; error: string }> {
  if (!isSupabaseAdminConfigured) return { ok: false, error: 'Database unavailable.' };
  if ((params.allowedCapabilities || []).includes('*')) {
    return { ok: false, error: 'Wildcard team capabilities are forbidden.' };
  }
  const { data: team, error } = await supabaseAdmin
    .from('workforce_teams')
    .insert({
      domain_scope: params.domainScope,
      organization_id: params.organizationId,
      name: params.name.trim().slice(0, 80),
      description: (params.description || '').slice(0, 400),
      department_key: params.departmentKey ?? null,
      industry_template_key: params.industryTemplateKey ?? null,
      supervisor_agent_id: params.supervisorAgentId ?? null,
      allowed_capabilities: params.allowedCapabilities ?? [],
      denied_capabilities: params.deniedCapabilities ?? [],
      max_delegation_depth: Math.min(5, Math.max(1, params.maxDelegationDepth ?? 3)),
      max_tasks_per_run: Math.min(100, Math.max(1, params.maxTasksPerRun ?? 25)),
      created_by: params.actorUserId,
    })
    .select('*')
    .single();
  if (error || !team) return { ok: false, error: error?.message || 'Team creation failed.' };

  if (params.memberAgentIds.length > 0) {
    await supabaseAdmin.from('workforce_team_members').insert(
      params.memberAgentIds.map((m) => ({
        team_id: team.id,
        agent_id: m.agentId,
        domain_scope: params.domainScope,
        organization_id: params.organizationId,
        team_role: m.role,
      }))
    );
  }
  return { ok: true, team };
}

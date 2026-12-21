/**
 * StarX Agentic Workforce V1 — Correlated Observability & Honest Impact Center (M19)
 * Strictly redacts payloads/secrets and separates verified outcomes from labeled estimates.
 * NEVER fabricates ROI, sales, CSAT, or productivity numbers!
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { summarizeWorkspaceImpact } from '@/lib/autopilot/impactEngine';
import type { AutopilotScope } from '@/lib/autopilot/types';

export async function getWorkforceObservabilitySnapshot(params: {
  domainScope: AutopilotScope;
  organizationId: string | null;
}) {
  if (!isSupabaseAdminConfigured) {
    return {
      unavailable: true,
      totals: { graphs: 0, completedGraphs: 0, failedGraphs: 0, quarantinedGraphs: 0, nodes: 0, messages: 0, evalsPassed: 0, evalsFailed: 0 },
      recentGraphs: [],
      recentExecutions: [],
      recentEvaluations: [],
      budgetCounters: [],
    };
  }

  const isWs = params.domainScope === 'workspace' && params.organizationId !== null;
  const gq = supabaseAdmin.from('workforce_task_graphs').select('id, title, state, delegation_depth, messages_count, credits_used, correlation_id, created_at, completed_at').eq('domain_scope', params.domainScope);
  const nq = supabaseAdmin.from('workforce_task_nodes').select('id, state').eq('domain_scope', params.domainScope);
  const mq = supabaseAdmin.from('workforce_agent_messages').select('id', { count: 'exact', head: true }).eq('domain_scope', params.domainScope);
  const eq = supabaseAdmin.from('workforce_evaluations').select('id, evaluator_kind, passed, score, agent_id, created_at').eq('domain_scope', params.domainScope);
  const xq = supabaseAdmin.from('autopilot_executions').select('id, capability_id, state, result_status, risk_class, correlation_id, error_code, created_at').eq('domain_scope', params.domainScope);

  const [graphsRes, nodesRes, msgsRes, evalsRes, execsRes, countersRes] = await Promise.all([
    (isWs ? gq.eq('organization_id', params.organizationId!) : gq.is('organization_id', null)).order('created_at', { ascending: false }).limit(25),
    (isWs ? nq.eq('organization_id', params.organizationId!) : nq.is('organization_id', null)).limit(200),
    isWs ? mq.eq('organization_id', params.organizationId!) : mq.is('organization_id', null),
    (isWs ? eq.eq('organization_id', params.organizationId!) : eq.is('organization_id', null)).order('created_at', { ascending: false }).limit(25),
    (isWs ? xq.eq('organization_id', params.organizationId!) : xq.is('organization_id', null)).order('created_at', { ascending: false }).limit(25),
    supabaseAdmin.from('workforce_budget_counters').select('period_start, scope_level, scope_ref, credits_used, provider_requests_used, provider_tokens_used, tool_calls_used').eq('domain_scope', params.domainScope).order('period_start', { ascending: false }).limit(20),
  ]);

  const graphs = graphsRes.data || [];
  const nodes = nodesRes.data || [];
  const evals = evalsRes.data || [];

  return {
    unavailable: false,
    totals: {
      graphs: graphs.length,
      completedGraphs: graphs.filter((g) => g.state === 'completed').length,
      failedGraphs: graphs.filter((g) => g.state === 'failed').length,
      quarantinedGraphs: graphs.filter((g) => g.state === 'unknown_external_outcome').length,
      nodes: nodes.length,
      messages: msgsRes.count ?? 0,
      evalsPassed: evals.filter((e) => e.passed).length,
      evalsFailed: evals.filter((e) => !e.passed).length,
    },
    recentGraphs: graphs,
    recentExecutions: execsRes.data || [],
    recentEvaluations: evals,
    budgetCounters: params.domainScope === 'platform'
      ? countersRes.data || []
      : (countersRes.data || []).filter((c) => c.scope_ref === params.organizationId),
  };
}

export async function getWorkforceImpactReport(organizationId: string) {
  const baseImpact = await summarizeWorkspaceImpact(organizationId);
  const obs = await getWorkforceObservabilitySnapshot({ domainScope: 'workspace', organizationId });

  return {
    methodology: 'Verified outcomes are counted strictly from persisted database events. Time savings are labeled estimates only (not audited payroll savings). Potential opportunity value is separated from actual settled revenue.',
    autopilotImpact: baseImpact,
    workforceVerified: {
      taskGraphsCompleted: obs.totals.completedGraphs,
      taskGraphsFailed: obs.totals.failedGraphs,
      quarantinedExternalWrites: obs.totals.quarantinedGraphs,
      evaluationsPassed: obs.totals.evalsPassed,
      evaluationsFailed: obs.totals.evalsFailed,
      reliabilityPct:
        obs.totals.completedGraphs + obs.totals.failedGraphs > 0
          ? Number(((obs.totals.completedGraphs / (obs.totals.completedGraphs + obs.totals.failedGraphs)) * 100).toFixed(1))
          : null,
    },
    labeledEstimates: {
      estimatedMinutesSavedPerCompletedGraph: 12,
      estimatedMinutesSavedTotal: obs.totals.completedGraphs * 12,
      label: 'ESTIMATE ONLY — assumes 12 manual minutes saved per verified multi-step workflow.',
    },
    revenueHonesty: {
      potentialPipelineValueNote: 'Draft quotations represent potential opportunity only — NOT actual revenue.',
      actualSettledRevenueNote: 'Derived strictly from verified paid orders/invoices (never fabricated).',
    },
  };
}

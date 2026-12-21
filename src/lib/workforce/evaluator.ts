/**
 * StarX Agentic Workforce V1 — Quality Assurance & Deterministic Evaluator (M19)
 * Enforces anti-self-certification: an AI agent's bare assertion NEVER counts as verification!
 * Uses deterministic checks for state, schema, permissions, math, and duplicate guards.
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import type { AutopilotScope } from '@/lib/autopilot/types';

export interface EvaluationCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export async function runDeterministicExecutionEvaluation(params: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  agentId?: string | null;
  graphId?: string | null;
  nodeId?: string | null;
  executionId?: string | null;
  actorUserId: string;
  outputData?: Record<string, unknown> | null;
  requiredFields?: string[];
  stateVerifiedByGateway: boolean;
  policyPassed: boolean;
  duplicateDetected?: boolean;
  arithmeticExpectedCents?: number;
  arithmeticActualCents?: number;
  missingInfoCount?: number;
}): Promise<{
  passed: boolean;
  score: number;
  checks: EvaluationCheck[];
  findings: string[];
  savedId?: string;
}> {
  const checks: EvaluationCheck[] = [];
  const findings: string[] = [];

  // 1. Independent Gateway verification (never trust model text!)
  checks.push({
    id: 'gateway_verified',
    label: 'Independent post-execution state verification',
    passed: params.stateVerifiedByGateway,
    detail: params.stateVerifiedByGateway ? 'Verified via deterministic readback/checker.' : 'Execution was NOT independently verified.',
  });
  if (!params.stateVerifiedByGateway) findings.push('Unverified execution cannot be marked business-outcome complete.');

  // 2. Policy compliance
  checks.push({
    id: 'policy_compliance',
    label: 'Hierarchical policy & permission intersection',
    passed: params.policyPassed,
    detail: params.policyPassed ? 'All policy gates passed.' : 'Policy violation detected.',
  });

  // 3. Duplicate guard
  const noDup = !params.duplicateDetected;
  checks.push({
    id: 'duplicate_guard',
    label: 'No duplicate mutation detected',
    passed: noDup,
    detail: noDup ? 'Unique idempotent effect confirmed.' : 'Duplicate action flagged.',
  });

  // 4. Schema completeness
  if (params.requiredFields && params.requiredFields.length > 0) {
    const missing = params.requiredFields.filter((f) => !(params.outputData && f in params.outputData && params.outputData[f] !== undefined && params.outputData[f] !== null));
    checks.push({
      id: 'schema_compliance',
      label: 'Required output fields present',
      passed: missing.length === 0,
      detail: missing.length === 0 ? 'All required fields present.' : `Missing fields: ${missing.join(', ')}`,
    });
    if (missing.length > 0) findings.push(`Output missing required field(s): ${missing.join(', ')}`);
  }

  // 5. Deterministic arithmetic check (when applicable)
  if (typeof params.arithmeticExpectedCents === 'number' && typeof params.arithmeticActualCents === 'number') {
    const mathOk = params.arithmeticExpectedCents === params.arithmeticActualCents;
    checks.push({
      id: 'deterministic_arithmetic',
      label: 'Exact integer-cent arithmetic verification',
      passed: mathOk,
      detail: mathOk ? `Matched ${params.arithmeticExpectedCents}¢` : `Mismatch: expected ${params.arithmeticExpectedCents}¢, got ${params.arithmeticActualCents}¢`,
    });
    if (!mathOk) findings.push('Deterministic arithmetic mismatch detected.');
  }

  // 6. Missing information disclosure
  if (typeof params.missingInfoCount === 'number') {
    checks.push({
      id: 'missing_info_check',
      label: 'No unflagged missing required inputs',
      passed: params.missingInfoCount === 0,
      detail: params.missingInfoCount === 0 ? 'Complete.' : `${params.missingInfoCount} required item(s) still missing.`,
    });
  }

  const passedCount = checks.filter((c) => c.passed).length;
  const score = checks.length > 0 ? Number((passedCount / checks.length).toFixed(3)) : 0;
  const passed = checks.every((c) => c.passed);

  let savedId: string | undefined;
  if (isSupabaseAdminConfigured) {
    const { data } = await supabaseAdmin
      .from('workforce_evaluations')
      .insert({
        domain_scope: params.domainScope,
        organization_id: params.organizationId,
        agent_id: params.agentId ?? null,
        graph_id: params.graphId ?? null,
        node_id: params.nodeId ?? null,
        execution_id: params.executionId ?? null,
        evaluator_kind: 'deterministic',
        passed,
        score,
        checks_json: checks,
        findings_json: findings,
        created_by: params.actorUserId,
      })
      .select('id')
      .maybeSingle();
    savedId = data?.id;
  }

  return { passed, score, checks, findings, savedId };
}

/**
 * StarX Autopilot — Atomic Budget Reservation & 9-Category Usage Attribution Controller
 * Enforces:
 *   1. Global background budget ceiling (prevents runaway platform expenditure).
 *   2. Per-organization monthly background budget ceiling.
 *   3. Per-role monthly budget ceiling (when invoked under an internal AI role).
 *   4. Per-objective budget & execution count ceiling (auto-pauses exhausted objectives).
 *   5. Strictly separates usage measurement from customer billing (preserves flat 1 credit/turn).
 *   6. Durable exhaustion notification to authorized operators.
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { stripSecretsFromText } from './contextAndMemory';
import type { AutopilotScope, UsageCategory } from './types';

export interface BudgetReservationResult {
  allowed: boolean;
  reservationId?: string;
  code?: string;
  reason?: string;
  billableToCustomer: boolean;
}

const NON_BILLABLE_CATEGORIES: ReadonlySet<UsageCategory> = new Set([
  'internal_platform',
  'evaluation',
  'proactive_investigation',
  'objective_monitoring',
  'recovery_execution',
]);

async function emitBudgetNotification(input: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  title: string;
  body: string;
  dedupeKey: string;
}) {
  if (!isSupabaseAdminConfigured) return;
  try {
    await supabaseAdmin.from('autopilot_notifications').upsert(
      {
        domain_scope: input.domainScope,
        organization_id: input.organizationId,
        severity: 'warning',
        category: 'budget',
        title: input.title.slice(0, 180),
        body: input.body.slice(0, 2000),
        deep_link: input.domainScope === 'platform' ? '/command/autopilot' : '/dashboard/autopilot',
        dedupe_key: input.dedupeKey,
      },
      { onConflict: 'domain_scope,dedupe_key', ignoreDuplicates: true }
    );
  } catch {
    // Non-fatal notification write
  }
}

export async function getBudgetUtilizationSnapshot(input: {
  domainScope: AutopilotScope;
  organizationId: string | null;
}) {
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const sinceIso = monthStart.toISOString();
  const utcMonthDate = sinceIso.slice(0, 10);
  const utcDayDate = new Date().toISOString().slice(0, 10);

  if (!isSupabaseAdminConfigured) {
    return {
      monthStartIso: sinceIso,
      utcMonthDate,
      utcDayDate,
      globalLimitCredits: 10000,
      orgLimitCredits: 500,
      globalUsedCredits: 0,
      orgUsedCredits: 0,
      globalMonthlyInvestigationsLimit: 1000,
      orgMonthlyInvestigationsLimit: 100,
      globalMonthlyInvestigationsUsed: 0,
      orgMonthlyInvestigationsUsed: 0,
      globalProviderRequestsLimit: 20000,
      orgProviderRequestsLimit: 2000,
      globalProviderRequestsUsed: 0,
      orgProviderRequestsUsed: 0,
      globalProviderTokensLimit: 20000000,
      orgProviderTokensLimit: 2000000,
      globalProviderTokensUsed: 0,
      orgProviderTokensUsed: 0,
      maxConcurrentExecutions: 5,
      billableProactiveEnabled: false,
      unavailable: true,
    };
  }

  const orgScopeKey = input.organizationId ? `org:${input.organizationId}` : null;
  const [limitsRes, globalUsageRes, orgUsageRes, globalCounterRes, orgCounterRes] = await Promise.all([
    supabaseAdmin.from('autopilot_budget_limits').select('*').limit(100),
    supabaseAdmin
      .from('autopilot_usage_attribution')
      .select('credits_measured')
      .gte('created_at', sinceIso)
      .limit(2000),
    input.organizationId
      ? supabaseAdmin
          .from('autopilot_usage_attribution')
          .select('credits_measured')
          .eq('organization_id', input.organizationId)
          .gte('created_at', sinceIso)
          .limit(1000)
      : Promise.resolve({ data: [] as Array<{ credits_measured: number }>, error: null }),
    supabaseAdmin
      .from('autopilot_investigation_counters')
      .select('used_count, provider_requests_used, provider_tokens_used')
      .eq('scope_key', 'global')
      .eq('period_kind', 'utc_month')
      .eq('period_start', utcMonthDate)
      .eq('detector_key', '*')
      .maybeSingle(),
    orgScopeKey
      ? supabaseAdmin
          .from('autopilot_investigation_counters')
          .select('used_count, provider_requests_used, provider_tokens_used')
          .eq('scope_key', orgScopeKey)
          .eq('period_kind', 'utc_month')
          .eq('period_start', utcMonthDate)
          .eq('detector_key', '*')
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const limits = limitsRes.data || [];
  const globalLimit = limits.find((l) => l.scope_key === 'global_background');
  const orgLimit =
    (input.organizationId && limits.find((l) => l.organization_id === input.organizationId)) ||
    limits.find((l) => l.scope_key === 'default_workspace_background');

  const globalUsed = (globalUsageRes.data || []).reduce((sum, r) => sum + Number(r.credits_measured || 0), 0);
  const orgUsed = (orgUsageRes.data || []).reduce((sum, r) => sum + Number(r.credits_measured || 0), 0);

  return {
    monthStartIso: sinceIso,
    utcMonthDate,
    utcDayDate,
    globalLimitCredits: Number(globalLimit?.monthly_background_credits ?? 10000),
    orgLimitCredits: Number(orgLimit?.monthly_background_credits ?? 500),
    globalUsedCredits: globalUsed,
    orgUsedCredits: orgUsed,
    globalMonthlyInvestigationsLimit: Number(globalLimit?.monthly_proactive_investigations ?? 1000),
    orgMonthlyInvestigationsLimit: Number(orgLimit?.monthly_proactive_investigations ?? 100),
    globalMonthlyInvestigationsUsed: Number(globalCounterRes.data?.used_count ?? 0),
    orgMonthlyInvestigationsUsed: Number(orgCounterRes.data?.used_count ?? 0),
    globalProviderRequestsLimit: Number(globalLimit?.monthly_provider_requests ?? 20000),
    orgProviderRequestsLimit: Number(orgLimit?.monthly_provider_requests ?? 2000),
    globalProviderRequestsUsed: Number(globalCounterRes.data?.provider_requests_used ?? 0),
    orgProviderRequestsUsed: Number(orgCounterRes.data?.provider_requests_used ?? 0),
    globalProviderTokensLimit: Number(globalLimit?.monthly_provider_tokens ?? 20000000),
    orgProviderTokensLimit: Number(orgLimit?.monthly_provider_tokens ?? 2000000),
    globalProviderTokensUsed: Number(globalCounterRes.data?.provider_tokens_used ?? 0),
    orgProviderTokensUsed: Number(orgCounterRes.data?.provider_tokens_used ?? 0),
    maxConcurrentExecutions: Number(
      (input.domainScope === 'platform' ? globalLimit?.max_concurrent_executions : orgLimit?.max_concurrent_executions) ?? 5
    ),
    billableProactiveEnabled: Boolean(orgLimit?.billable_proactive_enabled ?? false),
    unavailable: Boolean(limitsRes.error),
  };
}

/**
 * Pure deterministic budget ceiling evaluator (unit-testable with zero DB).
 */
export function evaluateBudgetCeilings(input: {
  reservedCredits: number;
  globalUsedCredits: number;
  globalLimitCredits: number;
  orgUsedCredits?: number;
  orgLimitCredits?: number;
  roleUsedCredits?: number;
  roleLimitCredits?: number;
  objectiveCreditsUsed?: number;
  objectiveCreditsLimit?: number;
  objectiveExecutionsUsed?: number;
  objectiveExecutionsLimit?: number;
  activeConcurrentExecutions?: number;
  maxConcurrentExecutions?: number;
}): { allowed: boolean; code?: string; reason?: string } {
  const reqCredits = Math.max(0, input.reservedCredits);
  if (
    typeof input.maxConcurrentExecutions === 'number' &&
    typeof input.activeConcurrentExecutions === 'number' &&
    input.activeConcurrentExecutions >= input.maxConcurrentExecutions
  ) {
    return {
      allowed: false,
      code: 'CONCURRENCY_LIMIT_REACHED',
      reason: `Concurrent execution cap reached (${input.activeConcurrentExecutions}/${input.maxConcurrentExecutions}).`,
    };
  }
  if (reqCredits > 0 && input.globalUsedCredits + reqCredits > input.globalLimitCredits) {
    return {
      allowed: false,
      code: 'GLOBAL_BUDGET_EXHAUSTED',
      reason: `Global monthly Autopilot background budget exhausted (${input.globalUsedCredits}/${input.globalLimitCredits} credits).`,
    };
  }
  if (
    reqCredits > 0 &&
    typeof input.orgLimitCredits === 'number' &&
    typeof input.orgUsedCredits === 'number' &&
    input.orgUsedCredits + reqCredits > input.orgLimitCredits
  ) {
    return {
      allowed: false,
      code: 'ORG_BUDGET_EXHAUSTED',
      reason: `Workspace monthly Autopilot budget exhausted (${input.orgUsedCredits}/${input.orgLimitCredits} credits).`,
    };
  }
  if (
    reqCredits > 0 &&
    typeof input.roleLimitCredits === 'number' &&
    typeof input.roleUsedCredits === 'number' &&
    input.roleUsedCredits + reqCredits > input.roleLimitCredits
  ) {
    return {
      allowed: false,
      code: 'ROLE_BUDGET_EXHAUSTED',
      reason: `AI role monthly budget exhausted (${input.roleUsedCredits}/${input.roleLimitCredits} credits).`,
    };
  }
  if (
    typeof input.objectiveCreditsLimit === 'number' &&
    typeof input.objectiveCreditsUsed === 'number' &&
    reqCredits > 0 &&
    input.objectiveCreditsUsed + reqCredits > input.objectiveCreditsLimit
  ) {
    return {
      allowed: false,
      code: 'OBJECTIVE_BUDGET_EXHAUSTED',
      reason: `Objective budget exhausted (${input.objectiveCreditsUsed}/${input.objectiveCreditsLimit} credits).`,
    };
  }
  if (
    typeof input.objectiveExecutionsLimit === 'number' &&
    typeof input.objectiveExecutionsUsed === 'number' &&
    input.objectiveExecutionsUsed + 1 > input.objectiveExecutionsLimit
  ) {
    return {
      allowed: false,
      code: 'OBJECTIVE_EXECUTION_LIMIT_REACHED',
      reason: `Objective execution limit reached (${input.objectiveExecutionsUsed}/${input.objectiveExecutionsLimit}).`,
    };
  }
  return { allowed: true };
}

/**
 * Reserves applicable budget atomically before executing an Autopilot operation.
 * Preserves interim safe commercial policy: proactive/monitoring/recovery/platform/evaluation
 * remain non-billable to customers until explicitly approved by founder.
 */
export async function reserveAutopilotBudget(input: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  objectiveId?: string | null;
  executionId?: string | null;
  agentRoleKey?: string | null;
  idempotencyKey: string;
  usageCategory: UsageCategory;
  reservedCredits: number;
  reservedTokens?: number;
  billableToCustomer?: boolean;
}): Promise<BudgetReservationResult> {
  // Never activate unapproved proactive/platform/evaluation customer charges
  const billableToCustomer =
    input.domainScope === 'workspace' &&
    !NON_BILLABLE_CATEGORIES.has(input.usageCategory) &&
    Boolean(input.billableToCustomer);

  if (!isSupabaseAdminConfigured) {
    return { allowed: true, reservationId: `mem:${input.idempotencyKey}`, billableToCustomer };
  }

  try {
    // 1. Idempotent reservation lookup (prevents double-reservation!)
    const existing = await supabaseAdmin
      .from('autopilot_budget_reservations')
      .select('id, status, billable_to_customer')
      .eq('idempotency_key', input.idempotencyKey)
      .maybeSingle();

    if (existing.data) {
      return {
        allowed: existing.data.status !== 'expired',
        reservationId: existing.data.id,
        billableToCustomer: Boolean(existing.data.billable_to_customer),
      };
    }

    const reqCredits = Math.max(0, Math.floor(input.reservedCredits));
    const snap = await getBudgetUtilizationSnapshot({
      domainScope: input.domainScope,
      organizationId: input.organizationId,
    });

    // Check active concurrency across running executions in scope
    let concQuery = supabaseAdmin
      .from('autopilot_executions')
      .select('id', { count: 'exact', head: true })
      .eq('domain_scope', input.domainScope)
      .eq('state', 'running');
    if (input.organizationId) concQuery = concQuery.eq('organization_id', input.organizationId);
    const concRes = await concQuery;

    // Optional objective & role ceilings
    let objRow: { budget_credits: number; credits_used: number; execution_limit: number; executions_used: number } | null = null;
    if (input.objectiveId) {
      const { data } = await supabaseAdmin
        .from('autopilot_objectives')
        .select('budget_credits, credits_used, execution_limit, executions_used')
        .eq('id', input.objectiveId)
        .maybeSingle();
      objRow = data ?? null;
    }

    let roleLimitCredits: number | undefined;
    let roleUsedCredits: number | undefined;
    if (input.organizationId && input.agentRoleKey && reqCredits > 0) {
      const { data: role } = await supabaseAdmin
        .from('autopilot_role_profiles')
        .select('budget_credits_monthly')
        .eq('organization_id', input.organizationId)
        .eq('role_key', input.agentRoleKey)
        .maybeSingle();
      if (role) {
        roleLimitCredits = Number(role.budget_credits_monthly);
        // Remediates F-04: filter role usage strictly by agent_role_key (never sum entire org!)
        const { data: roleUsage, error: roleUsageErr } = await supabaseAdmin
          .from('autopilot_usage_attribution')
          .select('credits_measured')
          .eq('organization_id', input.organizationId)
          .eq('agent_role_key', input.agentRoleKey)
          .gte('created_at', snap.monthStartIso)
          .limit(500);
        if (roleUsageErr) {
          return {
            allowed: false,
            code: 'ROLE_USAGE_UNAVAILABLE',
            reason: 'Role usage ledger unavailable; failing closed.',
            billableToCustomer,
          };
        }
        roleUsedCredits = (roleUsage || []).reduce((s, r) => s + Number(r.credits_measured || 0), 0);
      }
    }

    const check = evaluateBudgetCeilings({
      reservedCredits: reqCredits,
      globalUsedCredits: snap.globalUsedCredits,
      globalLimitCredits: snap.globalLimitCredits,
      orgUsedCredits: input.domainScope === 'workspace' ? snap.orgUsedCredits : undefined,
      orgLimitCredits: input.domainScope === 'workspace' ? snap.orgLimitCredits : undefined,
      roleUsedCredits,
      roleLimitCredits,
      objectiveCreditsUsed: objRow?.credits_used,
      objectiveCreditsLimit: objRow?.budget_credits,
      objectiveExecutionsUsed: objRow?.executions_used,
      objectiveExecutionsLimit: objRow?.execution_limit,
      activeConcurrentExecutions: concRes.error ? 0 : concRes.count ?? 0,
      maxConcurrentExecutions: snap.maxConcurrentExecutions,
    });

    if (!check.allowed) {
      // Auto-pause exhausted objective so it cannot spin indefinitely
      if (input.objectiveId && (check.code === 'OBJECTIVE_BUDGET_EXHAUSTED' || check.code === 'OBJECTIVE_EXECUTION_LIMIT_REACHED')) {
        await supabaseAdmin
          .from('autopilot_objectives')
          .update({ status: 'paused', updated_at: new Date().toISOString() })
          .eq('id', input.objectiveId)
          .in('status', ['active', 'monitoring', 'at_risk']);
      }
      await emitBudgetNotification({
        domainScope: input.domainScope,
        organizationId: input.organizationId,
        title: `Autopilot paused: ${check.code}`,
        body: check.reason || 'Budget or concurrency limit exhausted.',
        dedupeKey: `budget:${input.organizationId ?? 'global'}:${check.code}:${snap.monthStartIso.slice(0, 7)}`,
      });
      return {
        allowed: false,
        code: check.code,
        reason: check.reason,
        billableToCustomer,
      };
    }

    const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
    const { data, error } = await supabaseAdmin
      .from('autopilot_budget_reservations')
      .insert({
        domain_scope: input.domainScope,
        organization_id: input.organizationId,
        objective_id: input.objectiveId ?? null,
        execution_id: input.executionId ?? null,
        idempotency_key: input.idempotencyKey,
        usage_category: input.usageCategory,
        reserved_credits: reqCredits,
        reserved_tokens: Math.max(0, Math.floor(input.reservedTokens ?? 0)),
        billable_to_customer: billableToCustomer,
        status: 'reserved',
        expires_at: expiresAt,
      })
      .select('id')
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        const { data: winner } = await supabaseAdmin
          .from('autopilot_budget_reservations')
          .select('id, billable_to_customer')
          .eq('idempotency_key', input.idempotencyKey)
          .maybeSingle();
        return {
          allowed: true,
          reservationId: winner?.id ?? `dup:${input.idempotencyKey}`,
          billableToCustomer: Boolean(winner?.billable_to_customer ?? billableToCustomer),
        };
      }
      console.error('[AutopilotBudget] reservation insert failed', {
        code: error?.code ?? null,
        message: stripSecretsFromText(error?.message || 'unknown').slice(0, 200),
      });
      return {
        allowed: false,
        code: 'BUDGET_RESERVATION_UNAVAILABLE',
        reason: 'Could not persist atomic budget reservation.',
        billableToCustomer,
      };
    }

    return { allowed: true, reservationId: data.id, billableToCustomer };
  } catch (err) {
    console.error('[AutopilotBudget] reservation error', {
      message: stripSecretsFromText(err instanceof Error ? err.message : 'unknown').slice(0, 200),
    });
    return {
      allowed: false,
      code: 'BUDGET_RESERVATION_ERROR',
      reason: 'Budget check failed; execution halted fail-closed.',
      billableToCustomer,
    };
  }
}

export async function settleAutopilotBudget(input: {
  reservationId?: string;
  idempotencyKey: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
  objectiveId?: string | null;
  executionId?: string | null;
  agentId?: string | null;
  agentRoleKey?: string | null;
  teamId?: string | null;
  usageCategory: UsageCategory;
  capabilityId?: string;
  provider?: string;
  model?: string;
  promptTokens?: number;
  completionTokens?: number;
  settledCredits: number;
  outcome: 'settled' | 'released' | 'unknown_settlement';
  billableToCustomer: boolean;
}): Promise<void> {
  if (!isSupabaseAdminConfigured || !input.reservationId || input.reservationId.startsWith('mem:')) return;
  try {
    const tokens = (input.promptTokens ?? 0) + (input.completionTokens ?? 0);
    if (!input.reservationId.startsWith('dup:')) {
      await supabaseAdmin
        .from('autopilot_budget_reservations')
        .update({
          status: input.outcome,
          settled_credits: input.outcome === 'released' ? 0 : Math.max(0, Math.floor(input.settledCredits)),
          settled_tokens: input.outcome === 'released' ? 0 : tokens,
          updated_at: new Date().toISOString(),
        })
        .eq('id', input.reservationId)
        .eq('status', 'reserved');
    }

    if (input.outcome === 'settled') {
      const { data: insertedAttr } = await supabaseAdmin
        .from('autopilot_usage_attribution')
        .upsert(
          {
            domain_scope: input.domainScope,
            organization_id: input.organizationId,
            objective_id: input.objectiveId ?? null,
            execution_id: input.executionId ?? null,
            agent_id: input.agentId ?? null,
            agent_role_key: input.agentRoleKey ?? null,
            team_id: input.teamId ?? null,
            reservation_id: input.reservationId.startsWith('dup:') ? null : input.reservationId,
            usage_category: input.usageCategory,
            capability_id: input.capabilityId ?? null,
            provider: input.provider ?? null,
            model: input.model ?? null,
            prompt_tokens: input.promptTokens ?? 0,
            completion_tokens: input.completionTokens ?? 0,
            credits_measured: input.settledCredits,
            billable_to_customer: input.billableToCustomer,
            idempotency_key: `attr:${input.idempotencyKey}`,
          },
          { onConflict: 'idempotency_key', ignoreDuplicates: true }
        )
        .select('id')
        .maybeSingle();

      // Increment objective counters ONLY when attribution row was newly inserted (exact-once!)
      if (input.objectiveId && insertedAttr?.id) {
        for (let attempt = 0; attempt < 3; attempt++) {
          const { data: obj } = await supabaseAdmin
            .from('autopilot_objectives')
            .select('credits_used, executions_used, version')
            .eq('id', input.objectiveId)
            .maybeSingle();
          if (!obj) break;
          const { data: updated } = await supabaseAdmin
            .from('autopilot_objectives')
            .update({
              credits_used: Number(obj.credits_used || 0) + Math.max(0, Math.floor(input.settledCredits)),
              executions_used: Number(obj.executions_used || 0) + 1,
              version: Number(obj.version || 1) + 1,
              updated_at: new Date().toISOString(),
            })
            .eq('id', input.objectiveId)
            .eq('version', obj.version)
            .select('id')
            .maybeSingle();
          if (updated?.id) break;
        }
      }
    }
  } catch (err) {
    console.error('[AutopilotBudget] settlement error', {
      message: stripSecretsFromText(err instanceof Error ? err.message : 'unknown').slice(0, 200),
    });
  }
}

/**
 * Pure deterministic investigation-allowance evaluator (unit-testable with zero DB).
 */
export function evaluateInvestigationLimits(input: {
  dailyUsed: number;
  dailyLimit: number;
  orgMonthlyUsed?: number;
  orgMonthlyLimit?: number;
  globalMonthlyUsed: number;
  globalMonthlyLimit: number;
}): { allowed: boolean; code?: string; reason?: string } {
  if (input.globalMonthlyUsed + 1 > input.globalMonthlyLimit) {
    return {
      allowed: false,
      code: 'GLOBAL_MONTHLY_INVESTIGATION_LIMIT_REACHED',
      reason: `Global monthly proactive investigation cap reached (${input.globalMonthlyUsed}/${input.globalMonthlyLimit}).`,
    };
  }
  if (
    typeof input.orgMonthlyLimit === 'number' &&
    typeof input.orgMonthlyUsed === 'number' &&
    input.orgMonthlyUsed + 1 > input.orgMonthlyLimit
  ) {
    return {
      allowed: false,
      code: 'ORG_MONTHLY_INVESTIGATION_LIMIT_REACHED',
      reason: `Workspace monthly proactive investigation cap reached (${input.orgMonthlyUsed}/${input.orgMonthlyLimit}).`,
    };
  }
  if (input.dailyUsed + 1 > input.dailyLimit) {
    return {
      allowed: false,
      code: 'DETECTOR_DAILY_LIMIT_REACHED',
      reason: `Daily detector investigation cap reached (${input.dailyUsed}/${input.dailyLimit} UTC day).`,
    };
  }
  return { allowed: true };
}

export interface InvestigationAdmissionResult {
  admitted: boolean;
  deduplicated: boolean;
  code: string;
  dayBucket?: string;
  monthBucket?: string;
  used?: number;
  limit?: number;
}

/**
 * Atomically reserves one proactive investigation allowance via PostgreSQL SECURITY DEFINER RPC.
 * Prevents parallel cron workers or duplicate events from double-consuming quota.
 */
export async function admitAutopilotInvestigation(input: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  detectorKey: string;
  idempotencyKey: string;
  dailyLimit: number;
  orgMonthlyLimit: number;
  globalMonthlyLimit: number;
  nowIso?: string;
}): Promise<InvestigationAdmissionResult> {
  if (!isSupabaseAdminConfigured) {
    return { admitted: true, deduplicated: false, code: 'ADMITTED_MEM' };
  }
  try {
    const { data, error } = await supabaseAdmin.rpc('admit_autopilot_investigation', {
      p_domain_scope: input.domainScope,
      p_organization_id: input.organizationId,
      p_detector_key: input.detectorKey,
      p_idempotency_key: input.idempotencyKey,
      p_daily_limit: Math.max(0, Math.floor(input.dailyLimit)),
      p_org_monthly_limit: Math.max(0, Math.floor(input.orgMonthlyLimit)),
      p_global_monthly_limit: Math.max(0, Math.floor(input.globalMonthlyLimit)),
      p_now: input.nowIso ?? new Date().toISOString(),
    });
    if (error || !data || typeof data !== 'object') {
      console.error('[AutopilotBudget] admit_autopilot_investigation failed', {
        code: error?.code ?? null,
        message: stripSecretsFromText(error?.message || 'rpc_unavailable').slice(0, 200),
      });
      return { admitted: false, deduplicated: false, code: 'INVESTIGATION_LIMIT_STORE_UNAVAILABLE' };
    }
    const res = data as {
      admitted?: boolean;
      deduplicated?: boolean;
      code?: string;
      day_bucket?: string;
      month_bucket?: string;
      used?: number;
      limit?: number;
    };
    const admitted = Boolean(res.admitted);
    const deduplicated = Boolean(res.deduplicated);
    const code = String(res.code || (admitted ? 'ADMITTED' : 'DENIED'));

    if (!admitted && !deduplicated && code.includes('LIMIT_REACHED')) {
      const bucket = code.includes('DAILY') ? res.day_bucket : res.month_bucket;
      await emitBudgetNotification({
        domainScope: input.domainScope,
        organizationId: input.organizationId,
        title: `Investigation budget reached: ${code}`,
        body: `Proactive investigation for "${input.detectorKey}" halted cleanly (${res.used ?? '?'}/${res.limit ?? '?'}). Flat 1 credit/turn interactive billing is unchanged.`,
        dedupeKey: `invcap:${input.organizationId ?? 'global'}:${input.detectorKey}:${code}:${bucket ?? new Date().toISOString().slice(0, 10)}`,
      });
    }

    return {
      admitted,
      deduplicated,
      code,
      dayBucket: res.day_bucket,
      monthBucket: res.month_bucket,
      used: res.used,
      limit: res.limit,
    };
  } catch (err) {
    console.error('[AutopilotBudget] admit investigation error', {
      message: stripSecretsFromText(err instanceof Error ? err.message : 'unknown').slice(0, 200),
    });
    return { admitted: false, deduplicated: false, code: 'INVESTIGATION_LIMIT_ERROR' };
  }
}

export async function releaseAutopilotInvestigation(input: {
  domainScope: AutopilotScope;
  idempotencyKey: string;
}): Promise<boolean> {
  if (!isSupabaseAdminConfigured) return false;
  try {
    const { data, error } = await supabaseAdmin.rpc('release_autopilot_investigation', {
      p_domain_scope: input.domainScope,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error || !data) return false;
    return Boolean((data as { released?: boolean }).released);
  } catch {
    return false;
  }
}

/**
 * Atomic independent provider inference request & token admission (separate from abstract credits).
 */
export async function admitAutopilotProviderInference(input: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  idempotencyKey: string;
  estimatedTokens: number;
  nowIso?: string;
}): Promise<{ admitted: boolean; deduplicated: boolean; code: string }> {
  if (!isSupabaseAdminConfigured) {
    return { admitted: true, deduplicated: false, code: 'ADMITTED_MEM' };
  }
  try {
    const snap = await getBudgetUtilizationSnapshot({
      domainScope: input.domainScope,
      organizationId: input.organizationId,
    });
    const { data, error } = await supabaseAdmin.rpc('admit_autopilot_provider_inference', {
      p_domain_scope: input.domainScope,
      p_organization_id: input.organizationId,
      p_idempotency_key: input.idempotencyKey,
      p_estimated_tokens: Math.max(0, Math.floor(input.estimatedTokens)),
      p_org_req_limit: snap.orgProviderRequestsLimit,
      p_org_token_limit: snap.orgProviderTokensLimit,
      p_global_req_limit: snap.globalProviderRequestsLimit,
      p_global_token_limit: snap.globalProviderTokensLimit,
      p_now: input.nowIso ?? new Date().toISOString(),
    });
    if (error || !data) {
      return { admitted: false, deduplicated: false, code: 'PROVIDER_LIMIT_STORE_UNAVAILABLE' };
    }
    const res = data as { admitted?: boolean; deduplicated?: boolean; code?: string };
    const admitted = Boolean(res.admitted);
    const code = String(res.code || (admitted ? 'ADMITTED' : 'DENIED'));
    if (!admitted && !res.deduplicated && code.includes('LIMIT_REACHED')) {
      await emitBudgetNotification({
        domainScope: input.domainScope,
        organizationId: input.organizationId,
        title: `Provider ceiling reached: ${code}`,
        body: 'Autopilot paused optional LLM synthesis and fell back to deterministic responses without extra spend.',
        dedupeKey: `provcap:${input.organizationId ?? 'global'}:${code}:${snap.utcMonthDate}`,
      });
    }
    return { admitted, deduplicated: Boolean(res.deduplicated), code };
  } catch {
    return { admitted: false, deduplicated: false, code: 'PROVIDER_LIMIT_ERROR' };
  }
}

export async function recordAutopilotProviderTokens(input: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  actualTokensDelta: number;
  nowIso?: string;
}): Promise<void> {
  if (!isSupabaseAdminConfigured || input.actualTokensDelta === 0) return;
  try {
    await supabaseAdmin.rpc('record_autopilot_provider_tokens', {
      p_domain_scope: input.domainScope,
      p_organization_id: input.organizationId,
      p_actual_tokens_delta: Math.trunc(input.actualTokensDelta),
      p_now: input.nowIso ?? new Date().toISOString(),
    });
  } catch {
    // Non-fatal token delta reconciliation
  }
}

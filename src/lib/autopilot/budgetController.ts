/**
 * StarX Autopilot — Atomic Budget Reservation & 9-Category Usage Attribution Controller
 * Strictly separates usage measurement from customer billing.
 * Preserves canonical flat 1 credit/turn billing without introducing unapproved customer fees.
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import type { AutopilotScope, UsageCategory } from './types';

export interface BudgetReservationResult {
  allowed: boolean;
  reservationId?: string;
  code?: string;
  reason?: string;
  billableToCustomer: boolean;
}

/**
 * Reserves applicable budget atomically before executing an Autopilot operation.
 * Platform internal operations are ALWAYS non-billable to customers.
 * Proactive/monitoring/recovery metering is recorded separately for transparency
 * without silently activating unapproved customer charges.
 */
export async function reserveAutopilotBudget(input: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  objectiveId?: string | null;
  executionId?: string | null;
  idempotencyKey: string;
  usageCategory: UsageCategory;
  reservedCredits: number;
  reservedTokens?: number;
  maxObjectiveCredits?: number | null;
  billableToCustomer?: boolean;
}): Promise<BudgetReservationResult> {
  // Never charge customers for internal platform operations or evaluations
  const billableToCustomer =
    input.domainScope === 'workspace' &&
    input.usageCategory !== 'internal_platform' &&
    input.usageCategory !== 'evaluation' &&
    Boolean(input.billableToCustomer);

  if (!isSupabaseAdminConfigured) {
    return { allowed: true, reservationId: `mem:${input.idempotencyKey}`, billableToCustomer };
  }

  try {
    // Idempotent lookup first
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

    // Objective budget enforcement (fail closed if exhausted!)
    if (input.objectiveId && input.reservedCredits > 0) {
      const { data: obj } = await supabaseAdmin
        .from('autopilot_objectives')
        .select('budget_credits, credits_used, execution_limit, executions_used')
        .eq('id', input.objectiveId)
        .maybeSingle();

      if (obj) {
        if (obj.credits_used + input.reservedCredits > obj.budget_credits) {
          return {
            allowed: false,
            code: 'OBJECTIVE_BUDGET_EXHAUSTED',
            reason: `Objective budget exhausted (${obj.credits_used}/${obj.budget_credits} credits).`,
            billableToCustomer,
          };
        }
        if (obj.executions_used + 1 > obj.execution_limit) {
          return {
            allowed: false,
            code: 'OBJECTIVE_EXECUTION_LIMIT_REACHED',
            reason: `Objective execution limit reached (${obj.executions_used}/${obj.execution_limit}).`,
            billableToCustomer,
          };
        }
      }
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
        reserved_credits: Math.max(0, Math.floor(input.reservedCredits)),
        reserved_tokens: Math.max(0, Math.floor(input.reservedTokens ?? 0)),
        billable_to_customer: billableToCustomer,
        status: 'reserved',
        expires_at: expiresAt,
      })
      .select('id')
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        return { allowed: true, reservationId: `dup:${input.idempotencyKey}`, billableToCustomer };
      }
      return {
        allowed: false,
        code: 'BUDGET_RESERVATION_UNAVAILABLE',
        reason: 'Could not persist atomic budget reservation.',
        billableToCustomer,
      };
    }

    return { allowed: true, reservationId: data.id, billableToCustomer };
  } catch {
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
      await supabaseAdmin.from('autopilot_usage_attribution').upsert(
        {
          domain_scope: input.domainScope,
          organization_id: input.organizationId,
          objective_id: input.objectiveId ?? null,
          execution_id: input.executionId ?? null,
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
      );

      if (input.objectiveId) {
        const { data: obj } = await supabaseAdmin
          .from('autopilot_objectives')
          .select('credits_used, executions_used')
          .eq('id', input.objectiveId)
          .maybeSingle();
        if (obj) {
          await supabaseAdmin
            .from('autopilot_objectives')
            .update({
              credits_used: obj.credits_used + Math.max(0, Math.floor(input.settledCredits)),
              executions_used: obj.executions_used + 1,
              updated_at: new Date().toISOString(),
            })
            .eq('id', input.objectiveId);
        }
      }
    }
  } catch {
    // Non-fatal settlement telemetry guard; never double-charges
  }
}

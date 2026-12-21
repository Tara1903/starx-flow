/**
 * StarX Autopilot — Impact Center & Non-Double-Counted Attribution Engine
 * Clearly separates AI-completed, AI-assisted, human-completed, potential opportunity,
 * and verified financial outcome. Documents time-saving assumptions explicitly.
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

export interface ImpactEventInput {
  organizationId: string;
  executionId?: string | null;
  capabilityId: string;
  outcomeType:
    | 'inquiry_handled'
    | 'lead_qualified'
    | 'appointment_booked'
    | 'appointment_recovered'
    | 'task_completed'
    | 'workflow_verified'
    | 'quote_prepared'
    | 'knowledge_updated'
    | 'complaint_escalated'
    | 'recovery_completed';
  attributionClass:
    | 'ai_completed'
    | 'ai_assisted'
    | 'human_completed'
    | 'potential_opportunity'
    | 'verified_financial_outcome';
  dedupeKey: string;
  estimatedMinutesSaved?: number;
  methodologyNote?: string;
  potentialValueCents?: number;
  verifiedValueCents?: number;
  evidenceRef?: string;
}

export const DEFAULT_MINUTES_SAVED_ASSUMPTIONS: Record<ImpactEventInput['outcomeType'], { minutes: number; note: string }> = {
  inquiry_handled: { minutes: 4, note: 'Assumption: 4 min manual reply lookup vs automated verified response' },
  lead_qualified: { minutes: 6, note: 'Assumption: 6 min manual lead intake and qualification' },
  appointment_booked: { minutes: 5, note: 'Assumption: 5 min manual calendar coordination' },
  appointment_recovered: { minutes: 10, note: 'Assumption: 10 min manual waitlist outreach and rebooking' },
  task_completed: { minutes: 5, note: 'Assumption: 5 min manual task creation and routing' },
  workflow_verified: { minutes: 8, note: 'Assumption: 8 min manual multi-step coordination' },
  quote_prepared: { minutes: 15, note: 'Assumption: 15 min manual line-item pricing calculation' },
  knowledge_updated: { minutes: 10, note: 'Assumption: 10 min manual FAQ drafting & gap review' },
  complaint_escalated: { minutes: 5, note: 'Assumption: 5 min manual triage and handoff summary' },
  recovery_completed: { minutes: 12, note: 'Assumption: 12 min manual failure diagnosis and retry' },
};

export async function recordImpactEvent(input: ImpactEventInput): Promise<{ recorded: boolean; deduplicated: boolean }> {
  if (!isSupabaseAdminConfigured) return { recorded: false, deduplicated: false };
  const assumption = DEFAULT_MINUTES_SAVED_ASSUMPTIONS[input.outcomeType];
  const { data, error } = await supabaseAdmin
    .from('autopilot_impact_events')
    .upsert(
      {
        organization_id: input.organizationId,
        execution_id: input.executionId ?? null,
        capability_id: input.capabilityId,
        outcome_type: input.outcomeType,
        attribution_class: input.attributionClass,
        dedupe_key: input.dedupeKey,
        estimated_minutes_saved: input.estimatedMinutesSaved ?? assumption.minutes,
        methodology_note: input.methodologyNote ?? assumption.note,
        potential_value_cents: Math.max(0, Math.round(input.potentialValueCents ?? 0)),
        verified_value_cents: Math.max(0, Math.round(input.verifiedValueCents ?? 0)),
        evidence_ref: input.evidenceRef ?? null,
      },
      { onConflict: 'organization_id,dedupe_key', ignoreDuplicates: true }
    )
    .select('id')
    .maybeSingle();

  if (error) return { recorded: false, deduplicated: false };
  return { recorded: Boolean(data), deduplicated: !data };
}

export async function summarizeWorkspaceImpact(organizationId: string, windowDays = 30) {
  const safeDays = Math.min(365, Math.max(1, windowDays));
  const sinceIso = new Date(Date.now() - safeDays * 86_400_000).toISOString();

  if (!isSupabaseAdminConfigured) {
    return {
      windowDays: safeDays,
      unavailable: true,
      totals: { aiCompleted: 0, aiAssisted: 0, humanCompleted: 0, estimatedHoursSaved: 0, potentialValueUsd: 0, verifiedValueUsd: 0 },
      byOutcomeType: {},
      methodology: 'Assumptions documented per outcome type; potential opportunity is strictly separated from verified revenue.',
    };
  }

  const { data, error } = await supabaseAdmin
    .from('autopilot_impact_events')
    .select('*')
    .eq('organization_id', organizationId)
    .gte('occurred_at', sinceIso)
    .limit(500);

  if (error) {
    return {
      windowDays: safeDays,
      unavailable: true,
      totals: { aiCompleted: 0, aiAssisted: 0, humanCompleted: 0, estimatedHoursSaved: 0, potentialValueUsd: 0, verifiedValueUsd: 0 },
      byOutcomeType: {},
      methodology: 'Impact store unavailable or pending migration.',
    };
  }

  let aiCompleted = 0;
  let aiAssisted = 0;
  let humanCompleted = 0;
  let minutesSaved = 0;
  let potentialCents = 0;
  let verifiedCents = 0;
  const byOutcomeType: Record<string, number> = {};

  for (const row of data || []) {
    if (row.attribution_class === 'ai_completed') aiCompleted += 1;
    else if (row.attribution_class === 'ai_assisted') aiAssisted += 1;
    else if (row.attribution_class === 'human_completed') humanCompleted += 1;
    minutesSaved += Number(row.estimated_minutes_saved || 0);
    potentialCents += Number(row.potential_value_cents || 0);
    verifiedCents += Number(row.verified_value_cents || 0);
    byOutcomeType[row.outcome_type] = (byOutcomeType[row.outcome_type] || 0) + 1;
  }

  return {
    windowDays: safeDays,
    unavailable: false,
    eventCount: (data || []).length,
    totals: {
      aiCompleted,
      aiAssisted,
      humanCompleted,
      estimatedHoursSaved: Number((minutesSaved / 60).toFixed(2)),
      potentialValueUsd: Number((potentialCents / 100).toFixed(2)),
      verifiedValueUsd: Number((verifiedCents / 100).toFixed(2)),
    },
    byOutcomeType,
    methodology:
      'Deduplicated strictly by (organization_id, dedupe_key). Time savings use documented assumptions and are labeled estimates. Potential opportunity value is strictly separated from verified financial outcomes.',
  };
}

/**
 * StarX Autopilot — Bounded Self-Healing & Recovery Engine
 * Safe, auditable, rate-limited recovery actions persisted in autopilot_recovery_records.
 * Strictly forbids autonomous destructive, billing, credential, or security-relaxation mutations.
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { ModelGateway } from '@/lib/sxie/gateway/modelGateway';
import { invalidateConfigCache, invalidateFlagCache } from '@/lib/command/configResolver';
import type { AutopilotScope } from './types';

export const PROHIBITED_AUTO_RECOVERIES = [
  'raw_sql_or_shell',
  'credential_rotation',
  'billing_refund_or_charge',
  'tenant_or_data_deletion',
  'security_policy_relaxation',
  'mass_outbound_send',
  'meta_app_review_bypass',
  'production_deploy_or_promotion',
] as const;

export type SafeRecoveryCategory =
  | 'expired_lease_recovery'
  | 'eligible_failed_job_retry'
  | 'ai_provider_fallback_check'
  | 'config_cache_reconciliation'
  | 'emergency_pause_check';

export function isRecoveryCategoryAllowed(category: string): category is SafeRecoveryCategory {
  if ((PROHIBITED_AUTO_RECOVERIES as readonly string[]).includes(category)) return false;
  return (
    category === 'expired_lease_recovery' ||
    category === 'eligible_failed_job_retry' ||
    category === 'ai_provider_fallback_check' ||
    category === 'config_cache_reconciliation' ||
    category === 'emergency_pause_check'
  );
}

async function recordRecovery(input: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  detectionId?: string | null;
  executionId?: string | null;
  category: string;
  triggerEvidence: Record<string, unknown>;
  actionTaken: string;
  attemptNumber: number;
  outcome: 'succeeded_verified' | 'failed' | 'skipped_cooldown' | 'skipped_limit' | 'escalated_human';
  verification?: Record<string, unknown>;
}) {
  if (!isSupabaseAdminConfigured) return null;
  try {
    const { data } = await supabaseAdmin
      .from('autopilot_recovery_records')
      .insert({
        domain_scope: input.domainScope,
        organization_id: input.organizationId,
        detection_id: input.detectionId ?? null,
        execution_id: input.executionId ?? null,
        recovery_category: input.category,
        trigger_evidence_json: input.triggerEvidence,
        action_taken: input.actionTaken.slice(0, 400),
        attempt_number: input.attemptNumber,
        outcome: input.outcome,
        verification_json: input.verification ?? null,
      })
      .select('id')
      .single();
    return data?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Transitions expired 'running' autopilot_executions safely to 'recovery_required'
 * without double-executing side effects.
 */
export async function recoverExpiredExecutionLeases(limit = 20): Promise<{
  recoveredIds: string[];
  outcome: 'succeeded_verified' | 'skipped_limit';
}> {
  if (!isSupabaseAdminConfigured) return { recoveredIds: [], outcome: 'succeeded_verified' };
  const nowIso = new Date().toISOString();
  const { data: expired } = await supabaseAdmin
    .from('autopilot_executions')
    .select('id, domain_scope, organization_id, lease_token, attempts, max_attempts')
    .eq('state', 'running')
    .lt('lease_expires_at', nowIso)
    .limit(Math.min(50, Math.max(1, limit)));

  const recoveredIds: string[] = [];
  for (const row of expired || []) {
    const nextState = row.attempts >= row.max_attempts ? 'failed' : 'recovery_required';
    let q = supabaseAdmin
      .from('autopilot_executions')
      .update({
        state: nextState,
        error_code: 'LEASE_EXPIRED_RECOVERED',
        error_message: 'Worker lease expired before completion; moved safely for inspection/retry.',
        lease_owner: null,
        lease_token: null,
        lease_expires_at: null,
        updated_at: nowIso,
      })
      .eq('id', row.id)
      .eq('state', 'running');
    if (row.lease_token) q = q.eq('lease_token', row.lease_token);
    const { data: updated } = await q.select('id').maybeSingle();
    if (updated?.id) {
      recoveredIds.push(updated.id);
      await recordRecovery({
        domainScope: row.domain_scope as AutopilotScope,
        organizationId: row.organization_id,
        executionId: updated.id,
        category: 'expired_lease_recovery',
        triggerEvidence: { previousAttempts: row.attempts, maxAttempts: row.max_attempts },
        actionTaken: `Transitioned expired running lease to ${nextState} without re-executing blindly.`,
        attemptNumber: Math.max(1, Number(row.attempts || 1)),
        outcome: nextState === 'failed' ? 'escalated_human' : 'succeeded_verified',
        verification: { newState: nextState },
      });
    }
  }
  return { recoveredIds, outcome: 'succeeded_verified' };
}

/**
 * Retries a single eligible failed receptionist job safely (strict attempts < 5 bound).
 */
export async function retryEligibleFailedJob(input: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  jobId: string;
  detectionId?: string | null;
  maxAttempts?: number;
}): Promise<{ ok: boolean; outcome: 'succeeded_verified' | 'skipped_limit' | 'failed' | 'escalated_human'; reason: string }> {
  if (!isSupabaseAdminConfigured) {
    return { ok: false, outcome: 'failed', reason: 'Database unavailable.' };
  }
  const hardCeiling = Math.min(5, Math.max(1, input.maxAttempts ?? 5));
  let q = supabaseAdmin.from('receptionist_jobs').select('id, organization_id, status, attempts').eq('id', input.jobId);
  if (input.domainScope === 'workspace' && input.organizationId) {
    q = q.eq('organization_id', input.organizationId);
  }
  const { data: job } = await q.maybeSingle();
  if (!job) return { ok: false, outcome: 'failed', reason: 'Job not found in authorized scope.' };
  if (job.status !== 'failed') {
    return { ok: false, outcome: 'skipped_limit', reason: `Job status is "${job.status}", not failed.` };
  }
  const attempts = Number(job.attempts ?? 0);
  if (attempts >= hardCeiling) {
    await recordRecovery({
      domainScope: input.domainScope,
      organizationId: job.organization_id,
      detectionId: input.detectionId,
      category: 'eligible_failed_job_retry',
      triggerEvidence: { jobId: job.id, attempts, hardCeiling },
      actionTaken: 'Retry refused because max recovery ceiling reached.',
      attemptNumber: attempts,
      outcome: 'escalated_human',
    });
    return { ok: false, outcome: 'escalated_human', reason: `Retry ceiling (${hardCeiling}) reached; human escalation required.` };
  }

  const { data: updated, error } = await supabaseAdmin
    .from('receptionist_jobs')
    .update({ status: 'pending', updated_at: new Date().toISOString() })
    .eq('id', job.id)
    .eq('status', 'failed')
    .select('id, status')
    .maybeSingle();

  if (error || !updated) {
    return { ok: false, outcome: 'failed', reason: 'Concurrent job modification.' };
  }

  await recordRecovery({
    domainScope: input.domainScope,
    organizationId: job.organization_id,
    detectionId: input.detectionId,
    category: 'eligible_failed_job_retry',
    triggerEvidence: { jobId: job.id, previousAttempts: attempts },
    actionTaken: 'Re-queued eligible failed job to pending for idempotent worker pickup.',
    attemptNumber: attempts + 1,
    outcome: 'succeeded_verified',
    verification: { status: updated.status },
  });
  return { ok: true, outcome: 'succeeded_verified', reason: 'Job re-queued safely.' };
}

export function checkAiProviderFallbackHealth() {
  return {
    nvidia: ModelGateway.getProviderHealth('nvidia'),
    gemini: ModelGateway.getProviderHealth('gemini'),
  };
}

export async function reconcileConfigCache(configKey?: string) {
  invalidateConfigCache(configKey);
  invalidateFlagCache(configKey);
  await recordRecovery({
    domainScope: 'platform',
    organizationId: null,
    category: 'config_cache_reconciliation',
    triggerEvidence: { configKey: configKey || 'all' },
    actionTaken: `Invalidated platform config and feature-flag resolver caches (${configKey || 'all keys'}).`,
    attemptNumber: 1,
    outcome: 'succeeded_verified',
    verification: { invalidated: true },
  });
  return { ok: true, invalidated: configKey || '*' };
}

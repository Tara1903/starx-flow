/**
 * StarX Autopilot — Level 5 Proactive Intelligence Engine
 * Features:
 *   1. Deterministic workspace (8) & platform (5) anomaly detectors (ZERO LLM spinning on unchanged state).
 *   2. Fair resumable round-robin cursor scanning (autopilot_scheduler_state) — prevents workspace starvation!
 *   3. Overlap lease fencing (prevents concurrent cron ticks from duplicating work!).
 *   4. Bounded execution duration (deadlineMs) & per-tick workspace limit.
 *   5. Observable failure tracking (consecutive_failures, degraded status, critical notification at >=3).
 *   6. Due objective monitoring & bounded policy-gated notifications/escalations.
 *   7. Event-driven observation hook (handleAutopilotOperationalEvent).
 */

import crypto from 'node:crypto';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { ProactiveInsightsEngine } from '@/lib/sxie/intelligence/proactiveInsightsEngine';
import { listVaultCredentialsMetadata } from '@/lib/command/vault';
import { resolveFeatureFlag } from '@/lib/command/configResolver';
import {
  admitAutopilotInvestigation,
  releaseAutopilotInvestigation,
} from './budgetController';
import { recordObjectiveObservation } from './objectiveManager';
import type { AutopilotScope } from './types';

export interface DetectionCandidate {
  detectorKey: string;
  dedupeKey: string;
  sourceEvent: string;
  resourceType: string;
  resourceId?: string | null;
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  confidence: number;
  urgency: 'low' | 'normal' | 'high' | 'immediate';
  title: string;
  evidence: Record<string, unknown>;
  recommendedCapabilityId?: string | null;
  recommendedActionSummary: string;
}

export interface WorkspaceDetectionMetrics {
  organizationId: string;
  unansweredInquiries: number;
  staleLeads: number;
  openKnowledgeConflicts: number;
  openKnowledgeGaps: number;
  failedJobs: number;
  overdueTasks: number;
  recentCancellations: number;
  degradedChannels: number;
}

export interface PlatformDetectionMetrics {
  failedJobs: number;
  openIncidents: number;
  degradedVaultCredentials: number;
  degradedConfigs: number;
  stuckExecutions: number;
}

/**
 * Pure deterministic fair round-robin selector (unit-testable, zero DB).
 * Selects up to `maxBatch` orgs strictly after `cursorOrgId` in ascending UUID order, wrapping around.
 */
export function selectFairWorkspaceBatch(
  allOrgIds: string[],
  cursorOrgId: string | null,
  maxBatch: number
): { selected: string[]; nextCursor: string | null; wrapped: boolean } {
  const uniqueSorted = Array.from(new Set(allOrgIds.filter(Boolean))).sort();
  if (uniqueSorted.length === 0 || maxBatch <= 0) {
    return { selected: [], nextCursor: cursorOrgId, wrapped: false };
  }
  const startIdx = cursorOrgId ? uniqueSorted.findIndex((id) => id > cursorOrgId) : 0;
  const effectiveStart = startIdx === -1 ? 0 : startIdx;
  const wrapped = Boolean(cursorOrgId && startIdx === -1);

  const selected: string[] = [];
  for (let i = 0; i < Math.min(maxBatch, uniqueSorted.length); i++) {
    selected.push(uniqueSorted[(effectiveStart + i) % uniqueSorted.length]);
  }
  const lastPicked = selected[selected.length - 1] ?? null;
  return {
    selected,
    nextCursor: lastPicked === uniqueSorted[uniqueSorted.length - 1] ? null : lastPicked,
    wrapped,
  };
}

/**
 * Pure deterministic workspace anomaly evaluator (unit-testable, zero AI calls).
 */
export function evaluateWorkspaceDetections(m: WorkspaceDetectionMetrics): DetectionCandidate[] {
  const out: DetectionCandidate[] = [];
  const base = `workspace:${m.organizationId}`;

  if (m.openKnowledgeConflicts > 0) {
    out.push({
      detectorKey: 'open_knowledge_conflicts',
      dedupeKey: `${base}:open_knowledge_conflicts`,
      sourceEvent: 'scheduled_scan',
      resourceType: 'knowledge',
      severity: 'high',
      confidence: 0.98,
      urgency: 'high',
      title: `${m.openKnowledgeConflicts} unresolved knowledge conflict(s) detected`,
      evidence: { openKnowledgeConflicts: m.openKnowledgeConflicts },
      recommendedCapabilityId: 'business.knowledge.search',
      recommendedActionSummary: 'Review conflicting knowledge documents and approve the authoritative answer.',
    });
  }
  if (m.unansweredInquiries > 0) {
    out.push({
      detectorKey: 'unanswered_inquiries',
      dedupeKey: `${base}:unanswered_inquiries`,
      sourceEvent: 'scheduled_scan',
      resourceType: 'conversation',
      severity: m.unansweredInquiries >= 5 ? 'high' : 'medium',
      confidence: 0.95,
      urgency: m.unansweredInquiries >= 5 ? 'high' : 'normal',
      title: `${m.unansweredInquiries} customer inquiry/inquiries need attention`,
      evidence: { unansweredInquiries: m.unansweredInquiries },
      recommendedCapabilityId: 'business.inbox.escalate',
      recommendedActionSummary: 'Triage pending conversations in Unified Inbox or assign staff follow-up.',
    });
  }
  if (m.staleLeads > 0) {
    out.push({
      detectorKey: 'stale_leads',
      dedupeKey: `${base}:stale_leads`,
      sourceEvent: 'scheduled_scan',
      resourceType: 'lead',
      severity: m.staleLeads >= 10 ? 'high' : 'medium',
      confidence: 0.92,
      urgency: 'normal',
      title: `${m.staleLeads} active lead(s) untouched for more than 7 days`,
      evidence: { staleLeads: m.staleLeads },
      recommendedCapabilityId: 'business.crm.stale_leads',
      recommendedActionSummary: 'Inspect stale leads and draft approved follow-up tasks.',
    });
  }
  if (m.openKnowledgeGaps > 0) {
    out.push({
      detectorKey: 'open_knowledge_gaps',
      dedupeKey: `${base}:open_knowledge_gaps`,
      sourceEvent: 'scheduled_scan',
      resourceType: 'knowledge_gap',
      severity: 'medium',
      confidence: 0.9,
      urgency: 'normal',
      title: `${m.openKnowledgeGaps} recurring knowledge gap(s) unanswered`,
      evidence: { openKnowledgeGaps: m.openKnowledgeGaps },
      recommendedCapabilityId: 'business.knowledge.resolve_gap',
      recommendedActionSummary: 'Draft verified FAQ entries for recurring unanswered customer questions.',
    });
  }
  if (m.failedJobs > 0) {
    out.push({
      detectorKey: 'failed_jobs',
      dedupeKey: `${base}:failed_jobs`,
      sourceEvent: 'scheduled_scan',
      resourceType: 'job',
      severity: 'high',
      confidence: 0.99,
      urgency: 'high',
      title: `${m.failedJobs} failed background job(s) require attention`,
      evidence: { failedJobs: m.failedJobs },
      recommendedCapabilityId: 'business.continuity.check',
      recommendedActionSummary: 'Review failed jobs and schedule bounded idempotent retry if eligible.',
    });
  }
  if (m.overdueTasks > 0) {
    out.push({
      detectorKey: 'overdue_tasks',
      dedupeKey: `${base}:overdue_tasks`,
      sourceEvent: 'scheduled_scan',
      resourceType: 'task',
      severity: m.overdueTasks >= 5 ? 'high' : 'low',
      confidence: 0.96,
      urgency: 'normal',
      title: `${m.overdueTasks} overdue workspace task(s)`,
      evidence: { overdueTasks: m.overdueTasks },
      recommendedCapabilityId: 'business.health.inspect',
      recommendedActionSummary: 'Review overdue tasks and reassign or reschedule priorities.',
    });
  }
  if (m.recentCancellations >= 3) {
    out.push({
      detectorKey: 'cancellation_spike',
      dedupeKey: `${base}:cancellation_spike`,
      sourceEvent: 'scheduled_scan',
      resourceType: 'appointment',
      severity: 'medium',
      confidence: 0.85,
      urgency: 'normal',
      title: `${m.recentCancellations} cancelled appointment(s) in the last 7 days`,
      evidence: { recentCancellations: m.recentCancellations },
      recommendedCapabilityId: 'business.waitlist.match',
      recommendedActionSummary: 'Match eligible consented waiting-list customers to recover open capacity.',
    });
  }
  if (m.degradedChannels > 0) {
    out.push({
      detectorKey: 'degraded_channels',
      dedupeKey: `${base}:degraded_channels`,
      sourceEvent: 'scheduled_scan',
      resourceType: 'integration',
      severity: 'high',
      confidence: 0.97,
      urgency: 'high',
      title: `${m.degradedChannels} connected channel(s) expired, revoked, or errored`,
      evidence: { degradedChannels: m.degradedChannels },
      recommendedCapabilityId: 'business.continuity.check',
      recommendedActionSummary: 'Reconnect degraded external channels in Integrations.',
    });
  }

  return out;
}

/**
 * Pure deterministic platform anomaly evaluator (unit-testable, zero AI calls).
 */
export function evaluatePlatformDetections(m: PlatformDetectionMetrics): DetectionCandidate[] {
  const out: DetectionCandidate[] = [];
  if (m.openIncidents > 0) {
    out.push({
      detectorKey: 'platform_open_incidents',
      dedupeKey: 'platform:global:open_incidents',
      sourceEvent: 'scheduled_scan',
      resourceType: 'incident',
      severity: 'critical',
      confidence: 0.99,
      urgency: 'immediate',
      title: `${m.openIncidents} open platform incident(s)`,
      evidence: { openIncidents: m.openIncidents },
      recommendedCapabilityId: 'command.security.analyze_incidents',
      recommendedActionSummary: 'Review incident severity, impact scope, and remediation owner in Infrastructure.',
    });
  }
  if (m.failedJobs > 0) {
    out.push({
      detectorKey: 'platform_failed_jobs',
      dedupeKey: 'platform:global:failed_jobs',
      sourceEvent: 'scheduled_scan',
      resourceType: 'job',
      severity: 'high',
      confidence: 0.98,
      urgency: 'high',
      title: `${m.failedJobs} failed receptionist job(s) across fleet`,
      evidence: { failedJobs: m.failedJobs },
      recommendedCapabilityId: 'command.infra.replay_job',
      recommendedActionSummary: 'Inspect eligible failed jobs (attempts < 5) for safe bounded replay.',
    });
  }
  if (m.degradedVaultCredentials > 0) {
    out.push({
      detectorKey: 'platform_degraded_vault_probes',
      dedupeKey: 'platform:global:degraded_vault_probes',
      sourceEvent: 'scheduled_scan',
      resourceType: 'vault',
      severity: 'high',
      confidence: 0.95,
      urgency: 'high',
      title: `${m.degradedVaultCredentials} Tier 1 vault credential(s) failed probe or degraded`,
      evidence: { degradedVaultCredentials: m.degradedVaultCredentials },
      recommendedCapabilityId: 'command.vault.metadata',
      recommendedActionSummary: 'Inspect redacted Vault credential metadata and schedule authorized rotation.',
    });
  }
  if (m.degradedConfigs > 0) {
    out.push({
      detectorKey: 'platform_config_drift',
      dedupeKey: 'platform:global:config_drift',
      sourceEvent: 'scheduled_scan',
      resourceType: 'config',
      severity: 'medium',
      confidence: 0.94,
      urgency: 'normal',
      title: `${m.degradedConfigs} platform config entry/entries in degraded stage`,
      evidence: { degradedConfigs: m.degradedConfigs },
      recommendedCapabilityId: 'command.config.list',
      recommendedActionSummary: 'Review degraded configuration entries and roll back to previous verified version.',
    });
  }
  if (m.stuckExecutions > 0) {
    out.push({
      detectorKey: 'platform_stuck_executions',
      dedupeKey: 'platform:global:stuck_executions',
      sourceEvent: 'scheduled_scan',
      resourceType: 'execution',
      severity: 'high',
      confidence: 0.99,
      urgency: 'high',
      title: `${m.stuckExecutions} Autopilot execution lease(s) expired while running`,
      evidence: { stuckExecutions: m.stuckExecutions },
      recommendedCapabilityId: 'command.infra.health',
      recommendedActionSummary: 'Run bounded expired-lease recovery to move stale runs to recovery_required.',
    });
  }
  return out;
}

async function emitProactiveNotification(input: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  severity: 'info' | 'warning' | 'high' | 'critical';
  category: 'proactive' | 'escalation' | 'scheduler';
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
        severity: input.severity,
        category: input.category,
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

async function persistDetections(
  domainScope: AutopilotScope,
  organizationId: string | null,
  candidates: DetectionCandidate[],
  options?: { eventIdempotencyKey?: string; nowIso?: string }
): Promise<{
  createdOrUpdated: number;
  skippedCooldownOrSuppressed: number;
  duplicatesSkipped: number;
  budgetExhausted: number;
  blockedReasons: string[];
}> {
  if (!isSupabaseAdminConfigured || candidates.length === 0) {
    return { createdOrUpdated: 0, skippedCooldownOrSuppressed: 0, duplicatesSkipped: 0, budgetExhausted: 0, blockedReasons: [] };
  }

  let createdOrUpdated = 0;
  let skippedCooldownOrSuppressed = 0;
  let duplicatesSkipped = 0;
  let budgetExhausted = 0;
  const blockedReasons: string[] = [];
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const utcDay = nowIso.slice(0, 10);

  let polQuery = supabaseAdmin
    .from('autopilot_detection_policies')
    .select('detector_key, enabled, cooldown_minutes, max_investigations_per_day')
    .eq('domain_scope', domainScope);
  polQuery = organizationId
    ? polQuery.eq('organization_id', organizationId)
    : polQuery.is('organization_id', null);
  const [{ data: policies }, { data: budgetLimits }] = await Promise.all([
    polQuery,
    supabaseAdmin
      .from('autopilot_budget_limits')
      .select('scope_key, organization_id, monthly_proactive_investigations')
      .limit(100),
  ]);

  const policyMap = new Map<string, { enabled: boolean; cooldownMinutes: number; maxPerDay: number }>();
  for (const p of policies || []) {
    policyMap.set(p.detector_key, {
      enabled: Boolean(p.enabled),
      cooldownMinutes: Number(p.cooldown_minutes || 60),
      maxPerDay: Number(p.max_investigations_per_day ?? 10),
    });
  }
  const limitRows = budgetLimits || [];
  const globalLimitRow = limitRows.find((l) => l.scope_key === 'global_background');
  const orgLimitRow =
    (organizationId && limitRows.find((l) => l.organization_id === organizationId)) ||
    limitRows.find((l) => l.scope_key === 'default_workspace_background');
  const globalMonthlyLimit = Number(globalLimitRow?.monthly_proactive_investigations ?? 1000);
  const orgMonthlyLimit = Number(orgLimitRow?.monthly_proactive_investigations ?? 100);

  for (const c of candidates) {
    const pol = policyMap.get(c.detectorKey);
    if (pol && !pol.enabled) {
      skippedCooldownOrSuppressed += 1;
      continue;
    }

    const { data: existing } = await supabaseAdmin
      .from('autopilot_detections')
      .select('id, status, occurrence_count, cooldown_until')
      .eq('domain_scope', domainScope)
      .eq('dedupe_key', c.dedupeKey)
      .maybeSingle();

    if (existing) {
      if (existing.status === 'suppressed' || existing.status === 'dismissed') {
        skippedCooldownOrSuppressed += 1;
        continue;
      }
      if (existing.cooldown_until && Date.parse(existing.cooldown_until) > nowMs) {
        skippedCooldownOrSuppressed += 1;
        continue;
      }
    }

    // Atomic database-backed admission (enforces daily detector, org monthly, global monthly, and event dedupe)
    const admissionKey =
      options?.eventIdempotencyKey ??
      `${c.dedupeKey}:${utcDay}:${existing ? Number(existing.occurrence_count || 1) : 0}`;
    const admission = await admitAutopilotInvestigation({
      domainScope,
      organizationId,
      detectorKey: c.detectorKey,
      idempotencyKey: admissionKey,
      dailyLimit: pol?.maxPerDay ?? 10,
      orgMonthlyLimit,
      globalMonthlyLimit,
      nowIso,
    });

    if (!admission.admitted) {
      if (admission.deduplicated) {
        duplicatesSkipped += 1;
      } else {
        budgetExhausted += 1;
        blockedReasons.push(`${c.detectorKey}:${admission.code}`);
        if (
          admission.code === 'GLOBAL_MONTHLY_INVESTIGATION_LIMIT_REACHED' ||
          admission.code === 'ORG_MONTHLY_INVESTIGATION_LIMIT_REACHED'
        ) {
          break; // Stop remaining candidates for this exhausted scope; fair scheduler continues other orgs!
        }
      }
      continue;
    }

    if (existing) {
      const cooldownUntil = new Date(nowMs + (pol?.cooldownMinutes ?? 60) * 60_000).toISOString();
      const { error } = await supabaseAdmin
        .from('autopilot_detections')
        .update({
          severity: c.severity,
          urgency: c.urgency,
          title: c.title,
          evidence_json: c.evidence,
          recommended_capability_id: c.recommendedCapabilityId ?? null,
          recommended_action_summary: c.recommendedActionSummary,
          occurrence_count: Number(existing.occurrence_count || 1) + 1,
          cooldown_until: cooldownUntil,
          last_observed_at: nowIso,
          status: existing.status === 'resolved' ? 'open' : existing.status,
        })
        .eq('id', existing.id);
      if (error) {
        await releaseAutopilotInvestigation({ domainScope, idempotencyKey: admissionKey });
      } else {
        createdOrUpdated += 1;
      }
    } else {
      const cooldownUntil = new Date(nowMs + (pol?.cooldownMinutes ?? 60) * 60_000).toISOString();
      const { error } = await supabaseAdmin.from('autopilot_detections').insert({
        domain_scope: domainScope,
        organization_id: organizationId,
        detector_key: c.detectorKey,
        dedupe_key: c.dedupeKey,
        source_event: c.sourceEvent,
        resource_type: c.resourceType,
        resource_id: c.resourceId ?? null,
        severity: c.severity,
        confidence: c.confidence,
        urgency: c.urgency,
        title: c.title,
        evidence_json: c.evidence,
        recommended_capability_id: c.recommendedCapabilityId ?? null,
        recommended_action_summary: c.recommendedActionSummary,
        status: 'open',
        cooldown_until: cooldownUntil,
        first_observed_at: nowIso,
        last_observed_at: nowIso,
      });
      if (!error) {
        createdOrUpdated += 1;
        if (c.severity === 'high' || c.severity === 'critical') {
          await emitProactiveNotification({
            domainScope,
            organizationId,
            severity: c.severity,
            category: c.severity === 'critical' ? 'escalation' : 'proactive',
            title: c.title,
            body: c.recommendedActionSummary,
            dedupeKey: `det:${c.dedupeKey}`,
          });
        }
      } else {
        await releaseAutopilotInvestigation({ domainScope, idempotencyKey: admissionKey });
      }
    }
  }

  return { createdOrUpdated, skippedCooldownOrSuppressed, duplicatesSkipped, budgetExhausted, blockedReasons };
}

/**
 * Event-driven observation hook (e.g., appointment cancelled -> waitlist recovery detection,
 * failed job -> bounded recovery alert) without waiting for a user chat turn or cron poll.
 */
export async function handleAutopilotOperationalEvent(input: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  eventType: 'appointment_cancelled' | 'job_failed' | 'inquiry_unanswered' | 'lead_stale' | 'config_degraded' | 'incident_opened';
  resourceType: string;
  resourceId: string;
  title: string;
  recommendedActionSummary: string;
  recommendedCapabilityId?: string;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  evidence?: Record<string, unknown>;
  eventIdempotencyKey?: string;
}) {
  const dedupeKey = `${input.domainScope}:${input.organizationId ?? 'global'}:event:${input.eventType}:${input.resourceId}`;
  const candidate: DetectionCandidate = {
    detectorKey: `event_${input.eventType}`,
    dedupeKey,
    sourceEvent: input.eventType,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    severity: input.severity ?? (input.eventType === 'incident_opened' ? 'critical' : 'medium'),
    confidence: 0.99,
    urgency: input.eventType === 'incident_opened' ? 'immediate' : 'normal',
    title: input.title,
    evidence: input.evidence ?? { resourceId: input.resourceId },
    recommendedCapabilityId: input.recommendedCapabilityId ?? null,
    recommendedActionSummary: input.recommendedActionSummary,
  };
  return persistDetections(input.domainScope, input.organizationId, [candidate], {
    eventIdempotencyKey: input.eventIdempotencyKey ?? dedupeKey,
  });
}

function metricValueForKey(metricKey: string, m: WorkspaceDetectionMetrics): number | null {
  switch (metricKey) {
    case 'unanswered_inquiries': return m.unansweredInquiries;
    case 'stale_leads': return m.staleLeads;
    case 'open_knowledge_gaps': return m.openKnowledgeGaps;
    case 'open_knowledge_conflicts': return m.openKnowledgeConflicts;
    case 'failed_jobs': return m.failedJobs;
    case 'overdue_tasks': return m.overdueTasks;
    case 'recent_cancellations': return m.recentCancellations;
    case 'degraded_channels': return m.degradedChannels;
    default: return null;
  }
}

export async function runWorkspaceProactiveScan(organizationId: string) {
  if (!isSupabaseAdminConfigured) {
    return { organizationId, candidates: [] as DetectionCandidate[], createdOrUpdated: 0, skipped: 0, objectivesEvaluated: 0, unavailable: true };
  }

  const nowIso = new Date().toISOString();
  const staleCutoff = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [unanswered, stale, conflicts, gaps, failedJobs, overdueTasks, cancellations, channels] = await Promise.all([
    supabaseAdmin
      .from('conversations')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('status', 'needs_attention'),
    supabaseAdmin
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .not('status', 'in', '("converted","lost")')
      .lt('updated_at', staleCutoff),
    supabaseAdmin
      .from('workspace_knowledge_conflicts')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('status', 'open'),
    supabaseAdmin
      .from('workspace_knowledge_gaps')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('status', 'open'),
    supabaseAdmin
      .from('receptionist_jobs')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('status', 'failed'),
    supabaseAdmin
      .from('tasks')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .neq('status', 'completed')
      .lt('due_date', nowIso),
    supabaseAdmin
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('status', 'cancelled')
      .gte('updated_at', staleCutoff),
    supabaseAdmin
      .from('connected_accounts')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .in('status', ['expired', 'revoked', 'error']),
  ]);

  const metrics: WorkspaceDetectionMetrics = {
    organizationId,
    unansweredInquiries: unanswered.error ? 0 : unanswered.count ?? 0,
    staleLeads: stale.error ? 0 : stale.count ?? 0,
    openKnowledgeConflicts: conflicts.error ? 0 : conflicts.count ?? 0,
    openKnowledgeGaps: gaps.error ? 0 : gaps.count ?? 0,
    failedJobs: failedJobs.error ? 0 : failedJobs.count ?? 0,
    overdueTasks: overdueTasks.error ? 0 : overdueTasks.count ?? 0,
    recentCancellations: cancellations.error ? 0 : cancellations.count ?? 0,
    degradedChannels: channels.error ? 0 : channels.count ?? 0,
  };

  const candidates = evaluateWorkspaceDetections(metrics);
  const persisted = await persistDetections('workspace', organizationId, candidates);

  // Evaluate due active/monitoring/at_risk workspace objectives (paused/cancelled/failed NEVER restart!)
  let objectivesEvaluated = 0;
  const { data: objectives } = await supabaseAdmin
    .from('autopilot_objectives')
    .select('id, metric_key, monitoring_interval_minutes, last_evaluated_at, status')
    .eq('domain_scope', 'workspace')
    .eq('organization_id', organizationId)
    .in('status', ['active', 'monitoring', 'at_risk'])
    .limit(15);

  const nowMs = Date.now();
  for (const obj of objectives || []) {
    const intervalMs = Math.max(15, Number(obj.monitoring_interval_minutes || 60)) * 60_000;
    if (obj.last_evaluated_at && nowMs - Date.parse(obj.last_evaluated_at) < intervalMs) continue;
    const observed = metricValueForKey(String(obj.metric_key), metrics);
    if (observed === null) continue;
    await recordObjectiveObservation({
      objectiveId: obj.id,
      observedValue: observed,
      dataCompleteness: 1,
      evidence: { metrics },
      sourceRef: 'proactive_scan',
    });
    objectivesEvaluated += 1;
  }

  // Synchronize with canonical SXIE workspace_insights (zero duplicate UX)
  await ProactiveInsightsEngine.evaluateSnapshot({
    organizationId,
    unansweredInquiryCount: metrics.unansweredInquiries,
    unassignedLeadCount: 0,
    staleLeadCount: metrics.staleLeads,
    recentCancellationsCount: metrics.recentCancellations,
    totalBookingsCount: 0,
    openConflictCount: metrics.openKnowledgeConflicts,
    openKnowledgeGapCount: metrics.openKnowledgeGaps,
    handoffCount24h: 0,
    deadLetterOutboxCount: metrics.failedJobs,
    quotaUsagePct: 0,
    unusedSlotCount: 0,
  }).catch(() => undefined);

  return {
    organizationId,
    metrics,
    candidates,
    createdOrUpdated: persisted.createdOrUpdated,
    skipped: persisted.skippedCooldownOrSuppressed,
    duplicatesSkipped: persisted.duplicatesSkipped,
    budgetExhausted: persisted.budgetExhausted,
    blockedReasons: persisted.blockedReasons,
    objectivesEvaluated,
    unavailable: false,
  };
}

export async function runPlatformProactiveScan() {
  if (!isSupabaseAdminConfigured) {
    return { candidates: [] as DetectionCandidate[], createdOrUpdated: 0, skipped: 0, duplicatesSkipped: 0, budgetExhausted: 0, blockedReasons: [] as string[], unavailable: true };
  }

  const nowIso = new Date().toISOString();
  const [failedJobs, openIncidents, vaultMeta, degradedConfigs, stuckExecs] = await Promise.all([
    supabaseAdmin.from('receptionist_jobs').select('id', { count: 'exact', head: true }).eq('status', 'failed'),
    supabaseAdmin.from('platform_incidents').select('id', { count: 'exact', head: true }).neq('status', 'resolved'),
    listVaultCredentialsMetadata().catch(() => ({ items: [] as Array<{ probe_status?: string | null; status?: string }> })),
    supabaseAdmin.from('platform_config_entries').select('id', { count: 'exact', head: true }).eq('lifecycle_stage', 'degraded'),
    supabaseAdmin
      .from('autopilot_executions')
      .select('id', { count: 'exact', head: true })
      .eq('state', 'running')
      .lt('lease_expires_at', nowIso),
  ]);

  const degradedVault = (vaultMeta.items || []).filter(
    (i) => i.probe_status === 'failed' || i.probe_status === 'error' || i.status === 'degraded'
  ).length;

  const metrics: PlatformDetectionMetrics = {
    failedJobs: failedJobs.error ? 0 : failedJobs.count ?? 0,
    openIncidents: openIncidents.error ? 0 : openIncidents.count ?? 0,
    degradedVaultCredentials: degradedVault,
    degradedConfigs: degradedConfigs.error ? 0 : degradedConfigs.count ?? 0,
    stuckExecutions: stuckExecs.error ? 0 : stuckExecs.count ?? 0,
  };

  const candidates = evaluatePlatformDetections(metrics);
  const persisted = await persistDetections('platform', null, candidates);
  return {
    metrics,
    candidates,
    createdOrUpdated: persisted.createdOrUpdated,
    skipped: persisted.skippedCooldownOrSuppressed,
    duplicatesSkipped: persisted.duplicatesSkipped,
    budgetExhausted: persisted.budgetExhausted,
    blockedReasons: persisted.blockedReasons,
    unavailable: false,
  };
}

/**
 * Bounded, fair round-robin, overlap-fenced cron worker hooked into /api/cron/process-jobs.
 * Zero LLM invocations on unchanged state. Never silently conceals persistent failures.
 */
export async function runAutopilotProactiveTick(options?: {
  maxWorkspaces?: number;
  maxDurationMs?: number;
  workerId?: string;
}) {
  if (!isSupabaseAdminConfigured) {
    return {
      skipped: true,
      degraded: false,
      reason: 'supabase_unconfigured',
      workspacesScanned: 0,
      workspaceDetections: 0,
      platformDetections: 0,
      errors: [] as string[],
    };
  }

  const limit = Math.min(25, Math.max(1, options?.maxWorkspaces ?? 10));
  const deadlineMs = Date.now() + Math.min(30_000, Math.max(2_000, options?.maxDurationMs ?? 12_000));
  const workerId = (options?.workerId || `cron-${process.pid}`).slice(0, 64);
  const leaseToken = crypto.randomBytes(12).toString('hex');
  const nowIso = new Date().toISOString();
  const leaseExpiresIso = new Date(Date.now() + 90_000).toISOString();

  // Check BOTH global pause flag AND platform global autopilot policy emergency_paused before doing work
  const [globalPauseFlag, globalPolicyRes] = await Promise.all([
    resolveFeatureFlag('executive.autonomy_paused', false).catch(() => ({ enabled: false })),
    supabaseAdmin
      .from('autopilot_policies')
      .select('emergency_paused')
      .eq('scope_level', 'platform')
      .eq('scope_ref', 'global')
      .eq('name', 'default_platform_ceiling')
      .maybeSingle(),
  ]);
  if (globalPauseFlag.enabled || globalPolicyRes.data?.emergency_paused === true) {
    return {
      skipped: true,
      degraded: false,
      reason: 'global_emergency_pause_active',
      workspacesScanned: 0,
      workspaceDetections: 0,
      platformDetections: 0,
      budgetExhaustedCount: 0,
      errors: [] as string[],
    };
  }

  // Acquire atomic overlap-prevention lease on autopilot_scheduler_state (1 round trip, fixes weak fencing!)
  let prevCursor: string | null = null;
  let prevFailures = 0;
  let prevTotalRuns = 0;
  let prevTotalScanned = 0;
  let leaseAcquired = false;

  const leaseRpc = await supabaseAdmin.rpc('acquire_autopilot_scheduler_lease', {
    p_scheduler_key: 'proactive_tick',
    p_lease_owner: workerId,
    p_lease_token: leaseToken,
    p_lease_seconds: 90,
  });

  if (!leaseRpc.error && leaseRpc.data && typeof leaseRpc.data === 'object') {
    const ld = leaseRpc.data as Record<string, unknown>;
    if (ld.acquired === true) {
      leaseAcquired = true;
      prevCursor = typeof ld.last_organization_id === 'string' ? ld.last_organization_id : null;
      prevFailures = Number(ld.consecutive_failures || 0);
      prevTotalRuns = Number(ld.total_runs || 0);
      prevTotalScanned = Number(ld.total_workspaces_scanned || 0);
    } else {
      return {
        skipped: true,
        degraded: false,
        reason: String(ld.reason || 'overlap_lease_active'),
        workspacesScanned: 0,
        workspaceDetections: 0,
        platformDetections: 0,
        errors: [] as string[],
      };
    }
  } else if (leaseRpc.error && leaseRpc.error.code !== 'PGRST202' && leaseRpc.error.code !== '42883') {
    return {
      skipped: true,
      degraded: true,
      reason: `scheduler_state_unavailable:${leaseRpc.error.message}`,
      workspacesScanned: 0,
      workspaceDetections: 0,
      platformDetections: 0,
      errors: [leaseRpc.error.message],
    };
  } else {
    // Rolling pre-migration fallback
    const { data: stateRow, error: stateErr } = await supabaseAdmin
      .from('autopilot_scheduler_state')
      .select('*')
      .eq('scheduler_key', 'proactive_tick')
      .maybeSingle();

    if (stateErr) {
      return {
        skipped: true,
        degraded: true,
        reason: `scheduler_state_unavailable:${stateErr.message}`,
        workspacesScanned: 0,
        workspaceDetections: 0,
        platformDetections: 0,
        errors: [stateErr.message],
      };
    }

    if (stateRow) {
      prevCursor = stateRow.last_organization_id ?? null;
      prevFailures = Number(stateRow.consecutive_failures || 0);
      prevTotalRuns = Number(stateRow.total_runs || 0);
      prevTotalScanned = Number(stateRow.total_workspaces_scanned || 0);
      if (stateRow.lease_expires_at && Date.parse(stateRow.lease_expires_at) > Date.now()) {
        return {
          skipped: true,
          degraded: false,
          reason: 'overlap_lease_active',
          workspacesScanned: 0,
          workspaceDetections: 0,
          platformDetections: 0,
          errors: [] as string[],
        };
      }
      const { data: claimed } = await supabaseAdmin
        .from('autopilot_scheduler_state')
        .update({
          lease_owner: workerId,
          lease_token: leaseToken,
          lease_expires_at: leaseExpiresIso,
          updated_at: nowIso,
        })
        .eq('scheduler_key', 'proactive_tick')
        .or(`lease_expires_at.is.null,lease_expires_at.lt.${nowIso}`)
        .select('scheduler_key')
        .maybeSingle();
      leaseAcquired = Boolean(claimed?.scheduler_key);
    } else {
      const { error: insErr } = await supabaseAdmin.from('autopilot_scheduler_state').insert({
        scheduler_key: 'proactive_tick',
        lease_owner: workerId,
        lease_token: leaseToken,
        lease_expires_at: leaseExpiresIso,
        updated_at: nowIso,
      });
      leaseAcquired = !insErr;
    }
  }

  if (!leaseAcquired) {
    return {
      skipped: true,
      degraded: false,
      reason: 'lease_lost_concurrently',
      workspacesScanned: 0,
      workspaceDetections: 0,
      platformDetections: 0,
      errors: [] as string[],
    };
  }

  const errors: string[] = [];
  let wsDetections = 0;
  let objectivesEvaluated = 0;
  let platformDetections = 0;
  let budgetExhaustedCount = 0;
  let scannedIds: string[] = [];
  let nextCursor: string | null = prevCursor;

  try {
    const platform = await runPlatformProactiveScan();
    platformDetections = platform.createdOrUpdated;
    budgetExhaustedCount += platform.budgetExhausted ?? 0;

    // Select ALL active Level-5 non-paused org IDs deterministically, then apply persisted cursor!
    const { data: orgPolicies, error: orgErr } = await supabaseAdmin
      .from('autopilot_policies')
      .select('organization_id, emergency_paused')
      .in('scope_level', ['organization', 'workspace'])
      .eq('status', 'active')
      .gte('max_autonomy_level', 5)
      .not('organization_id', 'is', null)
      .order('organization_id', { ascending: true })
      .limit(500);

    if (orgErr) throw new Error(orgErr.message);

    const eligibleOrgIds = (orgPolicies || [])
      .filter((r) => !r.emergency_paused && r.organization_id)
      .map((r) => String(r.organization_id));

    const batch = selectFairWorkspaceBatch(eligibleOrgIds, prevCursor, limit);
    nextCursor = batch.nextCursor;

    for (const orgId of batch.selected) {
      if (Date.now() >= deadlineMs) break;
      try {
        const scan = await runWorkspaceProactiveScan(orgId);
        wsDetections += scan.createdOrUpdated;
        objectivesEvaluated += scan.objectivesEvaluated;
        budgetExhaustedCount += scan.budgetExhausted ?? 0;
        scannedIds.push(orgId);
        nextCursor = orgId;
      } catch (err) {
        errors.push(`org:${orgId}:${err instanceof Error ? err.message : 'scan_error'}`);
      }
    }

    // Wrap cursor to NULL when reaching end of sorted list
    const maxSorted = Array.from(new Set(eligibleOrgIds)).sort().slice(-1)[0];
    if (maxSorted && nextCursor === maxSorted) nextCursor = null;

    const newFailures = errors.length > 0 ? prevFailures + 1 : 0;
    const summary = {
      workspacesScanned: scannedIds.length,
      workspaceDetections: wsDetections,
      objectivesEvaluated,
      platformDetections,
      budgetExhaustedCount,
      nextCursor,
      errors: errors.slice(0, 10),
    };

    await supabaseAdmin
      .from('autopilot_scheduler_state')
      .update({
        last_organization_id: nextCursor,
        last_completed_at: new Date().toISOString(),
        lease_owner: null,
        lease_token: null,
        lease_expires_at: null,
        total_runs: prevTotalRuns + 1,
        total_workspaces_scanned: prevTotalScanned + scannedIds.length,
        consecutive_failures: newFailures,
        last_error: errors[0] ?? null,
        last_run_summary_json: summary,
        updated_at: new Date().toISOString(),
      })
      .eq('scheduler_key', 'proactive_tick')
      .eq('lease_token', leaseToken);

    if (newFailures >= 3) {
      await emitProactiveNotification({
        domainScope: 'platform',
        organizationId: null,
        severity: 'critical',
        category: 'scheduler',
        title: `Autopilot proactive scheduler degraded (${newFailures} consecutive failures)`,
        body: errors[0] || 'Check autopilot_scheduler_state and cron logs.',
        dedupeKey: `scheduler:degraded:${new Date().toISOString().slice(0, 10)}`,
      });
    }

    return {
      skipped: false,
      degraded: errors.length > 0,
      workspacesScanned: scannedIds.length,
      workspaceDetections: wsDetections,
      objectivesEvaluated,
      platformDetections,
      budgetExhaustedCount,
      nextCursor,
      consecutiveFailures: newFailures,
      errors,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Fatal proactive tick error';
    const nextFailures = prevFailures + 1;
    await supabaseAdmin
      .from('autopilot_scheduler_state')
      .update({
        lease_owner: null,
        lease_token: null,
        lease_expires_at: null,
        consecutive_failures: nextFailures,
        last_error: msg.slice(0, 400),
        updated_at: new Date().toISOString(),
      })
      .eq('scheduler_key', 'proactive_tick')
      .eq('lease_token', leaseToken);

    if (nextFailures >= 3) {
      await emitProactiveNotification({
        domainScope: 'platform',
        organizationId: null,
        severity: 'critical',
        category: 'scheduler',
        title: `Autopilot proactive scheduler failed ${nextFailures}x consecutively`,
        body: msg,
        dedupeKey: `scheduler:fatal:${new Date().toISOString().slice(0, 10)}`,
      });
    }

    return {
      skipped: false,
      degraded: true,
      workspacesScanned: scannedIds.length,
      workspaceDetections: wsDetections,
      platformDetections,
      consecutiveFailures: nextFailures,
      errors: [msg, ...errors],
    };
  }
}

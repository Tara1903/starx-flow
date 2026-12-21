/**
 * StarX Autopilot — Level 5 Proactive Intelligence Engine
 * Deterministic detectors with deduplication, cooldowns, suppression, daily investigation caps,
 * and bounded non-fatal cron execution.
 * ZERO continuous LLM spinning on unchanged state.
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { ProactiveInsightsEngine } from '@/lib/sxie/intelligence/proactiveInsightsEngine';
import { listVaultCredentialsMetadata } from '@/lib/command/vault';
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
      recommendedCapabilityId: 'business.knowledge.gaps',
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
      recommendedCapabilityId: 'command.infra.health',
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

async function persistDetections(
  domainScope: AutopilotScope,
  organizationId: string | null,
  candidates: DetectionCandidate[]
): Promise<{ createdOrUpdated: number; skippedCooldownOrSuppressed: number }> {
  if (!isSupabaseAdminConfigured || candidates.length === 0) {
    return { createdOrUpdated: 0, skippedCooldownOrSuppressed: 0 };
  }

  let createdOrUpdated = 0;
  let skippedCooldownOrSuppressed = 0;
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  let polQuery = supabaseAdmin
    .from('autopilot_detection_policies')
    .select('detector_key, enabled, cooldown_minutes')
    .eq('domain_scope', domainScope);
  polQuery = organizationId
    ? polQuery.eq('organization_id', organizationId)
    : polQuery.is('organization_id', null);
  const { data: policies } = await polQuery;
  const policyMap = new Map<string, { enabled: boolean; cooldownMinutes: number }>();
  for (const p of policies || []) {
    policyMap.set(p.detector_key, { enabled: Boolean(p.enabled), cooldownMinutes: Number(p.cooldown_minutes || 60) });
  }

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
      const cooldownUntil = new Date(nowMs + (pol?.cooldownMinutes ?? 60) * 60_000).toISOString();
      await supabaseAdmin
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
      createdOrUpdated += 1;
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
      if (!error) createdOrUpdated += 1;
    }
  }

  return { createdOrUpdated, skippedCooldownOrSuppressed };
}

export async function runWorkspaceProactiveScan(organizationId: string) {
  if (!isSupabaseAdminConfigured) {
    return { organizationId, candidates: [] as DetectionCandidate[], createdOrUpdated: 0, skipped: 0, unavailable: true };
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

  // Also synchronize with canonical SXIE workspace_insights (zero duplicate UX)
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
    unavailable: false,
  };
}

export async function runPlatformProactiveScan() {
  if (!isSupabaseAdminConfigured) {
    return { candidates: [] as DetectionCandidate[], createdOrUpdated: 0, skipped: 0, unavailable: true };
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
    unavailable: false,
  };
}

/**
 * Bounded non-fatal cron worker entrypoint hooked into /api/cron/process-jobs.
 * Zero LLM invocations on unchanged state.
 */
export async function runAutopilotProactiveTick(options?: { maxWorkspaces?: number }) {
  if (!isSupabaseAdminConfigured) {
    return { skipped: true, reason: 'supabase_unconfigured', workspacesScanned: 0, platformDetections: 0 };
  }
  const limit = Math.min(20, Math.max(1, options?.maxWorkspaces ?? 10));
  try {
    const platform = await runPlatformProactiveScan();
    const { data: orgs } = await supabaseAdmin
      .from('autopilot_policies')
      .select('organization_id')
      .in('scope_level', ['organization', 'workspace'])
      .eq('status', 'active')
      .gte('max_autonomy_level', 5)
      .not('organization_id', 'is', null)
      .limit(limit);

    const uniqueOrgIds = Array.from(
      new Set((orgs || []).map((r) => String(r.organization_id)).filter(Boolean))
    );
    let wsDetections = 0;
    for (const orgId of uniqueOrgIds) {
      const scan = await runWorkspaceProactiveScan(orgId).catch(() => null);
      if (scan) wsDetections += scan.createdOrUpdated;
    }
    return {
      skipped: false,
      workspacesScanned: uniqueOrgIds.length,
      workspaceDetections: wsDetections,
      platformDetections: platform.createdOrUpdated,
    };
  } catch {
    return { skipped: true, reason: 'tables_pending_or_error', workspacesScanned: 0, platformDetections: 0 };
  }
}

import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import type { WorkspaceInsightRecord } from '@/lib/sxie/types';

export interface WorkspaceOperationalSnapshot {
  organizationId: string;
  unansweredInquiryCount: number;
  unassignedLeadCount: number;
  staleLeadCount: number;
  recentCancellationsCount: number;
  totalBookingsCount: number;
  openConflictCount: number;
  openKnowledgeGapCount: number;
  handoffCount24h: number;
  deadLetterOutboxCount: number;
  quotaUsagePct: number;
  unusedSlotCount: number;
}

/**
 * Proactive Business Intelligence Engine: detects actionable operational anomalies
 * and growth opportunities with deterministic deduplication per workspace.
 */
export class ProactiveInsightsEngine {
  private static insightsByOrg = new Map<string, WorkspaceInsightRecord[]>();

  static clearMemoryForTests(organizationId?: string): void {
    if (organizationId) {
      this.insightsByOrg.delete(organizationId);
      return;
    }
    this.insightsByOrg.clear();
  }

  static async listInsights(
    organizationId: string,
    status: 'open' | 'all' = 'open'
  ): Promise<WorkspaceInsightRecord[]> {
    const local = (this.insightsByOrg.get(organizationId) || []).filter((i) =>
      status === 'all' ? true : i.status === 'open'
    );
    if (!isSupabaseAdminConfigured) return local;
    let query = supabaseAdmin
      .from('workspace_insights')
      .select('*')
      .eq('organization_id', organizationId)
      .order('last_detected_at', { ascending: false })
      .limit(50);
    if (status === 'open') query = query.eq('status', 'open');
    const { data, error } = await query;
    if (error) {
      throw new Error(`Failed to load workspace insights: ${error.message || 'database error'}`);
    }
    const dbMapped: WorkspaceInsightRecord[] = Array.isArray(data)
      ? data.map((r) => ({
          id: String(r.id),
          organizationId: String(r.organization_id),
          category: r.category as WorkspaceInsightRecord['category'],
          dedupeKey: String(r.dedupe_key),
          severity: r.severity as WorkspaceInsightRecord['severity'],
          title: String(r.title),
          evidence: (r.evidence_json as Record<string, unknown>) ?? {},
          metricValue: typeof r.metric_value === 'number' ? r.metric_value : null,
          suggestedAction: String(r.suggested_action),
          requiresApproval: Boolean(r.requires_approval),
          status: r.status as WorkspaceInsightRecord['status'],
          firstDetectedAt: String(r.first_detected_at),
          lastDetectedAt: String(r.last_detected_at),
        }))
      : [];
    if (local.length === 0) return dbMapped;
    const byDedupe = new Map<string, WorkspaceInsightRecord>();
    for (const item of [...dbMapped, ...local]) byDedupe.set(item.dedupeKey, item);
    return Array.from(byDedupe.values());
  }

  static async evaluateSnapshot(
    snapshot: WorkspaceOperationalSnapshot
  ): Promise<WorkspaceInsightRecord[]> {
    const candidates: Array<
      Omit<WorkspaceInsightRecord, 'id' | 'organizationId' | 'status' | 'firstDetectedAt' | 'lastDetectedAt'>
    > = [];

    if (snapshot.openConflictCount > 0) {
      candidates.push({
        category: 'knowledge_conflict',
        dedupeKey: 'open-knowledge-conflicts',
        severity: 'high',
        title: `${snapshot.openConflictCount} unresolved knowledge conflict(s) blocking automatic replies`,
        evidence: { openConflictCount: snapshot.openConflictCount },
        metricValue: snapshot.openConflictCount,
        suggestedAction: 'Review conflicting sources and choose the authoritative value in Knowledge Library.',
        requiresApproval: true,
      });
    }

    if (snapshot.unansweredInquiryCount > 0) {
      candidates.push({
        category: 'unanswered_inquiries',
        dedupeKey: 'unanswered-inquiries-sla',
        severity: snapshot.unansweredInquiryCount >= 5 ? 'high' : 'medium',
        title: `${snapshot.unansweredInquiryCount} customer inquiry/inquiries awaiting staff follow-up`,
        evidence: { unansweredInquiryCount: snapshot.unansweredInquiryCount },
        metricValue: snapshot.unansweredInquiryCount,
        suggestedAction: 'Open Unified Inbox filtered by needs_attention to reply or re-enable AI.',
        requiresApproval: false,
      });
    }

    if (snapshot.staleLeadCount > 0) {
      candidates.push({
        category: 'stale_leads',
        dedupeKey: 'stale-leads-7d',
        severity: snapshot.staleLeadCount >= 10 ? 'high' : 'medium',
        title: `${snapshot.staleLeadCount} active lead(s) untouched for over 7 days`,
        evidence: { staleLeadCount: snapshot.staleLeadCount },
        metricValue: snapshot.staleLeadCount,
        suggestedAction: 'Trigger an approved follow-up workflow or assign an owner in CRM.',
        requiresApproval: true,
      });
    }

    if (snapshot.unassignedLeadCount > 0) {
      candidates.push({
        category: 'unassigned_leads',
        dedupeKey: 'unassigned-leads',
        severity: 'medium',
        title: `${snapshot.unassignedLeadCount} lead(s) have no assigned staff owner`,
        evidence: { unassignedLeadCount: snapshot.unassignedLeadCount },
        metricValue: snapshot.unassignedLeadCount,
        suggestedAction: 'Assign ownership in CRM or configure auto-routing workflow.',
        requiresApproval: false,
      });
    }

    if (
      snapshot.totalBookingsCount >= 5 &&
      snapshot.recentCancellationsCount / snapshot.totalBookingsCount >= 0.25
    ) {
      const ratePct = Math.round((snapshot.recentCancellationsCount / snapshot.totalBookingsCount) * 100);
      candidates.push({
        category: 'cancellations_spike',
        dedupeKey: 'cancellations-spike',
        severity: 'high',
        title: `Cancellation rate reached ${ratePct}% across recent bookings`,
        evidence: {
          recentCancellationsCount: snapshot.recentCancellationsCount,
          totalBookingsCount: snapshot.totalBookingsCount,
          ratePct,
        },
        metricValue: ratePct,
        suggestedAction: 'Enable 24h automated reminder workflows or tighten cancellation policy FAQ.',
        requiresApproval: false,
      });
    }

    if (snapshot.openKnowledgeGapCount >= 3) {
      candidates.push({
        category: 'knowledge_gap',
        dedupeKey: 'open-knowledge-gaps',
        severity: 'medium',
        title: `${snapshot.openKnowledgeGapCount} recurring unanswered customer question clusters detected`,
        evidence: { openKnowledgeGapCount: snapshot.openKnowledgeGapCount },
        metricValue: snapshot.openKnowledgeGapCount,
        suggestedAction: 'Publish verified FAQs or approve pending learning proposals.',
        requiresApproval: true,
      });
    }

    if (snapshot.handoffCount24h >= 5) {
      candidates.push({
        category: 'handoff_spike',
        dedupeKey: 'handoff-spike-24h',
        severity: 'medium',
        title: `${snapshot.handoffCount24h} human handoffs triggered in the last 24 hours`,
        evidence: { handoffCount24h: snapshot.handoffCount24h },
        metricValue: snapshot.handoffCount24h,
        suggestedAction: 'Inspect handoff reasons in AI Intelligence Traces and fill missing policy/pricing docs.',
        requiresApproval: false,
      });
    }

    if (snapshot.deadLetterOutboxCount > 0) {
      candidates.push({
        category: 'failed_jobs',
        dedupeKey: 'dead-letter-outbox',
        severity: 'high',
        title: `${snapshot.deadLetterOutboxCount} dead-lettered background event(s) require admin replay`,
        evidence: { deadLetterOutboxCount: snapshot.deadLetterOutboxCount },
        metricValue: snapshot.deadLetterOutboxCount,
        suggestedAction: 'Inspect failed events and execute audited outbox replay.',
        requiresApproval: true,
      });
    }

    if (snapshot.quotaUsagePct >= 80) {
      candidates.push({
        category: 'quota_warning',
        dedupeKey: 'ai-quota-warning',
        severity: snapshot.quotaUsagePct >= 95 ? 'high' : 'medium',
        title: `Workspace AI usage is at ${Math.round(snapshot.quotaUsagePct)}% of current plan allowance`,
        evidence: { quotaUsagePct: snapshot.quotaUsagePct },
        metricValue: Math.round(snapshot.quotaUsagePct),
        suggestedAction: 'Review high-volume deterministic FAQ coverage or adjust workspace plan.',
        requiresApproval: false,
      });
    }

    if (snapshot.unusedSlotCount >= 8 && snapshot.unansweredInquiryCount >= 2) {
      candidates.push({
        category: 'capacity_opportunity',
        dedupeKey: 'capacity-opportunity',
        severity: 'low',
        title: `${snapshot.unusedSlotCount} open calendar slots available while inquiries are waiting`,
        evidence: {
          unusedSlotCount: snapshot.unusedSlotCount,
          unansweredInquiryCount: snapshot.unansweredInquiryCount,
        },
        metricValue: snapshot.unusedSlotCount,
        suggestedAction: 'Reply to waiting leads with direct booking slot availability.',
        requiresApproval: false,
      });
    }

    const now = new Date().toISOString();
    const list = this.insightsByOrg.get(snapshot.organizationId) || [];

    for (const c of candidates) {
      const existing = list.find((i) => i.dedupeKey === c.dedupeKey);
      if (existing) {
        existing.severity = c.severity;
        existing.title = c.title;
        existing.evidence = c.evidence;
        existing.metricValue = c.metricValue ?? null;
        existing.suggestedAction = c.suggestedAction;
        existing.lastDetectedAt = now;
      } else {
        list.push({
          ...c,
          id: globalThis.crypto.randomUUID(),
          organizationId: snapshot.organizationId,
          status: 'open',
          firstDetectedAt: now,
          lastDetectedAt: now,
        });
      }
    }

    this.insightsByOrg.set(snapshot.organizationId, list);
    await this.persistInsightsBestEffort(list);
    return list.filter((i) => i.status === 'open');
  }

  static async updateStatus(
    organizationId: string,
    insightId: string,
    actorUserId: string,
    status: 'dismissed' | 'resolved'
  ): Promise<WorkspaceInsightRecord | null> {
    const now = new Date().toISOString();
    const list = this.insightsByOrg.get(organizationId) || [];
    const found = list.find((i) => i.id === insightId && i.organizationId === organizationId);
    if (found) {
      found.status = status;
      found.lastDetectedAt = now;
    }

    if (isSupabaseAdminConfigured) {
      try {
        await supabaseAdmin
          .from('workspace_insights')
          .update({
            status,
            dismissed_by: actorUserId,
            resolved_at: status === 'resolved' ? now : null,
          })
          .eq('organization_id', organizationId)
          .eq('id', insightId);
      } catch {
        // Offline tolerance
      }
    }

    return found || null;
  }

  private static async persistInsightsBestEffort(insights: WorkspaceInsightRecord[]): Promise<void> {
    if (!isSupabaseAdminConfigured || insights.length === 0) return;
    const rows = insights.map((i) => ({
      id: i.id,
      organization_id: i.organizationId,
      category: i.category,
      dedupe_key: i.dedupeKey,
      severity: i.severity,
      title: i.title,
      evidence_json: i.evidence,
      metric_value: i.metricValue ?? null,
      suggested_action: i.suggestedAction,
      requires_approval: i.requiresApproval,
      status: i.status,
      first_detected_at: i.firstDetectedAt,
      last_detected_at: i.lastDetectedAt,
    }));
    try {
      const rpcRes = await supabaseAdmin.rpc('upsert_workspace_insights_if_changed', {
        p_rows: rows,
      });
      // Safe fallback only when RPC is absent during pre-migration rolling deploy
      if (rpcRes.error && (rpcRes.error.code === 'PGRST202' || rpcRes.error.code === '42883')) {
        await supabaseAdmin.from('workspace_insights').upsert(rows, {
          onConflict: 'organization_id,dedupe_key',
        });
      }
    } catch {
      // Offline tolerance
    }
  }
}

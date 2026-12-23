import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { EventOutboxService, OutboxStorageError } from '@/lib/sxie/events/eventOutbox';
import { ProactiveInsightsEngine } from '@/lib/sxie/intelligence/proactiveInsightsEngine';
import { LearningEngine } from '@/lib/sxie/intelligence/learningEngine';
import { ActionRegistry } from '@/lib/sxie/runtime/actionRegistry';
import { KnowledgeConflictDetector } from '@/lib/sxie/knowledge/conflictDetector';
import { recordTelemetrySpan } from '@/lib/sxie/observability/tracer';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { loadOrganizationEntitlements } from '@/lib/entitlements/enforceEntitlement';

export interface SxieBackgroundBatchResult {
  organizationsScanned: number;
  eventsClaimed: number;
  eventsCompleted: number;
  eventsFailed: number;
  insightsDetected: number;
}

/**
 * Generalized SXIE 2.0 background worker invoked by cron & job runner endpoints.
 * Drains durable `workspace_event_outbox` workflow/learning/cleanup events and evaluates
 * proactive operational insights even when no client dashboard session is open.
 */
export async function drainSxieBackgroundWork(limit = 10, selectedOrganizationId?: string, deadlineMs?: number): Promise<SxieBackgroundBatchResult> {
  const result: SxieBackgroundBatchResult = {
    organizationsScanned: 0,
    eventsClaimed: 0,
    eventsCompleted: 0,
    eventsFailed: 0,
    insightsDetected: 0,
  };

  if (!isSupabaseAdminConfigured) {
    return result;
  }

  const started = Date.now();
  try {
    let organizations = supabaseAdmin
      .from('organizations')
      .select('id')
      .limit(Math.min(25, Math.max(1, limit)));
    if (selectedOrganizationId !== undefined) organizations = organizations.eq('id', selectedOrganizationId);
    const { data: orgs, error: organizationError } = deadlineMs !== undefined && selectedOrganizationId === undefined
      ? await supabaseAdmin.rpc('select_sxie_background_workspaces', { p_limit: limit, p_slot: Math.floor(started / 60_000) })
      : await organizations;
    if (organizationError) throw new OutboxStorageError();

    const orgIds = Array.isArray(orgs) ? orgs.map((o) => String(o.id)) : [];
    const staleCutoff = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const dayAgo = new Date(Date.now() - 86_400_000).toISOString();

    for (const orgId of orgIds) {
      if (deadlineMs !== undefined && Date.now() >= deadlineMs) break;
      result.organizationsScanned += 1;
      const sweep = await supabaseAdmin.rpc('sxie_sweep_action_receipts', { p_org: orgId, p_limit: 50 });
      if (sweep.error) throw new OutboxStorageError();
      const reconciliations = await Promise.all([
        supabaseAdmin.rpc('sxie_reconcile_governed_message_receipts', { p_org: orgId, p_limit: 50 }),
        supabaseAdmin.rpc('sxie_reconcile_governed_booking_receipts', { p_org: orgId, p_limit: 50 }),
      ]);
      if (reconciliations.some(result => result.error)) throw new OutboxStorageError();
      // Do not claim durable work if this invocation has already used its budget.
      if (deadlineMs !== undefined && Date.now() >= deadlineMs) break;

      // 1. Claim & settle generalized SXIE outbox events
      const claimed = await EventOutboxService.claimDueEvents({
        organizationId: orgId,
        eventTypes: ['workflow.step', 'insight.scan', 'learning.evaluate', 'memory.cleanup'],
        limit: 5,
        leaseSeconds: 45,
      });
      result.eventsClaimed += claimed.length;

      for (const ev of claimed) {
        let workError: string | undefined;
        try {
          if (ev.eventType === 'workflow.step') {
            const actionName = ev.payload.actionName ?? 'createTask';
            const actorId = ev.payload.actorUserId;
            if (typeof actorId !== 'string' || !isValidUuid(actorId)) throw new Error('Workflow requires an authorized actor.');
            const entitlements = await loadOrganizationEntitlements(orgId, { requireConfirmedRead: true });
            if (entitlements.isReadOnly) throw new Error('Workflow workspace is read-only.');
            if (actionName !== 'createTask' && actionName !== 'sendReply') {
              throw new Error('Workflow action has no durable executor.');
            }
            const params = (ev.payload.params as Record<string, unknown>) ?? { title: 'Scheduled workflow follow-up' };
            const conversationId = typeof params.conversationId === 'string' ? params.conversationId : undefined;
            if (actionName === 'sendReply' && !isValidUuid(conversationId)) throw new Error('Workflow message requires a workspace conversation.');
            if (actionName === 'createTask' && (typeof params.title !== 'string' || !params.title.trim() || params.title.trim().length > 240)) {
              throw new Error('Workflow task title is invalid.');
            }
            const actionRes = await ActionRegistry.execute({
              organizationId: orgId,
              actorUserId: actorId,
              sessionType: 'system',
              correlationId: ev.correlationId,
              idempotencyKey: `outbox:${ev.id}`,
              actionName,
              params,
              requireHumanApproval: actionName === 'sendReply',
              toolContext: actionName === 'sendReply' ? { userId: actorId, organizationId: orgId, conversationId } : undefined,
            });
            if (!actionRes.allowed && actionRes.record.status !== 'awaiting_approval') {
              throw new Error(actionRes.error || 'Workflow outbox step failed');
            }
          } else if (ev.eventType === 'memory.cleanup') {
            await supabaseAdmin
              .from('sxie_memories')
              .update({ invalidated_at: new Date().toISOString() })
              .eq('organization_id', orgId)
              .is('invalidated_at', null)
              .lt('expires_at', new Date().toISOString());
          } else if (ev.eventType === 'learning.evaluate') {
            const { data: gaps, error: gapsError } = await supabaseAdmin
              .from('workspace_knowledge_gaps')
              .select('topic_label, occurrence_count, sample_questions, latest_question')
              .eq('organization_id', orgId)
              .eq('status', 'open')
              .gte('occurrence_count', 2)
              .limit(5);
            if (gapsError) {
              throw new Error(`Failed to load workspace knowledge gaps: ${gapsError.message}`);
            }
            if (Array.isArray(gaps) && gaps.length > 0) {
              await LearningEngine.generateProposalsFromSignals({
                organizationId: orgId,
                recurringKnowledgeGaps: gaps.map((g) => {
                  const samples = Array.isArray(g.sample_questions) ? g.sample_questions : [];
                  const firstSample = samples.find(
                    (s): s is string => typeof s === 'string' && s.trim().length > 0
                  );
                  return {
                    topic: String(g.topic_label || 'General FAQ'),
                    count: Number(g.occurrence_count ?? 2),
                    sampleQuestion: String(firstSample || g.latest_question || ''),
                  };
                }),
              });
            }
          }

        } catch (err) {
          workError = err instanceof Error ? err.message : 'Worker processing error';
        }
        const status = await EventOutboxService.settleEvent({
          organizationId: orgId,
          eventId: ev.id,
          leaseToken: ev.leaseToken,
          succeeded: workError === undefined,
          errorReason: workError,
        });
        if (status === 'completed') result.eventsCompleted += 1;
        else result.eventsFailed += 1;
      }

      // 2. Proactive background anomaly scan (1 consolidated RPC replaces 8 parallel COUNT requests!)
      try {
        const [countsRpc, openConflicts] = await Promise.all([
          supabaseAdmin.rpc('get_sxie_workspace_anomaly_counts', {
            p_org: orgId,
            p_stale_cutoff: staleCutoff,
            p_day_ago: dayAgo,
          }),
          KnowledgeConflictDetector.listOpenConflicts(orgId),
        ]);

        let snapshotCounts = {
          unanswered: 0,
          staleLeads: 0,
          unassignedLeads: 0,
          cancelledBookings: 0,
          totalBookings: 0,
          openKnowledgeGaps: 0,
          handoffs24h: 0,
          deadLetterOutbox: 0,
        };

        if (!countsRpc.error && countsRpc.data && typeof countsRpc.data === 'object') {
          const d = countsRpc.data as Record<string, unknown>;
          snapshotCounts = {
            unanswered: Number(d.unanswered ?? 0),
            staleLeads: Number(d.staleLeads ?? 0),
            unassignedLeads: Number(d.unassignedLeads ?? 0),
            cancelledBookings: Number(d.cancelledBookings ?? 0),
            totalBookings: Number(d.totalBookings ?? 0),
            openKnowledgeGaps: Number(d.openKnowledgeGaps ?? 0),
            handoffs24h: Number(d.handoffs24h ?? 0),
            deadLetterOutbox: Number(d.deadLetterOutbox ?? 0),
          };
        } else if (countsRpc.error?.code === 'PGRST202' || countsRpc.error?.code === '42883') {
          // Rolling pre-migration fallback
          const [unanswered, staleLeads, unassignedLeads, cancelledBookings, totalBookings, gaps, handoffs, dlq] =
            await Promise.all([
              supabaseAdmin.from('conversations').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('status', 'needs_attention'),
              supabaseAdmin.from('leads').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).lt('updated_at', staleCutoff),
              supabaseAdmin.from('leads').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).is('owner_id', null),
              supabaseAdmin.from('appointments').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('status', 'cancelled').gte('updated_at', dayAgo),
              supabaseAdmin.from('appointments').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).gte('created_at', staleCutoff),
              supabaseAdmin.from('workspace_knowledge_gaps').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('status', 'open'),
              supabaseAdmin.from('ai_intelligence_traces').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('requires_handoff', true).gte('created_at', dayAgo),
              supabaseAdmin.from('workspace_event_outbox').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('status', 'dead_letter'),
            ]);
          if (
            unanswered.error || staleLeads.error || unassignedLeads.error ||
            cancelledBookings.error || totalBookings.error || gaps.error ||
            handoffs.error || dlq.error
          ) {
            throw new OutboxStorageError();
          }
          snapshotCounts = {
            unanswered: unanswered.count ?? 0,
            staleLeads: staleLeads.count ?? 0,
            unassignedLeads: unassignedLeads.count ?? 0,
            cancelledBookings: cancelledBookings.count ?? 0,
            totalBookings: totalBookings.count ?? 0,
            openKnowledgeGaps: gaps.count ?? 0,
            handoffs24h: handoffs.count ?? 0,
            deadLetterOutbox: dlq.count ?? 0,
          };
        } else {
          // MEDIUM-4 fix: Never feed fabricated zero counts into insights engine on RPC failure!
          throw new OutboxStorageError();
        }

        const detected = await ProactiveInsightsEngine.evaluateSnapshot({
          organizationId: orgId,
          unansweredInquiryCount: snapshotCounts.unanswered,
          unassignedLeadCount: snapshotCounts.unassignedLeads,
          staleLeadCount: snapshotCounts.staleLeads,
          recentCancellationsCount: snapshotCounts.cancelledBookings,
          totalBookingsCount: snapshotCounts.totalBookings,
          openConflictCount: openConflicts.length,
          openKnowledgeGapCount: snapshotCounts.openKnowledgeGaps,
          handoffCount24h: snapshotCounts.handoffs24h,
          deadLetterOutboxCount: snapshotCounts.deadLetterOutbox,
          quotaUsagePct: 0,
          unusedSlotCount: 0,
        });
        result.insightsDetected += detected.length;
      } catch {
        // Non-blocking background scan per org
      }
    }

    recordTelemetrySpan({
      correlationId: `cron-sxie-${started}`,
      organizationId: orgIds[0] || 'system',
      stage: 'sxieWorker.drain',
      status: result.eventsFailed > 0 ? 'degraded' : 'ok',
      durationMs: Date.now() - started,
      detail: {
        orgs: result.organizationsScanned,
        completed: result.eventsCompleted,
        failed: result.eventsFailed,
      },
    });
  } catch (error) {
    recordTelemetrySpan({
      correlationId: `cron-sxie-${started}`, organizationId: selectedOrganizationId ?? 'system',
      stage: 'sxieWorker.drain', status: 'error', durationMs: Date.now() - started,
      detail: { completed: result.eventsCompleted, failed: result.eventsFailed },
    });
    throw error;
  }

  return result;
}

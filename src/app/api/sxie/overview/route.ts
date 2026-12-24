import type { NextRequest } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { resolveCorrelationId, sxieError, sxieJson } from '@/lib/sxie/http/apiContract';
import { KnowledgeConflictDetector } from '@/lib/sxie/knowledge/conflictDetector';
import { ProactiveInsightsEngine } from '@/lib/sxie/intelligence/proactiveInsightsEngine';
import { LearningEngine } from '@/lib/sxie/intelligence/learningEngine';
import { PlanningEngine } from '@/lib/sxie/runtime/planningEngine';
import { ActionRegistry } from '@/lib/sxie/runtime/actionRegistry';
import { ModelGateway } from '@/lib/sxie/gateway/modelGateway';
import { listRecentSpans } from '@/lib/sxie/observability/tracer';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { forecastWave1 } from '@/lib/sxie/native/wave1';

export async function GET(req: NextRequest) {
  const correlationId = resolveCorrelationId(req);
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return sxieError(
      auth.status,
      auth.status === 401 ? 'UNAUTHORIZED' : 'WORKSPACE_FORBIDDEN',
      auth.error,
      correlationId
    );
  }

  const { organizationId, memberships } = auth.session;
  if (!isValidUuid(organizationId) || !memberships?.some((m) => m.organization_id === organizationId)) {
    return sxieError(403, 'WORKSPACE_FORBIDDEN', 'Active workspace membership required.', correlationId);
  }

  const unavailableSources: string[] = [];
  const capture = async <T>(name: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch {
      unavailableSources.push(name);
      return fallback;
    }
  };

  const [conflicts, insights, learningProposals, pendingActions, seriesResult] = await Promise.all([
    capture('conflicts', () => KnowledgeConflictDetector.listOpenConflicts(organizationId), []),
    capture('insights', () => ProactiveInsightsEngine.listInsights(organizationId, 'open'), []),
    capture('learningProposals', () => LearningEngine.listProposals(organizationId), []),
    capture('pendingApprovals', () => ActionRegistry.listPendingApprovals(organizationId), []),
    isSupabaseAdminConfigured
      ? Promise.resolve(
          supabaseAdmin.rpc('sxie_booking_demand_series', { p_org: organizationId, p_actor: auth.session.user.id })
        ).catch(() => ({ data: null, error: { message: 'unavailable' } }))
      : Promise.resolve(null),
  ]);

  if (isSupabaseAdminConfigured && seriesResult?.error) {
    unavailableSources.push('bookingDemandSeries');
  }

  const plans = PlanningEngine.listPlans(organizationId);
  const dailySeries = !seriesResult?.error && Array.isArray(seriesResult?.data)
    ? seriesResult.data.map(row => Number(row.bookings)) : [];
  const primaryProviderHealth = ModelGateway.getProviderHealth('gemini');
  const backupProviderHealth = ModelGateway.getProviderHealth('nvidia');
  const runtimeOperational = Boolean(primaryProviderHealth.healthy || backupProviderHealth.healthy);
  const runtimeDegraded = Boolean(
    runtimeOperational && (!primaryProviderHealth.healthy || !backupProviderHealth.healthy)
  );
  const overallStatus =
    unavailableSources.length === 0
      ? 'ok'
      : unavailableSources.length >= 5
        ? 'unavailable'
        : 'partial';

  return sxieJson(
    {
      success: true,
      status: overallStatus,
      ...(unavailableSources.length > 0 ? { unavailableSources } : {}),
      organizationId,
      openConflicts: conflicts,
      insights,
      learningProposals: learningProposals.filter((p) => p.status === 'pending'),
      pendingApprovals: pendingActions,
      bookingDemandForecast: forecastWave1({ metric: 'booking_demand', dailySeries }),
      activePlans: plans.filter((p) => p.status === 'running' || p.status === 'awaiting_approval'),
      aiRuntimeHealth: {
        operational: runtimeOperational,
        degraded: runtimeDegraded,
      },
      recentTraces: listRecentSpans(organizationId, 20),
    },
    { correlationId }
  );
}

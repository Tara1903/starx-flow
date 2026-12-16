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

  const [conflicts, insights, learningProposals] = await Promise.all([
    KnowledgeConflictDetector.listOpenConflicts(organizationId),
    ProactiveInsightsEngine.listInsights(organizationId, 'open'),
    LearningEngine.listProposals(organizationId),
  ]);

  const plans = PlanningEngine.listPlans(organizationId);
  const pendingActions = ActionRegistry.listActions(organizationId).filter(
    (a) => a.status === 'awaiting_approval'
  );

  return sxieJson(
    {
      success: true,
      organizationId,
      openConflicts: conflicts,
      insights,
      learningProposals: learningProposals.filter((p) => p.status === 'pending'),
      pendingApprovals: pendingActions,
      activePlans: plans.filter((p) => p.status === 'running' || p.status === 'awaiting_approval'),
      providerHealth: {
        gemini: ModelGateway.getProviderHealth('gemini'),
        nvidia: ModelGateway.getProviderHealth('nvidia'),
      },
      recentTraces: listRecentSpans(organizationId, 20),
    },
    { correlationId }
  );
}

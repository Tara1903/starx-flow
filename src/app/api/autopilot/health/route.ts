import { NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { resolveEffectiveAutonomy } from '@/lib/autopilot/policyEngine';
import { checkAiProviderFallbackHealth } from '@/lib/autopilot/selfHealingEngine';
import { buildWorkspaceAutopilotContext } from '@/lib/autopilot/workspaceContext';
import { listAllAutopilotCapabilities } from '@/lib/autopilot/capabilityRegistry';
import { getBudgetUtilizationSnapshot } from '@/lib/autopilot/budgetController';

export async function GET(req: Request) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const ctx = buildWorkspaceAutopilotContext(auth.session, req);
  const policy = await resolveEffectiveAutonomy(ctx, 'business.analytics.summary', 'class_a_read', 1);
  const providers = checkAiProviderFallbackHealth();
  const budget = await getBudgetUtilizationSnapshot({ domainScope: 'workspace', organizationId: auth.session.organizationId });
  return NextResponse.json(
    {
      ok: true,
      data: {
        status: policy.emergencyPaused ? 'paused' : 'operational',
        effectiveMaxLevel: policy.effectiveMaxLevel,
        emergencyPaused: policy.emergencyPaused,
        providers,
        budget,
        totalRegisteredCapabilities: listAllAutopilotCapabilities().length,
        billingNote: 'Usage metering separated from customer billing (flat 1 credit/turn preserved).',
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

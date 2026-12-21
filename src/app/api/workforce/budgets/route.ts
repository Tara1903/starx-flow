import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { getBudgetUtilizationSnapshot } from '@/lib/autopilot/budgetController';
import { getWorkspaceSlotSummary } from '@/lib/workforce/registry';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  const [util, slots] = await Promise.all([
    getBudgetUtilizationSnapshot({ domainScope: 'workspace', organizationId: auth.session.organizationId }),
    getWorkspaceSlotSummary(auth.session.organizationId),
  ]);
  let policies: unknown[] = [];
  if (isSupabaseAdminConfigured) {
    const { data } = await supabaseAdmin
      .from('workforce_budget_policies')
      .select('id, scope_level, scope_ref, monthly_credits_limit, monthly_provider_requests_limit, monthly_provider_tokens_limit, monthly_tool_calls_limit, max_concurrent_tasks, is_paused')
      .eq('domain_scope', 'workspace')
      .eq('organization_id', auth.session.organizationId);
    policies = data || [];
  }
  return NextResponse.json(
    {
      ok: true,
      data: {
        utilization: util,
        slots,
        policies,
        billingNote: 'Flat 1 credit/turn interactive billing and non-billable proactive policy preserved. Zero new fees.',
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

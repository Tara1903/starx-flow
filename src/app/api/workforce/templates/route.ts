import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import {
  CROSS_APP_WORKFLOW_TEMPLATES,
  CUSTOMER_SPECIALIST_TEMPLATES,
  INDUSTRY_TEAM_TEMPLATES,
} from '@/lib/workforce/templates';

export async function GET(req: NextRequest) {
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status, headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json(
    {
      ok: true,
      data: {
        specialists: CUSTOMER_SPECIALIST_TEMPLATES,
        industryTeams: INDUSTRY_TEAM_TEMPLATES,
        crossAppWorkflows: CROSS_APP_WORKFLOW_TEMPLATES.filter((w) => w.industry !== 'platform_internal'),
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

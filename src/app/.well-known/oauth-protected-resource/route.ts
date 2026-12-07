import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  return NextResponse.json({
    resource: `${origin}/api/mcp`,
    authorization_servers: [origin],
    bearer_methods_supported: ['header'],
    scopes_supported: [
      'sales.read',
      'crm.read',
      'tasks.read',
      'offers.read',
      'offers.preview',
      'sales.report.read',
    ],
  });
}

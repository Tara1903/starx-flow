import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  return NextResponse.json({
    issuer: origin,
    authorization_endpoint: `${origin}/api/sales/oauth/authorize`,
    token_endpoint: `${origin}/api/sales/oauth/token`,
    registration_endpoint: `${origin}/api/sales/v1/oauth/register`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none', 'client_secret_post'],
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

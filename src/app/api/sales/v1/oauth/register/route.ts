import { NextRequest, NextResponse } from 'next/server';
import { registerSalesOAuthClient } from '@/lib/sales/oauthServer';
import { SalesApiError } from '@/lib/sales/salesApiService';

export async function POST(req: NextRequest) {
  if (process.env.SALES_MCP_ENABLED !== 'true' && process.env.NODE_ENV !== 'test') {
    return NextResponse.json(
      { error: 'temporarily_unavailable', error_description: 'Custom MCP OAuth registration is currently disabled.' },
      { status: 503 }
    );
  }
  try {
    const body = await req.json().catch(() => null);
    const client = await registerSalesOAuthClient(req.nextUrl.origin, body);
    return NextResponse.json(
      {
        client_id: client.clientId,
        client_name: client.clientName,
        redirect_uris: client.redirectUris,
        resource_uri: client.resourceUri,
        scope: client.allowedScopes.join(' '),
        grant_types: ['authorization_code'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        pkce_required: true,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof SalesApiError) {
      return NextResponse.json({ error: err.code, error_description: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'server_error', error_description: 'Failed to register OAuth client' }, { status: 500 });
  }
}

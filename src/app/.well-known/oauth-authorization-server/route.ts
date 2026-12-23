import { NextRequest, NextResponse } from 'next/server';
import { CONNECT_SCOPES, connectCorsHeaders, getCanonicalOrigin } from '@/lib/connect/contracts';
import { getConnectGateState } from '@/lib/connect/flags';
import { hasConnectOAuthSigningSecret } from '@/lib/connect/oauthServer';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: connectCorsHeaders(req.headers.get('origin'), { publicMetadata: true }) });
}

/**
 * RFC 8414 OAuth 2.1 Authorization Server Metadata for StarX Connect V1.
 * Fails closed with HTTP 503 whenever Connect flags are off, the DB kill switch is active,
 * the database is unreachable, or CONNECT_OAUTH_SIGNING_SECRET is missing in production.
 * Never falsely advertises usable authorization or execution endpoints!
 */
export async function GET(req: NextRequest) {
  const origin = getCanonicalOrigin(req);
  const cors = connectCorsHeaders(req.headers.get('origin'), { publicMetadata: true });
  const gate = await getConnectGateState();
  const secretReady = hasConnectOAuthSigningSecret();

  if (!gate.globalEnabled || !secretReady) {
    return NextResponse.json(
      {
        error: 'temporarily_unavailable',
        error_description: !secretReady
          ? 'StarX Connect OAuth signing configuration is unavailable.'
          : 'StarX Connect authorization server is currently disabled.',
        connect_enabled: gate.globalEnabled,
        mcp_enabled: gate.mcpEnabled,
        sales_mcp_isolated: true,
        source: gate.source,
      },
      {
        status: 503,
        headers: {
          ...cors,
          'Cache-Control': 'no-store',
          'Retry-After': '300',
        },
      }
    );
  }

  return NextResponse.json(
    {
      issuer: origin,
      authorization_endpoint: `${origin}/api/connect/oauth/authorize`,
      token_endpoint: `${origin}/api/connect/oauth/token`,
      registration_endpoint: `${origin}/api/connect/oauth/register`,
      revocation_endpoint: `${origin}/api/connect/oauth/revoke`,
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none', 'client_secret_post'],
      revocation_endpoint_auth_methods_supported: ['none', 'client_secret_post'],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
      scopes_supported: [...CONNECT_SCOPES],
      service_documentation: `${origin}/docs/connect`,
    },
    {
      headers: {
        ...cors,
        'Cache-Control': 'no-store',
      },
    }
  );
}

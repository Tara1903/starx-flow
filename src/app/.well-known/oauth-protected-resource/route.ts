import { NextRequest, NextResponse } from 'next/server';
import { CONNECT_SCOPES, connectCorsHeaders, expectedConnectMcpResource, getCanonicalOrigin } from '@/lib/connect/contracts';
import { getConnectGateState } from '@/lib/connect/flags';
import { hasConnectOAuthSigningSecret } from '@/lib/connect/oauthServer';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: connectCorsHeaders(req.headers.get('origin'), { publicMetadata: true }) });
}

/**
 * RFC 9728 OAuth 2.0 Protected Resource Metadata for StarX Connect MCP Server.
 * Fails closed with HTTP 503 whenever Connect/MCP is disabled, the DB kill switch is active,
 * the database is unreachable, or CONNECT_OAUTH_SIGNING_SECRET is missing in production.
 */
export async function GET(req: NextRequest) {
  const origin = getCanonicalOrigin(req);
  const cors = connectCorsHeaders(req.headers.get('origin'), { publicMetadata: true });
  const gate = await getConnectGateState();
  const secretReady = hasConnectOAuthSigningSecret();

  if (!gate.globalEnabled || !gate.mcpEnabled || !secretReady) {
    return NextResponse.json(
      {
        error: 'temporarily_unavailable',
        error_description: !secretReady
          ? 'StarX Connect OAuth signing configuration is unavailable.'
          : 'StarX Connect MCP protected resource is currently disabled.',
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
      resource: expectedConnectMcpResource(origin),
      authorization_servers: [origin],
      bearer_methods_supported: ['header'],
      scopes_supported: [...CONNECT_SCOPES],
      resource_documentation: `${origin}/docs/connect`,
    },
    {
      headers: {
        ...cors,
        'Cache-Control': 'no-store',
      },
    }
  );
}

import { NextRequest, NextResponse } from 'next/server';
import { CONNECT_SCOPES, connectCorsHeaders, expectedConnectMcpResource, getCanonicalOrigin } from '@/lib/connect/contracts';

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: connectCorsHeaders(req.headers.get('origin')) });
}

/** RFC 9728 OAuth 2.0 Protected Resource Metadata for StarX Connect MCP Server. */
export async function GET(req: NextRequest) {
  const origin = getCanonicalOrigin(req);
  const cors = connectCorsHeaders(req.headers.get('origin'));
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
        'Cache-Control': 'public, max-age=300',
      },
    }
  );
}

import { NextRequest, NextResponse } from 'next/server';
import { CONNECT_SCOPES, connectCorsHeaders, getCanonicalOrigin } from '@/lib/connect/contracts';

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: connectCorsHeaders(req.headers.get('origin')) });
}

/** RFC 8414 OAuth 2.1 Authorization Server Metadata for StarX Connect V1. */
export async function GET(req: NextRequest) {
  const origin = getCanonicalOrigin(req);
  const cors = connectCorsHeaders(req.headers.get('origin'));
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
        'Cache-Control': 'public, max-age=300',
      },
    }
  );
}

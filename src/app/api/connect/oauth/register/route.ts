import { NextRequest, NextResponse } from 'next/server';
import { getConnectGateState } from '@/lib/connect/flags';
import { registerDcrClient } from '@/lib/connect/clientRegistry';
import {
  connectCorsHeaders,
  connectJsonError,
  ConnectError,
  getCorrelationId,
  hashClientIp,
  readBoundedJsonBody,
} from '@/lib/connect/contracts';
import { admitConnectRateLimit, enforceRateLimitOrThrow, rateLimitHeaders } from '@/lib/connect/rateLimit';

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: connectCorsHeaders(req.headers.get('origin')) });
}

export async function POST(req: NextRequest) {
  const requestId = getCorrelationId(req);
  const cors = connectCorsHeaders(req.headers.get('origin'));
  try {
    const gate = await getConnectGateState();
    if (!gate.globalEnabled) {
      throw new ConnectError(503, 'CONNECT_DISABLED', 'StarX Connect OAuth registration is disabled.');
    }

    const ipHash = hashClientIp(req);
    const rl = await admitConnectRateLimit(`connect:dcr:${ipHash}`, 10, 60);
    enforceRateLimitOrThrow(rl);

    const body = await readBoundedJsonBody(req, 32 * 1024);
    const { client, clientSecret } = await registerDcrClient(body, ipHash);

    return NextResponse.json(
      {
        client_id: client.clientId,
        client_name: client.clientName,
        redirect_uris: client.redirectUris,
        scope: client.allowedScopes.join(' '),
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: client.tokenEndpointAuthMethod,
        trust_tier: client.trustTier,
        ...(clientSecret ? { client_secret: clientSecret } : {}),
      },
      {
        status: 201,
        headers: {
          ...cors,
          ...rateLimitHeaders(rl),
          'Cache-Control': 'no-store',
          'x-correlation-id': requestId,
        },
      }
    );
  } catch (err) {
    return connectJsonError(err, requestId, cors);
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getConnectGateState } from '@/lib/connect/flags';
import { exchangeTokenRequest } from '@/lib/connect/oauthServer';
import {
  connectCorsHeaders,
  ConnectError,
  getCanonicalOrigin,
  getCorrelationId,
  hashClientIp,
} from '@/lib/connect/contracts';
import { admitConnectRateLimit, enforceRateLimitOrThrow, rateLimitHeaders } from '@/lib/connect/rateLimit';

async function parseTokenBody(req: Request): Promise<Record<string, string>> {
  const ctype = (req.headers.get('content-type') || '').toLowerCase();
  const buf = await req.arrayBuffer();
  if (buf.byteLength > 16 * 1024) {
    throw new ConnectError(413, 'PAYLOAD_TOO_LARGE', 'Token request exceeds 16 KiB limit.');
  }
  const text = Buffer.from(buf).toString('utf8');
  if (ctype.includes('application/x-www-form-urlencoded')) {
    const out: Record<string, string> = {};
    for (const [k, v] of new URLSearchParams(text).entries()) out[k] = v;
    return out;
  }
  try {
    const json = JSON.parse(text || '{}') as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(json)) {
      if (typeof v === 'string') out[k] = v;
    }
    return out;
  } catch {
    throw new ConnectError(400, 'invalid_request', 'Malformed token request body.');
  }
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: connectCorsHeaders(req.headers.get('origin')) });
}

export async function POST(req: NextRequest) {
  const requestId = getCorrelationId(req);
  const cors = connectCorsHeaders(req.headers.get('origin'));
  try {
    const gate = await getConnectGateState();
    if (!gate.globalEnabled) {
      throw new ConnectError(503, 'CONNECT_DISABLED', 'StarX Connect OAuth token endpoint is disabled.');
    }

    const params = await parseTokenBody(req);
    const ipHash = hashClientIp(req);
    const rl = await admitConnectRateLimit(`connect:tok:${params.client_id || 'anon'}:${ipHash}`, 30, 60);
    enforceRateLimitOrThrow(rl);

    const origin = getCanonicalOrigin(req);
    const tokenPayload = await exchangeTokenRequest(origin, params, requestId, ipHash);

    return NextResponse.json(tokenPayload, {
      status: 200,
      headers: {
        ...cors,
        ...rateLimitHeaders(rl),
        'Cache-Control': 'no-store',
        Pragma: 'no-cache',
        'x-correlation-id': requestId,
      },
    });
  } catch (err) {
    const ce = err instanceof ConnectError ? err : new ConnectError(500, 'server_error', 'Token exchange failed.');
    return NextResponse.json(
      { error: ce.code, error_description: ce.message },
      {
        status: ce.status,
        headers: { ...cors, 'Cache-Control': 'no-store', 'x-correlation-id': requestId },
      }
    );
  }
}

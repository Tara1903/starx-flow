import { NextRequest, NextResponse } from 'next/server';
import { getConnectGateState } from '@/lib/connect/flags';
import { revokeConnectToken } from '@/lib/connect/oauthServer';
import {
  connectCorsHeaders,
  ConnectError,
  getCorrelationId,
  hashClientIp,
} from '@/lib/connect/contracts';

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: connectCorsHeaders(req.headers.get('origin')) });
}

/** RFC 7009 OAuth 2.0 Token Revocation — revokes entire refresh/access family immediately. */
export async function POST(req: NextRequest) {
  const requestId = getCorrelationId(req);
  const cors = connectCorsHeaders(req.headers.get('origin'));
  try {
    const gate = await getConnectGateState();
    if (!gate.globalEnabled) {
      return NextResponse.json(
        { error: 'temporarily_unavailable', error_description: 'StarX Connect revocation is disabled.' },
        { status: 503, headers: { ...cors, 'Cache-Control': 'no-store' } }
      );
    }
    const ctype = (req.headers.get('content-type') || '').toLowerCase();
    const raw = await req.text();
    let token = '';
    let clientId: string | undefined;
    if (ctype.includes('application/x-www-form-urlencoded')) {
      const sp = new URLSearchParams(raw);
      token = sp.get('token') || '';
      clientId = sp.get('client_id') || undefined;
    } else {
      const json = JSON.parse(raw || '{}') as Record<string, unknown>;
      token = typeof json.token === 'string' ? json.token : '';
      clientId = typeof json.client_id === 'string' ? json.client_id : undefined;
    }

    await revokeConnectToken(token, clientId, requestId, hashClientIp(req));
    return new NextResponse(null, {
      status: 200,
      headers: { ...cors, 'Cache-Control': 'no-store', 'x-correlation-id': requestId },
    });
  } catch (err) {
    const ce = err instanceof ConnectError ? err : new ConnectError(400, 'invalid_request', 'Invalid revocation request.');
    return NextResponse.json(
      { error: ce.code, error_description: ce.message },
      { status: ce.status, headers: { ...cors, 'Cache-Control': 'no-store', 'x-correlation-id': requestId } }
    );
  }
}

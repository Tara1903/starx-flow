import { NextRequest, NextResponse } from 'next/server';
import { exchangeOAuthAuthorizationCode } from '@/lib/sales/oauthServer';
import { SalesApiError } from '@/lib/sales/salesApiService';

export async function POST(req: NextRequest) {
  if (process.env.SALES_MCP_ENABLED !== 'true' && process.env.NODE_ENV !== 'test') {
    return NextResponse.json(
      { error: 'temporarily_unavailable', error_description: 'Custom MCP OAuth token exchange is currently disabled.' },
      { status: 503 }
    );
  }
  try {
    const contentType = req.headers.get('content-type') || '';
    let params: Record<string, string> = {};
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const text = await req.text();
      const usp = new URLSearchParams(text);
      for (const [k, v] of usp.entries()) params[k] = v;
    } else {
      const json = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      for (const [k, v] of Object.entries(json)) {
        if (typeof v === 'string') params[k] = v;
      }
    }

    const tokenRes = await exchangeOAuthAuthorizationCode(req.nextUrl.origin, params);
    return NextResponse.json(tokenRes, { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } });
  } catch (err) {
    if (err instanceof SalesApiError) {
      return NextResponse.json({ error: err.code, error_description: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'server_error', error_description: 'Token exchange failed' }, { status: 500 });
  }
}

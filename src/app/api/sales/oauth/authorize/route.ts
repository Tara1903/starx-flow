import { NextRequest, NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { type SalesScope } from '@/lib/sales/capabilityProfile';
import {
  ALLOWED_MCP_SCOPES,
  expectedMcpResourceUri,
  issueSignedAuthorizationCode,
  loadOAuthClient,
} from '@/lib/sales/oauthServer';

export async function GET(req: NextRequest) {
  if (process.env.SALES_MCP_ENABLED !== 'true' && process.env.NODE_ENV !== 'test') {
    return NextResponse.json(
      { error: 'temporarily_unavailable', error_description: 'Custom MCP OAuth authorization is currently disabled.' },
      { status: 503 }
    );
  }
  const auth = await authenticateStaffRequest(req);
  if (!auth.authenticated) {
    return NextResponse.json({ error: 'login_required', error_description: auth.error }, { status: 401 });
  }

  const sp = req.nextUrl.searchParams;
  const clientId = sp.get('client_id') || '';
  const redirectUri = sp.get('redirect_uri') || '';
  const responseType = sp.get('response_type') || '';
  const codeChallenge = sp.get('code_challenge') || '';
  const codeChallengeMethod = sp.get('code_challenge_method') || '';
  const resource = (sp.get('resource') || expectedMcpResourceUri(req.nextUrl.origin)).replace(/\/$/, '');
  const state = sp.get('state') || '';

  if (responseType !== 'code' || codeChallengeMethod !== 'S256' || codeChallenge.length < 43) {
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'PKCE S256 and response_type=code are mandatory.' },
      { status: 400 }
    );
  }

  const client = await loadOAuthClient(clientId);
  if (!client || !client.isActive || !client.redirectUris.includes(redirectUri)) {
    return NextResponse.json({ error: 'invalid_client', error_description: 'Client or redirect_uri is unauthorized.' }, { status: 400 });
  }
  if (resource !== client.resourceUri) {
    return NextResponse.json({ error: 'invalid_target', error_description: 'Audience mismatch.' }, { status: 400 });
  }

  const requestedScopes = (sp.get('scope') || client.allowedScopes.join(' '))
    .split(/\s+/)
    .filter((s): s is SalesScope => ALLOWED_MCP_SCOPES.includes(s as SalesScope) && client.allowedScopes.includes(s as SalesScope));

  const code = issueSignedAuthorizationCode({
    clientId,
    redirectUri,
    organizationId: auth.session.organizationId,
    userId: auth.session.user.id,
    resourceUri: resource,
    scopes: requestedScopes.length > 0 ? requestedScopes : client.allowedScopes,
    codeChallenge,
    codeChallengeMethod: 'S256',
  });

  if (sp.get('mode') === 'json') {
    return NextResponse.json({ code, state, redirect_uri: redirectUri });
  }

  const target = new URL(redirectUri);
  target.searchParams.set('code', code);
  if (state) target.searchParams.set('state', state);
  return NextResponse.redirect(target.toString(), { status: 302 });
}

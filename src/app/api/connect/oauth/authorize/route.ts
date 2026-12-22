/**
 * StarX Connect V1 — OAuth 2.1 Consent Authorization Endpoint
 *
 * GET: Redirects cleanly to the trusted StarX Flow /oauth/consent UI (NEVER auto-issues codes!).
 * POST: Validates authenticated StarX session, CSRF token, workspace membership,
 *       user decision (approve/deny), exact client redirect URI, and issues single-use code.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { getConnectGateState } from '@/lib/connect/flags';
import {
  ConnectError,
  connectJsonError,
  connectJsonOk,
  getCanonicalOrigin,
  getCorrelationId,
  hashClientIp,
  normalizeScopes,
  readBoundedJsonBody,
} from '@/lib/connect/contracts';
import {
  issueConsentAndAuthCode,
  recordConnectSecurityEvent,
  validateAuthorizationRequest,
  verifyConsentCsrfToken,
} from '@/lib/connect/oauthServer';
import { admitConnectRateLimit, enforceRateLimitOrThrow } from '@/lib/connect/rateLimit';

const ConsentDecisionSchema = z
  .object({
    decision: z.enum(['approve', 'deny']),
    consent_token: z.string().min(20).max(2048),
    organization_id: z.string().uuid(),
    approved_scopes: z.array(z.string().max(64)).max(25),
    client_id: z.string().min(4).max(512),
    redirect_uri: z.string().url().max(512),
    resource: z.string().url().max(512).optional(),
    code_challenge: z.string().min(43).max(128),
    code_challenge_method: z.literal('S256'),
    state: z.string().min(8).max(256),
  })
  .strict();

export async function GET(req: NextRequest) {
  const requestId = getCorrelationId(req);
  try {
    const gate = await getConnectGateState();
    if (!gate.globalEnabled) {
      throw new ConnectError(503, 'CONNECT_DISABLED', 'StarX Connect authorization is disabled.');
    }
    const origin = getCanonicalOrigin(req);
    const sp = req.nextUrl.searchParams;
    const validated = await validateAuthorizationRequest({
      origin,
      clientId: sp.get('client_id') || '',
      redirectUri: sp.get('redirect_uri') || '',
      responseType: sp.get('response_type') || '',
      codeChallenge: sp.get('code_challenge') || '',
      codeChallengeMethod: sp.get('code_challenge_method') || '',
      scope: sp.get('scope') || undefined,
      resource: sp.get('resource') || undefined,
      state: sp.get('state') || '',
    });

    const consentUrl = new URL('/oauth/consent', origin);
    consentUrl.searchParams.set('client_id', validated.client.clientId);
    consentUrl.searchParams.set('redirect_uri', validated.redirectUri);
    consentUrl.searchParams.set('resource', validated.resourceUri);
    consentUrl.searchParams.set('scope', validated.requestedScopes.join(' '));
    consentUrl.searchParams.set('code_challenge', sp.get('code_challenge') || '');
    consentUrl.searchParams.set('code_challenge_method', 'S256');
    consentUrl.searchParams.set('state', sp.get('state') || '');
    return NextResponse.redirect(consentUrl, { status: 302, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return connectJsonError(err, requestId);
  }
}

export async function POST(req: NextRequest) {
  const requestId = getCorrelationId(req);
  try {
    const gate = await getConnectGateState();
    if (!gate.globalEnabled) {
      throw new ConnectError(503, 'CONNECT_DISABLED', 'StarX Connect authorization is disabled.');
    }

    const ipHash = hashClientIp(req);
    const rl = await admitConnectRateLimit(`connect:authz:${ipHash}`, 30, 60);
    enforceRateLimitOrThrow(rl);

    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      throw new ConnectError(401, 'UNAUTHORIZED', 'Sign in to StarX Flow before approving external access.');
    }

    const raw = await readBoundedJsonBody(req, 32 * 1024);
    const parsed = ConsentDecisionSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ConnectError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid consent payload.');
    }
    const input = parsed.data;

    // CSRF binding prevents login CSRF & consent parameter tampering!
    const csrf = verifyConsentCsrfToken(input.consent_token);
    if (
      csrf.userId !== auth.session.user.id ||
      csrf.clientId !== input.client_id ||
      csrf.redirectUri !== input.redirect_uri ||
      csrf.state !== input.state
    ) {
      await recordConnectSecurityEvent({
        eventType: 'consent_csrf_mismatch',
        severity: 'high',
        clientId: input.client_id,
        userId: auth.session.user.id,
        requestId,
        ipHash,
      });
      throw new ConnectError(403, 'CONSENT_TAMPERED', 'Consent parameters do not match issued authorization request.');
    }

    const origin = getCanonicalOrigin(req);
    const validated = await validateAuthorizationRequest({
      origin,
      clientId: input.client_id,
      redirectUri: input.redirect_uri,
      responseType: 'code',
      codeChallenge: input.code_challenge,
      codeChallengeMethod: input.code_challenge_method,
      scope: input.approved_scopes.join(' ') || undefined,
      resource: input.resource,
      state: input.state,
    });

    if (input.decision === 'deny') {
      await recordConnectSecurityEvent({
        eventType: 'consent_denied',
        severity: 'info',
        clientId: validated.client.clientId,
        userId: auth.session.user.id,
        organizationId: input.organization_id,
        requestId,
        ipHash,
      });
      const denyUrl = new URL(validated.redirectUri);
      denyUrl.searchParams.set('error', 'access_denied');
      denyUrl.searchParams.set('state', input.state);
      denyUrl.searchParams.set('iss', origin);
      return connectJsonOk({ decision: 'deny', redirectUrl: denyUrl.toString() }, requestId);
    }

    // Verify user belongs to the EXACT selected workspace (prevents workspace substitution!)
    if (isSupabaseAdminConfigured) {
      const { data: membership } = await supabaseAdmin
        .from('organization_members')
        .select('role')
        .eq('organization_id', input.organization_id)
        .eq('user_id', auth.session.user.id)
        .maybeSingle();

      if (!membership) {
        throw new ConnectError(403, 'WORKSPACE_ACCESS_DENIED', 'You are not a member of the selected workspace.');
      }
      const { data: org } = await supabaseAdmin
        .from('organizations')
        .select('status')
        .eq('id', input.organization_id)
        .maybeSingle();
      if (!org || org.status === 'suspended') {
        throw new ConnectError(403, 'WORKSPACE_SUSPENDED', 'Selected workspace is suspended.');
      }
    }

    const approved = normalizeScopes(input.approved_scopes).filter((s) => validated.client.allowedScopes.includes(s));
    const issued = await issueConsentAndAuthCode({
      origin,
      clientId: validated.client.clientId,
      userId: auth.session.user.id,
      organizationId: input.organization_id,
      redirectUri: validated.redirectUri,
      resourceUri: validated.resourceUri,
      approvedScopes: approved,
      codeChallenge: input.code_challenge,
      codeChallengeMethod: 'S256',
      state: input.state,
      requestId,
      ipHash,
    });

    if (isSupabaseAdminConfigured) {
      await supabaseAdmin.from('connect_acquisition_events').insert({
        event_type: 'authorization_succeeded',
        host_platform: validated.client.trustTier === 'verified_partner' ? validated.client.clientName.toLowerCase() : 'generic',
        client_id: validated.client.clientId,
        organization_id: input.organization_id,
        request_id: requestId,
      });
    }

    return connectJsonOk(
      { decision: 'approve', grantId: issued.grantId, redirectUrl: issued.redirectUrl },
      requestId
    );
  } catch (err) {
    return connectJsonError(err, requestId);
  }
}

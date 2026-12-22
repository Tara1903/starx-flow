import { NextRequest } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { getConnectGateState } from '@/lib/connect/flags';
import {
  CONNECT_SCOPE_DESCRIPTIONS,
  ConnectError,
  connectJsonError,
  connectJsonOk,
  getCanonicalOrigin,
  getCorrelationId,
} from '@/lib/connect/contracts';
import { signConsentCsrfToken, validateAuthorizationRequest } from '@/lib/connect/oauthServer';

export async function GET(req: NextRequest) {
  const requestId = getCorrelationId(req);
  try {
    const gate = await getConnectGateState();
    if (!gate.globalEnabled) {
      throw new ConnectError(503, 'CONNECT_DISABLED', 'StarX Connect authorization is disabled.');
    }

    const sp = req.nextUrl.searchParams;
    const origin = getCanonicalOrigin(req);
    const validated = await validateAuthorizationRequest({
      origin,
      clientId: sp.get('client_id') || '',
      redirectUri: sp.get('redirect_uri') || '',
      responseType: sp.get('response_type') || 'code',
      codeChallenge: sp.get('code_challenge') || '',
      codeChallengeMethod: sp.get('code_challenge_method') || '',
      scope: sp.get('scope') || undefined,
      resource: sp.get('resource') || undefined,
      state: sp.get('state') || '',
    });

    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      throw new ConnectError(401, 'UNAUTHORIZED', 'Sign in required to review consent.');
    }

    let workspaces: Array<{ id: string; name: string; role: string; plan: string }> = [];
    if (isSupabaseAdminConfigured) {
      const { data: rows } = await supabaseAdmin
        .from('organization_members')
        .select('role, organizations:organization_id (id, name, plan, status)')
        .eq('user_id', auth.session.user.id);

      for (const r of (rows || []) as Array<Record<string, unknown>>) {
        const org = r.organizations as { id?: string; name?: string; plan?: string; status?: string } | null;
        if (org?.id && org.status !== 'suspended') {
          workspaces.push({
            id: org.id,
            name: org.name || 'Workspace',
            role: String(r.role || 'member'),
            plan: String(org.plan || 'trial'),
          });
        }
      }
    } else if (auth.session.organizationId) {
      workspaces = [{ id: auth.session.organizationId, name: 'Test Workspace', role: auth.session.role, plan: 'growth' }];
    }

    const consentToken = signConsentCsrfToken({
      userId: auth.session.user.id,
      clientId: validated.client.clientId,
      redirectUri: validated.redirectUri,
      state: sp.get('state') || '',
      exp: Date.now() + 10 * 60 * 1000,
    });

    return connectJsonOk(
      {
        consentToken,
        client: {
          clientId: validated.client.clientId,
          clientName: validated.client.clientName,
          clientKind: validated.client.clientKind,
          trustTier: validated.client.trustTier,
          verifiedOrigin: validated.client.verifiedOrigin,
          redirectUri: validated.redirectUri,
        },
        resourceUri: validated.resourceUri,
        requestedScopes: validated.requestedScopes.map((scope) => ({
          scope,
          ...CONNECT_SCOPE_DESCRIPTIONS[scope],
        })),
        workspaces,
      },
      requestId
    );
  } catch (err) {
    return connectJsonError(err, requestId);
  }
}

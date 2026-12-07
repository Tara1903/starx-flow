import crypto from 'node:crypto';
import { z } from 'zod';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  getInMemoryOAuthClient,
  hashToken,
  registerInMemoryOAuthClient,
  registerInMemoryOAuthToken,
  type SalesOAuthClientRecord,
  type SalesScope,
} from './capabilityProfile';
import { SalesApiError } from './salesApiService';

export const ALLOWED_MCP_SCOPES: SalesScope[] = [
  'sales.read',
  'crm.read',
  'tasks.read',
  'offers.read',
  'offers.preview',
  'sales.report.read',
];

const RegisterClientSchema = z.object({
  client_name: z.string().trim().min(2).max(120),
  redirect_uris: z.array(z.string().url()).min(1).max(5),
  resource_uri: z.string().url().optional(),
  scope: z.string().optional(),
  token_endpoint_auth_method: z.enum(['none', 'client_secret_post']).optional().default('none'),
  grant_types: z.array(z.string()).optional(),
}).strict();

function authCodeSecret(): string {
  return process.env.SALES_OAUTH_CODE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'starx-staging-oauth-code-secret';
}

export function expectedMcpResourceUri(origin: string): string {
  return `${origin.replace(/\/$/, '')}/api/mcp`;
}

export function isAllowedOAuthRedirectUri(uri: string): boolean {
  try {
    const u = new URL(uri);
    if (u.hash) return false;
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
      return u.protocol === 'http:' || u.protocol === 'https:';
    }
    if (u.protocol !== 'https:') return false;
    return (
      u.hostname === 'chatgpt.com' ||
      u.hostname === 'chat.openai.com' ||
      u.hostname.endsWith('.runs-on.dev') ||
      u.hostname.endsWith('.vercel.app')
    );
  } catch {
    return false;
  }
}

export async function registerSalesOAuthClient(origin: string, rawBody: unknown): Promise<SalesOAuthClientRecord> {
  const parsed = RegisterClientSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new SalesApiError(400, 'invalid_client_metadata', parsed.error.issues[0]?.message || 'Invalid OAuth client metadata.');
  }

  if (parsed.data.grant_types && parsed.data.grant_types.includes('password')) {
    throw new SalesApiError(400, 'unsupported_grant_type', 'Resource Owner Password Credentials grant is prohibited.');
  }

  for (const uri of parsed.data.redirect_uris) {
    if (!isAllowedOAuthRedirectUri(uri)) {
      throw new SalesApiError(400, 'invalid_redirect_uri', `Redirect URI "${uri}" is not in the staging allowlist.`);
    }
  }

  const defaultResource = expectedMcpResourceUri(origin);
  const resourceUri = parsed.data.resource_uri ? parsed.data.resource_uri.replace(/\/$/, '') : defaultResource;
  if (resourceUri !== defaultResource) {
    throw new SalesApiError(400, 'invalid_target', 'OAuth client resource_uri must match this server MCP endpoint.');
  }

  const requestedScopes = parsed.data.scope
    ? parsed.data.scope.split(/\s+/).filter(Boolean)
    : ALLOWED_MCP_SCOPES;
  const grantedScopes: SalesScope[] = [];
  for (const sc of requestedScopes) {
    if (!ALLOWED_MCP_SCOPES.includes(sc as SalesScope)) {
      throw new SalesApiError(400, 'invalid_scope', `Scope "${sc}" is not grantable to restricted OAuth clients.`);
    }
    grantedScopes.push(sc as SalesScope);
  }

  const client: SalesOAuthClientRecord = {
    clientId: `sxf_client_${crypto.randomBytes(12).toString('hex')}`,
    clientName: parsed.data.client_name,
    redirectUris: parsed.data.redirect_uris,
    resourceUri,
    allowedScopes: grantedScopes.length > 0 ? grantedScopes : ALLOWED_MCP_SCOPES,
    pkceRequired: true,
    isActive: true,
  };

  registerInMemoryOAuthClient(client);
  if (isSupabaseAdminConfigured) {
    await supabaseAdmin.from('sales_oauth_clients').insert({
      client_id: client.clientId,
      client_name: client.clientName,
      redirect_uris: client.redirectUris,
      resource_uri: client.resourceUri,
      allowed_scopes: client.allowedScopes,
      pkce_required: true,
      is_active: true,
    });
  }

  return client;
}

export async function loadOAuthClient(clientId: string): Promise<SalesOAuthClientRecord | null> {
  const mem = getInMemoryOAuthClient(clientId);
  if (mem) return mem;
  if (isSupabaseAdminConfigured) {
    const { data } = await supabaseAdmin
      .from('sales_oauth_clients')
      .select('*')
      .eq('client_id', clientId)
      .maybeSingle();
    if (data) {
      const rec: SalesOAuthClientRecord = {
        clientId: data.client_id,
        clientName: data.client_name,
        redirectUris: data.redirect_uris,
        resourceUri: data.resource_uri,
        allowedScopes: data.allowed_scopes as SalesScope[],
        pkceRequired: Boolean(data.pkce_required),
        isActive: Boolean(data.is_active),
      };
      registerInMemoryOAuthClient(rec);
      return rec;
    }
  }
  return null;
}

export function issueSignedAuthorizationCode(params: {
  clientId: string;
  redirectUri: string;
  organizationId: string;
  userId: string;
  resourceUri: string;
  scopes: SalesScope[];
  codeChallenge: string;
  codeChallengeMethod: 'S256';
}): string {
  const payload = JSON.stringify({
    ...params,
    exp: Date.now() + 5 * 60 * 1000,
    jti: crypto.randomUUID(),
  });
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', authCodeSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export async function exchangeOAuthAuthorizationCode(
  origin: string,
  params: Record<string, string>
): Promise<{
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  scope: string;
  resource: string;
}> {
  if (params.grant_type === 'password') {
    throw new SalesApiError(400, 'unsupported_grant_type', 'Password grant is forbidden; use authorization_code with PKCE S256.');
  }
  if (params.grant_type !== 'authorization_code') {
    throw new SalesApiError(400, 'unsupported_grant_type', 'Only authorization_code grant is supported.');
  }

  const code = params.code || '';
  const parts = code.split('.');
  if (parts.length !== 2) {
    throw new SalesApiError(400, 'invalid_grant', 'Malformed authorization code.');
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', authCodeSecret()).update(encoded).digest('base64url');
  if (sig.length !== expectedSig.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
    throw new SalesApiError(400, 'invalid_grant', 'Authorization code signature mismatch.');
  }

  const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
    clientId: string;
    redirectUri: string;
    organizationId: string;
    userId: string;
    resourceUri: string;
    scopes: SalesScope[];
    codeChallenge: string;
    codeChallengeMethod: string;
    exp: number;
  };

  if (Date.now() > parsed.exp) {
    throw new SalesApiError(400, 'invalid_grant', 'Authorization code has expired.');
  }
  if (params.client_id !== parsed.clientId || params.redirect_uri !== parsed.redirectUri) {
    throw new SalesApiError(400, 'invalid_grant', 'client_id or redirect_uri mismatch.');
  }

  const client = await loadOAuthClient(parsed.clientId);
  if (!client || !client.isActive || !client.redirectUris.includes(parsed.redirectUri)) {
    throw new SalesApiError(400, 'invalid_client', 'Client is inactive or redirect URI mismatch.');
  }

  // PKCE S256 verification
  const verifier = params.code_verifier || '';
  if (!verifier || verifier.length < 43) {
    throw new SalesApiError(400, 'invalid_grant', 'Valid PKCE code_verifier is required.');
  }
  const computedChallenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  if (computedChallenge !== parsed.codeChallenge) {
    throw new SalesApiError(400, 'invalid_grant', 'PKCE code_verifier failed S256 check.');
  }

  const expectedRes = expectedMcpResourceUri(origin);
  const requestedResource = (params.resource || parsed.resourceUri).replace(/\/$/, '');
  if (requestedResource !== parsed.resourceUri || requestedResource !== expectedRes) {
    throw new SalesApiError(400, 'invalid_target', 'Requested token resource URI does not match MCP resource.');
  }

  const expiresInSeconds = 3600;
  const expiresAt = new Date(Date.now() + expiresInSeconds * 1000).toISOString();
  const rawToken = `sxf_mcp_${crypto.randomBytes(24).toString('base64url')}`;
  const tokenHash = hashToken(rawToken);

  registerInMemoryOAuthToken(rawToken, {
    organizationId: parsed.organizationId,
    userId: parsed.userId,
    clientId: client.clientId,
    resourceUri: parsed.resourceUri,
    scopes: parsed.scopes,
    expiresAt,
    revokedAt: null,
  });

  if (isSupabaseAdminConfigured) {
    await supabaseAdmin.from('sales_oauth_tokens').insert({
      token_hash: tokenHash,
      organization_id: parsed.organizationId,
      user_id: parsed.userId,
      client_id: client.clientId,
      resource_uri: parsed.resourceUri,
      scopes: parsed.scopes,
      expires_at: expiresAt,
    });
  }

  return {
    access_token: rawToken,
    token_type: 'Bearer',
    expires_in: expiresInSeconds,
    scope: parsed.scopes.join(' '),
    resource: parsed.resourceUri,
  };
}

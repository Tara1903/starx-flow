/**
 * StarX Agentic Workforce V1 — Safe External REST Execution Adapter
 * Executes allowlisted tenant REST HTTPS endpoints (and Tier 2 provider operations)
 * through egressGuard.ts + credentialBroker.ts.
 * NEVER acts as an unrestricted HTTP proxy!
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { screenUntrustedContent, stripSecretsFromText } from '@/lib/autopilot/contextAndMemory';
import { safeEgressFetch } from '../egressGuard';
import { scrubCredentialValues, withDecryptedCredential } from '../credentialBroker';
import { resolveProviderAdapterSpec } from './catalog';
import type { AutopilotScope } from '@/lib/autopilot/types';

function isPathAllowed(path: string, allowedPrefixes: string[]): boolean {
  if (!path.startsWith('/') || path.includes('..') || path.includes('//') || path.includes('@')) {
    return false;
  }
  if (allowedPrefixes.length === 0) return false; // Fail closed: must declare explicit path allowlist!
  return allowedPrefixes.some((prefix) => prefix === '/' || path === prefix || path.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`) || path.startsWith(`${prefix}?`));
}

export async function executeExternalRestOperation(params: {
  connectionId: string;
  domainScope: AutopilotScope;
  organizationId: string | null;
  operationId: string;
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT';
  path: string;
  body?: Record<string, unknown>;
  allowTestLoopback?: boolean;
}): Promise<{
  ok: boolean;
  status: 'success' | 'authorization_failure' | 'provider_unavailable' | 'retryable_failure' | 'unknown_external_outcome';
  httpStatus?: number;
  data?: unknown;
  errorCode?: string;
  errorMessage?: string;
  retryAfterSeconds?: number;
}> {
  if (!isSupabaseAdminConfigured) {
    return { ok: false, status: 'provider_unavailable', errorCode: 'DB_UNAVAILABLE', errorMessage: 'Database unavailable.' };
  }

  const { data: conn } = await supabaseAdmin
    .from('workforce_external_connections')
    .select('*')
    .eq('id', params.connectionId)
    .eq('domain_scope', params.domainScope)
    .maybeSingle();

  if (!conn || (params.domainScope === 'workspace' && conn.organization_id !== params.organizationId)) {
    return { ok: false, status: 'authorization_failure', errorCode: 'CONNECTION_NOT_FOUND', errorMessage: 'Connection not found in scope.' };
  }
  if (conn.status !== 'connected') {
    return { ok: false, status: 'authorization_failure', errorCode: 'CONNECTION_INACTIVE', errorMessage: `Connection status is "${conn.status}".` };
  }
  if (conn.token_expires_at && Date.parse(conn.token_expires_at) <= Date.now()) {
    await supabaseAdmin
      .from('workforce_external_connections')
      .update({ status: 'expired', updated_at: new Date().toISOString() })
      .eq('id', conn.id);
    return { ok: false, status: 'authorization_failure', errorCode: 'CREDENTIAL_EXPIRED', errorMessage: 'Connection credentials expired; reconnect required.' };
  }

  const spec = resolveProviderAdapterSpec(String(conn.provider_key));
  const baseUrl = String(conn.base_url || spec?.apiBaseUrl || '').replace(/\/+$/, '');
  if (!baseUrl) {
    return { ok: false, status: 'authorization_failure', errorCode: 'NO_BASE_URL', errorMessage: 'Connection has no configured HTTPS base URL.' };
  }

  const allowedPaths: string[] = Array.isArray(conn.allowed_paths) && conn.allowed_paths.length > 0
    ? conn.allowed_paths.map(String)
    : spec?.operations.map((o) => o.pathTemplate.split('{')[0]) || [];

  if (!isPathAllowed(params.path, allowedPaths)) {
    return { ok: false, status: 'authorization_failure', errorCode: 'PATH_NOT_ALLOWLISTED', errorMessage: `Path "${params.path}" is not in connection allowlist.` };
  }

  const targetUrl = `${baseUrl}${params.path}`;
  const method = (params.method || 'GET').toUpperCase();

  const invoke = async (headers: Record<string, string>, secrets: string[]) => {
    try {
      const res = await safeEgressFetch(targetUrl, {
        method,
        headers: {
          Accept: 'application/json',
          ...(params.body ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        body: params.body ? JSON.stringify(params.body) : undefined,
        timeoutMs: Number(conn.timeout_ms || 10_000),
        maxResponseBytes: Number(conn.max_response_bytes || 262_144),
        allowTestLoopback: params.allowTestLoopback,
      });

      if (res.status === 429) {
        const retryAfter = Number(res.headers['retry-after'] || '60') || 60;
        return {
          ok: false,
          status: 'retryable_failure' as const,
          httpStatus: 429,
          retryAfterSeconds: Math.min(300, Math.max(1, retryAfter)),
          errorCode: 'PROVIDER_RATE_LIMITED',
          errorMessage: `External provider rate-limited (429); retry after ${retryAfter}s.`,
        };
      }
      if (res.status === 401 || res.status === 403) {
        if (res.status === 401) {
          await supabaseAdmin
            .from('workforce_external_connections')
            .update({ status: 'expired', last_error_redacted: 'Provider returned HTTP 401', updated_at: new Date().toISOString() })
            .eq('id', conn.id);
        }
        return {
          ok: false,
          status: 'authorization_failure' as const,
          httpStatus: res.status,
          errorCode: 'PROVIDER_AUTH_REJECTED',
          errorMessage: `External provider rejected authorization (HTTP ${res.status}).`,
        };
      }
      if (res.status >= 500) {
        return {
          ok: false,
          status: method === 'GET' ? ('retryable_failure' as const) : ('unknown_external_outcome' as const),
          httpStatus: res.status,
          errorCode: 'PROVIDER_5XX',
          errorMessage: `External provider returned HTTP ${res.status}.`,
        };
      }

      const scrubbed = scrubCredentialValues(stripSecretsFromText(res.bodyText), secrets);
      const screened = screenUntrustedContent(scrubbed);
      let parsed: unknown = screened.sanitized;
      if (!screened.injectionDetected) {
        try {
          parsed = JSON.parse(scrubbed);
        } catch {
          parsed = screened.sanitized.slice(0, 4000);
        }
      }
      return {
        ok: res.status >= 200 && res.status < 300,
        status: res.status >= 200 && res.status < 300 ? ('success' as const) : ('provider_unavailable' as const),
        httpStatus: res.status,
        data: {
          body: parsed,
          injectionFlagged: screened.injectionDetected,
          untrustedNotice: 'External API response is untrusted data.',
        },
      };
    } catch (err) {
      const msg = scrubCredentialValues(stripSecretsFromText(err instanceof Error ? err.message : 'Egress failure'), secrets).slice(0, 300);
      return {
        ok: false,
        status: method === 'GET' ? ('provider_unavailable' as const) : ('unknown_external_outcome' as const),
        errorCode: msg.startsWith('EGRESS_') ? msg.split(':')[0] : 'EXTERNAL_REQUEST_ERROR',
        errorMessage: msg,
      };
    }
  };

  if (conn.encrypted_credentials) {
    return withDecryptedCredential(
      conn.encrypted_credentials,
      {
        domainScope: params.domainScope,
        organizationId: params.organizationId,
        connectionId: conn.id,
        purpose: 'external_connection',
      },
      async (cred) => {
        const headers: Record<string, string> = {};
        const secrets: string[] = [];
        const bearer = typeof cred.bearerToken === 'string' ? cred.bearerToken : typeof cred.accessToken === 'string' ? cred.accessToken : null;
        const apiKey = typeof cred.apiKey === 'string' ? cred.apiKey : null;
        if (bearer) {
          headers.Authorization = `Bearer ${bearer}`;
          secrets.push(bearer);
        } else if (apiKey) {
          const hdr = typeof cred.headerName === 'string' && /^[a-z0-9-]+$/i.test(cred.headerName) ? cred.headerName : 'x-api-key';
          headers[hdr] = apiKey;
          secrets.push(apiKey);
        }
        return invoke(headers, secrets);
      },
      { allowLegacyV1: false }
    );
  }
  return invoke({}, []);
}

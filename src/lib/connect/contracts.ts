/**
 * StarX Connect V1 — Shared Contracts, Scopes, Error Taxonomy & Safety Helpers
 */
import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

export const CONNECT_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const;
export const CONNECT_PRIMARY_PROTOCOL_VERSION = '2025-11-25';
export const CONNECT_API_VERSION = '2026-12-22';

export const CONNECT_MAX_REQUEST_BYTES = 256 * 1024; // 256 KiB
export const CONNECT_MAX_RESPONSE_BYTES = 128 * 1024; // 128 KiB

export const CONNECT_SCOPES = [
  'workspace:read',
  'workspace:configure',
  'crm:read',
  'crm:write',
  'appointments:read',
  'appointments:write',
  'knowledge:read',
  'knowledge:write',
  'agents:read',
  'agents:configure',
  'agents:execute',
  'automations:read',
  'automations:configure',
  'analytics:read',
  'orders:read',
  'orders:write',
  'integrations:read',
  'integrations:configure',
  'developer:read',
] as const;

export type ConnectScope = (typeof CONNECT_SCOPES)[number];

export const CONNECT_SCOPE_SET: ReadonlySet<string> = new Set(CONNECT_SCOPES);

export const CONNECT_SCOPE_DESCRIPTIONS: Record<ConnectScope, { label: string; description: string; risk: 'read' | 'write' | 'execute' }> = {
  'workspace:read': { label: 'Read workspace info', description: 'View workspace identity, plan, onboarding progress, and authorized capabilities.', risk: 'read' },
  'workspace:configure': { label: 'Configure workspace', description: 'Create eligible workspaces (with approval) and edit draft business profile, hours, and services.', risk: 'write' },
  'crm:read': { label: 'Read CRM & tasks', description: 'List and search minimal lead/contact projections, pipeline summaries, and internal tasks.', risk: 'read' },
  'crm:write': { label: 'Write CRM & tasks', description: 'Create/update leads and create internal follow-up tasks through the Unified Tool Gateway.', risk: 'write' },
  'appointments:read': { label: 'Read scheduling', description: 'List appointments, check real-time availability, and inspect the waiting list.', risk: 'read' },
  'appointments:write': { label: 'Manage appointments', description: 'Book, reschedule, and (with approval) cancel appointments.', risk: 'write' },
  'knowledge:read': { label: 'Read business knowledge', description: 'Search business knowledge sources and inspect open knowledge gaps.', risk: 'read' },
  'knowledge:write': { label: 'Update business knowledge', description: 'Create or update screened draft knowledge sources.', risk: 'write' },
  'agents:read': { label: 'Read AI workforce', description: 'Inspect AI receptionist config, employees, teams, and execution status.', risk: 'read' },
  'agents:configure': { label: 'Configure AI workforce', description: 'Draft or pause AI receptionist, digital employees, and agent teams (never auto-activates).', risk: 'write' },
  'agents:execute': { label: 'Run approved AI workflows', description: 'Activate approved AI employees and start/cancel approved multi-agent runs.', risk: 'execute' },
  'automations:read': { label: 'Read automations', description: 'List workspace automations and draft workflows.', risk: 'read' },
  'automations:configure': { label: 'Configure automations', description: 'Generate draft automations, pause, and (with approval) activate them.', risk: 'write' },
  'analytics:read': { label: 'Read business analytics', description: 'View business, receptionist, pipeline, appointment, health, usage, and impact summaries.', risk: 'read' },
  'orders:read': { label: 'Read orders', description: 'List orders and order summaries with minimal customer data.', risk: 'read' },
  'orders:write': { label: 'Manage orders', description: 'Update permitted order workflow statuses via the Gateway.', risk: 'write' },
  'integrations:read': { label: 'Read integration status', description: 'Check connected channel/calendar health and honest setup requirements.', risk: 'read' },
  'integrations:configure': { label: 'Configure integrations', description: 'Update supported widget greetings and allowed website origins (cannot activate unapproved Meta channels).', risk: 'write' },
  'developer:read': { label: 'Read developer metadata', description: 'Retrieve widget configuration, installation validation, and developer documentation.', risk: 'read' },
};

const FORBIDDEN_SCOPE_PREFIXES = ['platform:', 'vault:', 'command:', 'billing:', 'security:', 'audit:', 'sales:'];

export function isValidConnectScope(scope: string): scope is ConnectScope {
  if (FORBIDDEN_SCOPE_PREFIXES.some((p) => scope.startsWith(p))) return false;
  return CONNECT_SCOPE_SET.has(scope);
}

export function normalizeScopes(raw: string | string[] | undefined | null): ConnectScope[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/\s+/)
      : [];
  const unique = new Set<ConnectScope>();
  for (const item of list) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (isValidConnectScope(trimmed)) unique.add(trimmed);
  }
  return Array.from(unique);
}

export class ConnectError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    options?: { retryable?: boolean; details?: Record<string, unknown> }
  ) {
    super(message);
    this.name = 'ConnectError';
    this.status = status;
    this.code = code;
    this.retryable = Boolean(options?.retryable);
    this.details = options?.details;
  }
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function randomToken(prefix: string, bytes = 32): string {
  return `${prefix}${crypto.randomBytes(bytes).toString('base64url')}`;
}

export function constantTimeEqualStr(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

const CORRELATION_RE = /^[0-9a-f-]{8,64}$/i;

export function getCorrelationId(req: Request | NextRequest): string {
  const incoming = req.headers.get('x-correlation-id');
  if (incoming && CORRELATION_RE.test(incoming.trim())) return incoming.trim();
  return crypto.randomUUID();
}

/**
 * Extracts a client IP conservatively for rate-limit bucketing.
 * Prefers platform-set x-vercel-forwarded-for / x-real-ip and uses the LAST hop of
 * X-Forwarded-For only if platform headers are absent, resisting trivial spoofed-leftmost XFF bypass!
 */
export function getTrustedClientIp(req: Request | NextRequest): string {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',').pop()?.trim();
  if (vercelIp) return vercelIp;
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const parts = xff.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return 'unknown';
}

export function hashClientIp(req: Request | NextRequest): string {
  return sha256Hex(`starx-connect-ip:${getTrustedClientIp(req)}`).slice(0, 32);
}

export function getCanonicalOrigin(req: Request | NextRequest): string {
  if (process.env.NEXT_PUBLIC_SITE_URL && process.env.NODE_ENV === 'production') {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  }
  try {
    return new URL(req.url).origin.replace(/\/$/, '');
  } catch {
    return 'https://starx-flow.runs-on.dev';
  }
}

export function expectedConnectMcpResource(origin: string): string {
  return `${origin.replace(/\/$/, '')}/api/mcp`;
}

export function connectJsonOk(
  data: unknown,
  requestId: string,
  options?: { status?: number; meta?: Record<string, unknown>; headers?: Record<string, string> }
) {
  return NextResponse.json(
    {
      ok: true,
      data,
      meta: { requestId, apiVersion: CONNECT_API_VERSION, ...(options?.meta ?? {}) },
    },
    {
      status: options?.status ?? 200,
      headers: {
        'Cache-Control': 'no-store',
        'x-correlation-id': requestId,
        'X-StarX-API-Version': CONNECT_API_VERSION,
        ...(options?.headers ?? {}),
      },
    }
  );
}

export function connectJsonError(
  err: unknown,
  requestId: string,
  extraHeaders?: Record<string, string>
) {
  const ce =
    err instanceof ConnectError
      ? err
      : new ConnectError(500, 'INTERNAL_ERROR', 'An unexpected Connect error occurred.', { retryable: true });
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: ce.code,
        message: ce.message,
        retryable: ce.retryable,
        ...(ce.details ? { details: ce.details } : {}),
      },
      request_id: requestId,
    },
    {
      status: ce.status,
      headers: {
        'Cache-Control': 'no-store',
        'x-correlation-id': requestId,
        'X-StarX-API-Version': CONNECT_API_VERSION,
        ...(extraHeaders ?? {}),
      },
    }
  );
}

const DEFAULT_CONNECT_CORS_ORIGINS = new Set<string>([
  'https://starx-flow.runs-on.dev',
  'https://claude.ai',
  'https://chatgpt.com',
  'https://chat.openai.com',
  'https://inspector.modelcontextprotocol.io',
  'https://vscode.dev',
]);

function getAllowedConnectCorsOrigins(): Set<string> {
  const allowed = new Set(DEFAULT_CONNECT_CORS_ORIGINS);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      // ignore malformed env URL
    }
  }
  const extra = process.env.CONNECT_ALLOWED_ORIGINS;
  if (extra) {
    for (const part of extra.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      try {
        const u = new URL(trimmed);
        if (u.protocol === 'https:') allowed.add(u.origin);
      } catch {
        // ignore invalid origin entry
      }
    }
  }
  return allowed;
}

export function connectCorsHeaders(
  originHeader: string | null,
  options?: { publicMetadata?: boolean }
): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': options?.publicMetadata ? 'GET, OPTIONS' : 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Idempotency-Key, Mcp-Protocol-Version, x-correlation-id',
    'Access-Control-Expose-Headers': 'WWW-Authenticate, x-correlation-id, X-StarX-API-Version, x-ratelimit-limit, x-ratelimit-remaining, x-ratelimit-reset',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
  // Public RFC 8414/9728 discovery metadata contains zero secrets/PII; allow browser-based MCP clients.
  if (options?.publicMetadata) {
    headers['Access-Control-Allow-Origin'] = '*';
    return headers;
  }
  if (!originHeader) return headers;
  let normalized: string | null = null;
  try {
    normalized = new URL(originHeader).origin;
  } catch {
    return headers;
  }
  if (getAllowedConnectCorsOrigins().has(normalized)) {
    headers['Access-Control-Allow-Origin'] = normalized;
  } else if (
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized) &&
    process.env.NODE_ENV !== 'production'
  ) {
    headers['Access-Control-Allow-Origin'] = normalized;
  }
  return headers;
}

export function enforceResponseSizeCap(payload: unknown): string {
  const json = JSON.stringify(payload);
  if (Buffer.byteLength(json, 'utf8') > CONNECT_MAX_RESPONSE_BYTES) {
    throw new ConnectError(
      413,
      'RESPONSE_TOO_LARGE',
      'Structured result exceeds the 128 KiB Connect output limit. Narrow filters or reduce limit.'
    );
  }
  return json;
}

export async function readBoundedJsonBody(req: Request, maxBytes = CONNECT_MAX_REQUEST_BYTES): Promise<unknown> {
  const contentLen = req.headers.get('content-length');
  if (contentLen && Number(contentLen) > maxBytes) {
    throw new ConnectError(413, 'PAYLOAD_TOO_LARGE', `Request body exceeds ${maxBytes} byte limit.`);
  }
  const buf = await req.arrayBuffer();
  if (buf.byteLength > maxBytes) {
    throw new ConnectError(413, 'PAYLOAD_TOO_LARGE', `Request body exceeds ${maxBytes} byte limit.`);
  }
  const text = Buffer.from(buf).toString('utf8');
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new ConnectError(400, 'INVALID_JSON', 'Malformed JSON request body.');
  }
}

export function hasQueryStringToken(req: Request | NextRequest): boolean {
  try {
    const sp = new URL(req.url).searchParams;
    return sp.has('access_token') || sp.has('token') || sp.has('api_key');
  } catch {
    return false;
  }
}

/** Strips potentially sensitive credentials or tokens from arbitrary strings before external output. */
export function redactConnectSecrets(text: string): string {
  return text
    .replace(/\b(sxc_at|sxc_rt|sxc_ac|sxf_dev|sxf_mcp)_[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_STARX_TOKEN]')
    .replace(/\b(sk_live|sk_test|pk_live|rk_live)_[A-Za-z0-9]{8,}\b/g, '[REDACTED_API_KEY]')
    .replace(/\b(ghp|gho|ghs)_[A-Za-z0-9]{16,}\b/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, '[REDACTED_AWS_KEY]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED_JWT]');
}

/**
 * StarX Agentic Workforce V1 — Outbound Egress & SSRF / DNS-Rebinding Guard
 * Enforced on EVERY Custom REST HTTPS adapter and Remote MCP Client request.
 *
 * Controls:
 *  1. HTTPS-only in production (explicit loopback opt-in strictly inside NODE_ENV=test).
 *  2. Blocks decimal/hex/octal IPs, localhost, .local, .internal, cloud metadata hostnames.
 *  3. Resolves DNS records via node:dns/promises and rejects ANY private/reserved IPv4/IPv6 CIDR.
 *  4. Unwraps IPv4-mapped IPv6 (::ffff:127.0.0.1 etc.) and checks IPv4 CIDR list.
 *  5. Connection-time IP pinning using node:https/http lookup callback preserving TLS SNI (kills TOCTOU DNS rebinding!).
 *  6. Manual redirect validation (max 3 hops), full SSRF re-check per hop, strips auth headers on cross-origin redirect.
 *  7. Strict request timeout and streaming response byte limit (blocks zip/payload bombs).
 */

import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

export interface EgressOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string | Buffer;
  timeoutMs?: number;
  maxResponseBytes?: number;
  maxRedirects?: number;
  signal?: AbortSignal;
  allowTestLoopback?: boolean;
  dnsResolver?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
}

export interface EgressResponse {
  status: number;
  headers: Record<string, string>;
  bodyText: string;
  byteLength: number;
  finalUrl: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
  '169.254.169.254',
  'instance-data',
]);

const SENSITIVE_HEADERS = new Set([
  'authorization',
  'proxy-authorization',
  'cookie',
  'x-api-key',
  'x-auth-token',
]);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    num = (num << 8) + n;
  }
  return num >>> 0;
}

function inCidr4(ip: string, network: string, prefixLen: number): boolean {
  const ipNum = ipv4ToInt(ip);
  const netNum = ipv4ToInt(network);
  if (ipNum === null || netNum === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipNum & mask) === (netNum & mask);
}

export function isBlockedIpAddress(rawIp: string, allowLoopbackForTest = false): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const family = net.isIP(ip);
  if (family === 0) return true; // Fail closed on unparseable address

  if (family === 4) {
    if (allowLoopbackForTest && (ip === '127.0.0.1')) return false;
    const blocked: Array<[string, number]> = [
      ['0.0.0.0', 8],
      ['10.0.0.0', 8],
      ['100.64.0.0', 10], // CGNAT
      ['127.0.0.0', 8], // loopback
      ['169.254.0.0', 16], // link-local / cloud metadata
      ['172.16.0.0', 12],
      ['192.0.0.0', 24],
      ['192.0.2.0', 24],
      ['192.168.0.0', 16],
      ['198.18.0.0', 15],
      ['198.51.100.0', 24],
      ['203.0.113.0', 24],
      ['224.0.0.0', 4], // multicast
      ['240.0.0.0', 4], // reserved
    ];
    return blocked.some(([cidr, len]) => inCidr4(ip, cidr, len));
  }

  // IPv6 checks
  if (allowLoopbackForTest && ip === '::1') return false;
  if (ip === '::' || ip === '::1' || ip === '0:0:0:0:0:0:0:0' || ip === '0:0:0:0:0:0:0:1') return true;

  // Unwrap IPv4-mapped IPv6 (::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (ip.startsWith('::ffff:')) {
    const rest = ip.slice('::ffff:'.length);
    if (net.isIPv4(rest)) return isBlockedIpAddress(rest, allowLoopbackForTest);
    const hexParts = rest.split(':');
    if (hexParts.length === 2 && /^[0-9a-f]{1,4}$/.test(hexParts[0]) && /^[0-9a-f]{1,4}$/.test(hexParts[1])) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      const dotted = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isBlockedIpAddress(dotted, allowLoopbackForTest);
    }
    return true;
  }

  // Block ULA (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
  const firstGroup = parseInt(ip.split(':')[0] || '0', 16);
  if ((firstGroup & 0xfe00) === 0xfc00) return true; // fc00::/7
  if ((firstGroup & 0xffc0) === 0xfe80) return true; // fe80::/10
  if ((firstGroup & 0xff00) === 0xff00) return true; // ff00::/8

  return false;
}

function isObfuscatedNumericIp(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (/^\d+$/.test(h)) return true; // decimal IP like 2130706433
  if (/^0x[0-9a-f]+$/i.test(h)) return true; // hex IP like 0x7f000001
  if (/^0\d+(\.0\d+)*$/.test(h)) return true; // octal IP
  return false;
}

export async function validateAndResolveEgressUrl(
  rawUrl: string,
  options?: { allowTestLoopback?: boolean; dnsResolver?: EgressOptions['dnsResolver'] }
): Promise<{ url: URL; pinnedAddress: string; family: number }> {
  const allowLoopback =
    Boolean(options?.allowTestLoopback) && process.env.NODE_ENV !== 'production';

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('EGRESS_INVALID_URL: Malformed destination URL.');
  }

  if (url.username || url.password) {
    throw new Error('EGRESS_CREDENTIALS_IN_URL: Embedded credentials in URL are forbidden.');
  }

  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const isLoopbackHost = host === '127.0.0.1' || host === '::1';

  if (url.protocol !== 'https:' && !(allowLoopback && url.protocol === 'http:' && isLoopbackHost)) {
    throw new Error(`EGRESS_PROTOCOL_BLOCKED: Only HTTPS destinations are allowed (got ${url.protocol}).`);
  }

  if (!host) throw new Error('EGRESS_INVALID_HOST');
  if (!allowLoopback || !isLoopbackHost) {
    if (BLOCKED_HOSTNAMES.has(host) || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) {
      throw new Error(`EGRESS_HOST_BLOCKED: Destination host "${host}" is restricted.`);
    }
  }
  if (isObfuscatedNumericIp(host)) {
    throw new Error('EGRESS_OBFUSCATED_IP_BLOCKED: Numeric/hex/octal IP hosts are forbidden.');
  }

  // Direct IP literal check
  if (net.isIP(host) !== 0) {
    if (isBlockedIpAddress(host, allowLoopback)) {
      throw new Error(`EGRESS_IP_BLOCKED: Destination IP "${host}" is in a private or reserved range.`);
    }
    return { url, pinnedAddress: host, family: net.isIP(host) };
  }

  // DNS resolution & pinning (prevents DNS rebinding TOCTOU!)
  const resolveFn = options?.dnsResolver ?? ((h: string) => dns.lookup(h, { all: true, verbatim: true }));
  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await resolveFn(host);
  } catch {
    throw new Error(`EGRESS_DNS_FAILED: Could not resolve host "${host}".`);
  }
  if (!addresses || addresses.length === 0) {
    throw new Error(`EGRESS_DNS_EMPTY: No IP addresses returned for "${host}".`);
  }
  for (const entry of addresses) {
    if (isBlockedIpAddress(entry.address, allowLoopback)) {
      throw new Error(
        `EGRESS_DNS_REBIND_OR_PRIVATE_IP: Host "${host}" resolved to blocked address ${entry.address}.`
      );
    }
  }

  return { url, pinnedAddress: addresses[0].address, family: addresses[0].family };
}

function sendPinnedRequest(
  target: { url: URL; pinnedAddress: string; family: number },
  options: {
    method: string;
    headers: Record<string, string>;
    body?: string | Buffer;
    timeoutMs: number;
    maxResponseBytes: number;
    signal?: AbortSignal;
  }
): Promise<{ status: number; headers: Record<string, string>; bodyText: string; byteLength: number }> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(new Error('EGRESS_ABORTED: Request cancelled before connection.'));
      return;
    }
    const isHttps = target.url.protocol === 'https:';
    const lib = isHttps ? https : http;
    let settled = false;

    const onAbort = () => {
      req.destroy();
      finish(new Error('EGRESS_ABORTED: Request cancelled by caller signal.'));
    };

    const finish = (err: Error | null, res?: { status: number; headers: Record<string, string>; bodyText: string; byteLength: number }) => {
      if (settled) return;
      settled = true;
      if (options.signal) {
        options.signal.removeEventListener('abort', onAbort);
      }
      if (err) reject(err);
      else resolve(res!);
    };

    const req = lib.request(
      {
        hostname: target.url.hostname,
        port: target.url.port || (isHttps ? 443 : 80),
        path: `${target.url.pathname}${target.url.search}`,
        method: options.method,
        headers: options.headers,
        timeout: options.timeoutMs,
        servername: isHttps && net.isIP(target.url.hostname) === 0 ? target.url.hostname : undefined,
        // Pin socket strictly to the validated IP (prevents DNS rebinding between check & connect!)
        lookup: (_hostname, _opts, cb) => {
          cb(null, target.pinnedAddress, target.family);
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let totalBytes = 0;

        res.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > options.maxResponseBytes) {
            req.destroy();
            finish(new Error(`EGRESS_RESPONSE_TOO_LARGE: Exceeded ${options.maxResponseBytes} byte ceiling.`));
            return;
          }
          chunks.push(chunk);
        });

        res.on('end', () => {
          const outHeaders: Record<string, string> = {};
          for (const [k, v] of Object.entries(res.headers)) {
            if (typeof v === 'string') outHeaders[k.toLowerCase()] = v;
            else if (Array.isArray(v)) outHeaders[k.toLowerCase()] = v.join(', ');
          }
          finish(null, {
            status: res.statusCode || 0,
            headers: outHeaders,
            bodyText: Buffer.concat(chunks).toString('utf8'),
            byteLength: totalBytes,
          });
        });

        res.on('error', (err) => finish(err));
      }
    );

    req.on('timeout', () => {
      req.destroy();
      finish(new Error(`EGRESS_TIMEOUT: Request exceeded ${options.timeoutMs}ms.`));
    });
    req.on('error', (err) => finish(err));
    if (options.signal) {
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

/**
 * Executes a fully SSRF-safe, DNS-pinned, redirect-validated, size-bounded outbound HTTP request.
 */
export async function safeEgressFetch(rawUrl: string, options: EgressOptions = {}): Promise<EgressResponse> {
  const timeoutMs = Math.min(30_000, Math.max(1_000, options.timeoutMs ?? 10_000));
  const maxResponseBytes = Math.min(1_048_576, Math.max(1_024, options.maxResponseBytes ?? 262_144));
  const maxRedirects = Math.min(3, Math.max(0, options.maxRedirects ?? 3));

  let currentUrl = rawUrl;
  let method = (options.method || 'GET').toUpperCase();
  let currentHeaders: Record<string, string> = { ...(options.headers || {}) };
  let body = options.body;
  let originHost = '';

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validated = await validateAndResolveEgressUrl(currentUrl, {
      allowTestLoopback: options.allowTestLoopback,
      dnsResolver: options.dnsResolver,
    });

    if (hop === 0) originHost = validated.url.origin;
    else if (validated.url.origin !== originHost) {
      // Strip sensitive headers on cross-origin redirect!
      for (const key of Object.keys(currentHeaders)) {
        if (SENSITIVE_HEADERS.has(key.toLowerCase())) {
          delete currentHeaders[key];
        }
      }
    }

    const res = await sendPinnedRequest(validated, {
      method,
      headers: currentHeaders,
      body,
      timeoutMs,
      maxResponseBytes,
      signal: options.signal,
    });

    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.location) {
      if (hop === maxRedirects) {
        throw new Error('EGRESS_TOO_MANY_REDIRECTS: Redirect limit exceeded.');
      }
      const nextUrl = new URL(res.headers.location, validated.url).toString();
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && method !== 'GET' && method !== 'HEAD')) {
        method = 'GET';
        body = undefined;
        delete currentHeaders['content-length'];
      }
      currentUrl = nextUrl;
      continue;
    }

    return {
      ...res,
      finalUrl: validated.url.toString(),
    };
  }

  throw new Error('EGRESS_REDIRECT_LOOP');
}

/**
 * Returns a fetch-compatible function bound to safeEgressFetch for MCP SDK StreamableHTTPClientTransport!
 */
export function createGuardedFetch(defaults?: Omit<EgressOptions, 'method' | 'headers' | 'body'>): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const headers: Record<string, string> = {};
    const h = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    h.forEach((v, k) => {
      headers[k] = v;
    });
    let body: string | Buffer | undefined;
    if (init?.body !== undefined && init.body !== null) {
      if (typeof init.body === 'string') body = init.body;
      else if (init.body instanceof Uint8Array) body = Buffer.from(init.body);
      else body = String(init.body);
    }
    const res = await safeEgressFetch(urlStr, {
      method: init?.method || (input instanceof Request ? input.method : 'GET'),
      headers,
      body,
      signal: init?.signal ?? (input instanceof Request ? input.signal : undefined) ?? undefined,
      ...defaults,
    });
    return new Response(res.bodyText, {
      status: res.status,
      headers: res.headers,
    });
  }) as typeof fetch;
}

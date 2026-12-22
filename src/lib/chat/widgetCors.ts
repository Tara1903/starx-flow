export function isWidgetOriginPermitted(reqOrigin: string, allowedOrigins: string[]): boolean {
  if (!reqOrigin) return true;
  let reqHost = '';
  let reqOriginCanonical = '';
  try {
    const parsed = new URL(reqOrigin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    reqHost = parsed.hostname.toLowerCase();
    reqOriginCanonical = parsed.origin.toLowerCase();
  } catch {
    return false;
  }

  for (const rawAllow of allowedOrigins) {
    const allow = String(rawAllow || '').trim().toLowerCase();
    if (!allow) continue;
    if (allow.includes('://')) {
      try {
        const parsedAllow = new URL(allow);
        const allowHost = parsedAllow.hostname.toLowerCase();
        // Exact canonical origin match (scheme + host + port) or strict subdomain with matching scheme
        if (
          reqOriginCanonical === parsedAllow.origin.toLowerCase() ||
          (reqOriginCanonical.startsWith(`${parsedAllow.protocol}//`) &&
            !parsedAllow.port &&
            reqHost.endsWith(`.${allowHost}`))
        ) {
          return true;
        }
      } catch {
        continue;
      }
    } else {
      const bareHost = allow.replace(/\/.*$/, '');
      if (bareHost && (reqHost === bareHost || reqHost.endsWith(`.${bareHost}`))) {
        return true;
      }
    }
  }
  return false;
}

export function buildWidgetCorsHeaders(
  reqOrigin: string | null,
  allowedOrigins?: string[] | null,
): Record<string, string> {
  const base: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-chat-guest-token',
    Vary: 'Origin',
  };
  // Preserve existing public widget embeds when allowedWidgetOrigins is not configured yet,
  // while strictly reflecting ONLY authorized origins when an allowlist IS configured!
  if (Array.isArray(allowedOrigins) && allowedOrigins.length > 0) {
    if (reqOrigin && isWidgetOriginPermitted(reqOrigin, allowedOrigins)) {
      base['Access-Control-Allow-Origin'] = reqOrigin;
    }
    return base;
  }
  base['Access-Control-Allow-Origin'] = '*';
  return base;
}

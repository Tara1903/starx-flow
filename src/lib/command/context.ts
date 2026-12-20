import crypto from 'node:crypto';

export const COMMAND_CONTEXT_COOKIE = 'starx-command-ctx';

export interface SignedCommandContext {
  sid: string;
  userId: string;
  mode: 'platform' | 'workspace' | 'support';
  targetOrgId?: string | null;
  grantId?: string | null;
  iat: number;
  exp: number;
}

function getContextSecret(): string {
  const configured =
    process.env.COMMAND_CONTEXT_SECRET ||
    process.env.ENCRYPTION_KEY ||
    process.env.ENCRYPTION_SECRET_KEY;
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('COMMAND_CONTEXT_SECRET is not configured in production.');
  }
  return 'starx-dev-only-command-context-secret';
}

export function hashSessionId(tokenOrSession: string): string {
  return crypto.createHash('sha256').update(`cmd-sid:${tokenOrSession}`).digest('hex');
}

export function signCommandContext(ctx: Omit<SignedCommandContext, 'iat' | 'exp'>, ttlSeconds = 12 * 3600): string {
  const now = Math.floor(Date.now() / 1000);
  const full: SignedCommandContext = {
    ...ctx,
    iat: now,
    exp: now + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getContextSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyCommandContext(cookieValue: string | undefined | null): SignedCommandContext | null {
  if (!cookieValue) return null;
  const parts = cookieValue.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  let secret: string;
  try {
    secret = getContextSecret();
  } catch {
    return null;
  }
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedCommandContext;
    if (!parsed || !parsed.userId || !parsed.mode || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCommandContextFromHeader(cookieHeader: string | null): SignedCommandContext | null {
  if (!cookieHeader) return null;
  const m = cookieHeader.match(/(?:^|;\s*)starx-command-ctx=([^;]+)/);
  if (!m) return null;
  try {
    return verifyCommandContext(decodeURIComponent(m[1]));
  } catch {
    return null;
  }
}

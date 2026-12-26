import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';

/**
 * Resolves the trusted client IP from platform-controlled edge proxy headers.
 * Prefers Vercel/Cloudflare-set headers before falling back to the first hop of `x-forwarded-for`.
 */
export function resolveTrustedClientIp(req: Request | NextRequest): string {
  const vercelIp = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  const realIp = req.headers.get('x-real-ip')?.trim();
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return (vercelIp || cfIp || realIp || forwarded || '127.0.0.1').slice(0, 64);
}

/**
 * Extracts a stable, non-reversible server-side session key hash from a Supabase JWT.
 * Uses the `session_id` claim when present (survives token refresh!), otherwise hashes the token.
 */
export function deriveSessionKeyHash(bearerToken: string | null | undefined): string | null {
  const trimmed = bearerToken?.trim();
  if (!trimmed) return null;
  const parts = trimmed.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
        session_id?: unknown;
      };
      if (typeof payload.session_id === 'string' && payload.session_id.length >= 8) {
        return crypto.createHash('sha256').update(`sid:${payload.session_id}`).digest('hex');
      }
    } catch {
      // Fall through to raw token hash
    }
  }
  return crypto.createHash('sha256').update(`tok:${trimmed}`).digest('hex');
}

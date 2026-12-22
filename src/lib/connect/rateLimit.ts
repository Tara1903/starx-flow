/**
 * StarX Connect V1 — Serverless-Safe Atomic DB Rate Limiter
 * Backed by public.admit_connect_rate_limit() (connect_rate_limit_buckets).
 * Falls back to a bounded in-memory counter ONLY when Supabase Admin is not configured
 * (unit tests / offline dev) and fails closed on unexpected production DB errors.
 */
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { ConnectError } from './contracts';

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  remaining: number;
  resetAt: number; // Unix seconds
}

const memBuckets = new Map<string, { count: number; resetAt: number }>();

function checkMemoryBucket(bucketKey: string, limit: number, windowSeconds: number): RateLimitResult {
  const nowSec = Math.floor(Date.now() / 1000);
  const winStart = Math.floor(nowSec / windowSeconds) * windowSeconds;
  const resetAt = winStart + windowSeconds;
  const key = `${bucketKey}:${winStart}`;

  if (memBuckets.size > 4000) {
    for (const [k, v] of memBuckets.entries()) {
      if (v.resetAt <= nowSec) memBuckets.delete(k);
    }
  }

  const prev = memBuckets.get(key);
  const count = (prev?.count ?? 0) + 1;
  memBuckets.set(key, { count, resetAt });
  return {
    allowed: count <= limit,
    count,
    limit,
    remaining: Math.max(0, limit - count),
    resetAt,
  };
}

export async function admitConnectRateLimit(
  bucketKey: string,
  limit: number,
  windowSeconds = 60
): Promise<RateLimitResult> {
  if (!isSupabaseAdminConfigured) {
    return checkMemoryBucket(bucketKey, limit, windowSeconds);
  }

  const { data, error } = await supabaseAdmin.rpc('admit_connect_rate_limit', {
    p_bucket_key: bucketKey.slice(0, 256),
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });

  if (
    error ||
    !data ||
    typeof data !== 'object' ||
    typeof (data as Record<string, unknown>).allowed !== 'boolean'
  ) {
    if (process.env.NODE_ENV === 'production') {
      throw new ConnectError(503, 'RATE_LIMITER_UNAVAILABLE', 'Rate limiter unavailable; failing closed.', { retryable: true });
    }
    return checkMemoryBucket(bucketKey, limit, windowSeconds);
  }

  const d = data as Record<string, unknown>;
  return {
    allowed: Boolean(d.allowed),
    count: Number(d.count ?? 0),
    limit: Number(d.limit ?? limit),
    remaining: Number(d.remaining ?? 0),
    resetAt: Number(d.resetAt ?? Math.floor(Date.now() / 1000) + windowSeconds),
  };
}

export function rateLimitHeaders(rl: RateLimitResult): Record<string, string> {
  return {
    'x-ratelimit-limit': String(rl.limit),
    'x-ratelimit-remaining': String(rl.remaining),
    'x-ratelimit-reset': String(rl.resetAt),
  };
}

export function enforceRateLimitOrThrow(rl: RateLimitResult): void {
  if (!rl.allowed) {
    const retryAfter = Math.max(1, rl.resetAt - Math.floor(Date.now() / 1000));
    throw new ConnectError(429, 'RATE_LIMITED', `Rate limit exceeded. Retry after ${retryAfter}s.`, {
      retryable: true,
      details: { limit: rl.limit, resetAt: rl.resetAt, retryAfterSeconds: retryAfter },
    });
  }
}

export function clearMemoryRateLimitsForTest(): void {
  memBuckets.clear();
}

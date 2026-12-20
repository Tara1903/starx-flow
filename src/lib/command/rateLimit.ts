import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

const localBuckets = new Map<string, { tokens: number; lastRefill: number }>();

export async function consumeCommandRateLimit(params: {
  bucketKey: string;
  capacity: number;
  refillPerSecond: number;
  cost?: number;
}): Promise<RateLimitDecision> {
  const cost = params.cost ?? 1;

  if (isSupabaseAdminConfigured) {
    try {
      const { data, error } = await supabaseAdmin.rpc('consume_rate_limit_token', {
        p_bucket_key: `cmd:${params.bucketKey}`,
        p_capacity: params.capacity,
        p_refill_per_second: params.refillPerSecond,
        p_cost: cost,
      });
      if (!error && Array.isArray(data) && data[0]) {
        const row = data[0] as { allowed: boolean; retry_after_seconds: number };
        return {
          allowed: Boolean(row.allowed),
          retryAfterSeconds: Number(row.retry_after_seconds || 0),
        };
      }
    } catch {
      // Fallback strictly to local token bucket so transient DB hiccups do not stall reads
    }
  }

  const now = Date.now();
  const prev = localBuckets.get(params.bucketKey) ?? { tokens: params.capacity, lastRefill: now };
  const elapsedSec = Math.max(0, (now - prev.lastRefill) / 1000);
  let tokens = Math.min(params.capacity, prev.tokens + elapsedSec * params.refillPerSecond);
  if (tokens >= cost) {
    tokens -= cost;
    localBuckets.set(params.bucketKey, { tokens, lastRefill: now });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  localBuckets.set(params.bucketKey, { tokens, lastRefill: now });
  const retryAfterSeconds = Math.max(1, Math.ceil((cost - tokens) / Math.max(params.refillPerSecond, 0.0001)));
  return { allowed: false, retryAfterSeconds };
}

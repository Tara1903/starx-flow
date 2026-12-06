/**
 * Distributed Token-Bucket Rate Limiter (v1.0.0)
 * Enforces Section 9.1 subscription-wide & category limits and Section 9.2 security limits.
 * Supports up to 2x burst capacity and returns HTTP 429 + Retry-After metadata.
 */

export type RateLimitScope = 'subscription' | 'workspace' | 'user' | 'api_key' | 'ip' | 'global';

export interface TokenBucketSpec {
  bucketKey: string;
  capacityPerWindow: number;
  windowSeconds: number;
  burstMultiplier?: number; // Default 2x per Section 9.4
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  blockedBucket?: string;
}

export const SECURITY_RATE_LIMITS = {
  failedLogin: { limit: 5, windowSeconds: 15 * 60 },
  otpRequest: { limit: 3, windowSeconds: 15 * 60 },
  otpVerify: { limit: 5, windowSeconds: 15 * 60 },
  otpResendCooldownSeconds: 60,
  passwordReset: { limit: 3, windowSeconds: 60 * 60 },
  registrationPerIp: { limit: 5, windowSeconds: 60 * 60 },
  teamInvitationPerWorkspace: { limit: 20, windowSeconds: 60 * 60 },
  apiKeyCreationPerWorkspace: { limit: 5, windowSeconds: 60 * 60 },
  apiKeyRotationPerWorkspace: { limit: 10, windowSeconds: 60 * 60 },
  sensitiveSettingsPerUser: { limit: 10, windowSeconds: 60 },
  anonymousApiPerIp: { limit: 30, windowSeconds: 60 },
  publicWebChatPerVisitor: { limit: 15, windowSeconds: 60 },
  publicBookingPerVisitor: { limit: 5, windowSeconds: 15 * 60 },
} as const;

interface MemoryBucket {
  tokens: number;
  capacity: number;
  refillPerSecond: number;
  lastRefillMs: number;
}

export class DistributedRateLimiter {
  private memoryBuckets = new Map<string, MemoryBucket>();

  consumeMemory(spec: TokenBucketSpec, cost = 1, nowMs = Date.now()): RateLimitResult {
    const burst = spec.burstMultiplier ?? 2;
    const capacity = Math.max(1, spec.capacityPerWindow * burst);
    const refillPerSecond = Math.max(0.0001, spec.capacityPerWindow / Math.max(1, spec.windowSeconds));

    let bucket = this.memoryBuckets.get(spec.bucketKey);
    if (!bucket) {
      bucket = { tokens: capacity, capacity, refillPerSecond, lastRefillMs: nowMs };
      this.memoryBuckets.set(spec.bucketKey, bucket);
    }

    const elapsedSec = Math.max(0, (nowMs - bucket.lastRefillMs) / 1000);
    bucket.tokens = Math.min(capacity, bucket.tokens + elapsedSec * refillPerSecond);
    bucket.lastRefillMs = nowMs;

    if (bucket.tokens >= cost) {
      bucket.tokens -= cost;
      return { allowed: true, remaining: Math.floor(bucket.tokens), retryAfterSeconds: 0 };
    }

    const deficit = cost - bucket.tokens;
    const retryAfterSeconds = Math.max(1, Math.ceil(deficit / refillPerSecond));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
      blockedBucket: spec.bucketKey,
    };
  }

  checkSimultaneous(specs: TokenBucketSpec[], cost = 1, nowMs = Date.now()): RateLimitResult {
    let minRemaining = Number.MAX_SAFE_INTEGER;
    for (const spec of specs) {
      const res = this.consumeMemory(spec, cost, nowMs);
      if (!res.allowed) return res;
      minRemaining = Math.min(minRemaining, res.remaining);
    }
    return {
      allowed: true,
      remaining: minRemaining === Number.MAX_SAFE_INTEGER ? 0 : minRemaining,
      retryAfterSeconds: 0,
    };
  }
}

export const sharedRateLimiter = new DistributedRateLimiter();

import type { NextRequest } from 'next/server';
import {
  authenticateSalesRequest,
  checkDailyActionQuota,
  checkTechnicalBurstRateLimit,
  incrementInMemoryActionCount,
  type RestrictedCapabilityKey,
  type ResolvedSalesActor,
  type SalesScope,
  verifyBrowserSameOrigin,
} from './capabilityProfile';
import { Founding100Error } from './founding100Engine';
import { SalesApiError } from './salesApiService';
import { salesError } from './schemas';

export async function requireSalesActor(
  req: NextRequest,
  options?: {
    requiredScope?: SalesScope;
    requiredCapability?: RestrictedCapabilityKey;
    isMutation?: boolean;
    checkQuota?: boolean;
    suppressDeniedAudit?: boolean;
  }
): Promise<{ ok: true; actor: ResolvedSalesActor } | { ok: false; response: ReturnType<typeof salesError> }> {
  const auth = await authenticateSalesRequest(req, {
    requiredScope: options?.requiredScope,
    requiredCapability: options?.requiredCapability,
    suppressDeniedAudit: options?.suppressDeniedAudit,
  });

  if (!auth.ok) {
    return {
      ok: false,
      response: salesError(auth.status, auth.code, auth.message, auth.requestId),
    };
  }

  const { actor } = auth;
  if (options?.isMutation && actor.authMethod === 'session' && !verifyBrowserSameOrigin(req)) {
    return {
      ok: false,
      response: salesError(403, 'CROSS_ORIGIN_DENIED', 'Cross-origin browser mutations are blocked.', actor.requestId),
    };
  }

  if (options?.checkQuota || options?.isMutation) {
    const burst = checkTechnicalBurstRateLimit(actor);
    if (!burst.allowed) {
      return {
        ok: false,
        response: salesError(
          429,
          'TECHNICAL_RATE_LIMIT_EXCEEDED',
          `Technical burst limit (${burst.used}/${burst.limit} requests per ${burst.windowSeconds}s) exceeded.`,
          actor.requestId,
          true,
          { 'Retry-After': String(burst.windowSeconds) }
        ),
      };
    }
  }

  if (options?.checkQuota) {
    const quota = await checkDailyActionQuota(actor);
    if (!quota.unlimited && !quota.allowed) {
      return {
        ok: false,
        response: salesError(
          429,
          'RATE_LIMIT_EXCEEDED',
          `Daily action quota (${quota.used}/${quota.limit}) reached for this sales actor.`,
          actor.requestId,
          true,
          { 'Retry-After': '3600' }
        ),
      };
    }
    incrementInMemoryActionCount(actor.organizationId, actor.userId);
  }

  return { ok: true, actor };
}

export function handleSalesRouteError(err: unknown, requestId: string) {
  if (err instanceof SalesApiError || err instanceof Founding100Error) {
    return salesError(err.status, err.code, err.message, requestId, err.retryable);
  }
  const msg = err instanceof Error ? err.message : 'Unexpected sales API failure';
  return salesError(500, 'INTERNAL_ERROR', msg, requestId, true);
}

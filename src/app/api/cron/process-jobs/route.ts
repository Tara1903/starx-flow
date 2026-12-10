/**
 * StarX-Flow Production Vercel Cron Job Invoker
 * Route: /api/cron/process-jobs
 */

import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  DEFAULT_BATCH_SIZE,
  DEFAULT_MAX_DURATION_MS,
  MAX_BATCH_SIZE,
  processDueJobBatch,
} from '@/lib/jobs/jobBatchProcessor';
import { MetaCatalogService } from '@/lib/meta/catalogService';
import {
  getHybridServiceAuthMode,
  HYBRID_AUTH_HEADER,
  isBreakGlassBearerAllowed,
  verifyHybridServiceRequest,
} from '@/lib/crypto/hybridAuth';
import { getKeyRegistryAdapter } from '@/lib/crypto/keyRegistry';
import { SECURITY_RATE_LIMITS, sharedRateLimiter } from '@/lib/entitlements/rateLimiter';

function verifyCronSecret(request: Request): { authorized: boolean; reason?: string } {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || cronSecret.trim().length === 0) {
    return { authorized: false, reason: 'CRON_SECRET environment variable is not configured' };
  }

  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  if (!authHeader) {
    return { authorized: false, reason: 'Missing Authorization header' };
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    return { authorized: false, reason: 'Invalid Authorization header format. Expected "Bearer <token>"' };
  }

  const token = parts[1];
  const expectedBuffer = Buffer.from(cronSecret, 'utf-8');
  const actualBuffer = Buffer.from(token, 'utf-8');

  if (expectedBuffer.length !== actualBuffer.length) {
    return { authorized: false, reason: 'Invalid authorization token' };
  }

  if (!crypto.timingSafeEqual(expectedBuffer, actualBuffer)) {
    return { authorized: false, reason: 'Invalid authorization token' };
  }

  return { authorized: true };
}

async function authorizeCronRequest(
  request: Request
): Promise<{ authorized: boolean; status?: number; reason?: string; authMethod?: string }> {
  const mode = getHybridServiceAuthMode();
  const hybridHeader = request.headers.get(HYBRID_AUTH_HEADER);

  if (mode === 'off') {
    const bearer = verifyCronSecret(request);
    return bearer.authorized
      ? { authorized: true, authMethod: 'bearer_cron_secret' }
      : { authorized: false, status: 401, reason: bearer.reason };
  }

  // Apply fast IP rate-limit before reading payload or executing PQ lattice verification (DoS mitigation)
  if (hybridHeader) {
    const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'internal';
    const rl = sharedRateLimiter.consumeMemory({
      bucketKey: `pqc_cron_auth:${forwarded}`,
      capacityPerWindow: SECURITY_RATE_LIMITS.anonymousApiPerIp.limit,
      windowSeconds: SECURITY_RATE_LIMITS.anonymousApiPerIp.windowSeconds,
    });
    if (!rl.allowed) {
      return { authorized: false, status: 429, reason: 'Too many hybrid authentication attempts' };
    }
  }

  const runHybridVerify = async () => {
    const url = new URL(request.url);
    const rawBody =
      request.method.toUpperCase() === 'POST' || request.method.toUpperCase() === 'PUT'
        ? await request.clone().text().catch(() => '')
        : '';
    if (Buffer.byteLength(rawBody, 'utf8') > 64 * 1024) {
      return { verified: false as const, mode, code: 'OVERSIZED_ENVELOPE' as const, reason: 'Request body exceeds cron limit' };
    }
    return verifyHybridServiceRequest({
      headerValue: hybridHeader,
      expectedAudience: 'starx-flow-api',
      expectedOperation: 'cron.process_jobs',
      expectedMethod: request.method,
      expectedTarget: `${url.pathname}${url.search}`,
      rawBody,
      mode,
    });
  };

  if (mode === 'monitor') {
    const bearer = verifyCronSecret(request);
    if (hybridHeader) {
      await runHybridVerify().catch(() => null);
    }
    return bearer.authorized
      ? { authorized: true, authMethod: 'bearer_cron_secret_monitor' }
      : { authorized: false, status: 401, reason: bearer.reason };
  }

  if (mode === 'hybrid_optional') {
    if (hybridHeader) {
      const hv = await runHybridVerify();
      if (!hv.verified) {
        return { authorized: false, status: 401, reason: hv.reason };
      }
      return { authorized: true, authMethod: `hybrid:${hv.keyId}` };
    }
    const bearer = verifyCronSecret(request);
    return bearer.authorized
      ? { authorized: true, authMethod: 'bearer_cron_secret' }
      : { authorized: false, status: 401, reason: bearer.reason };
  }

  // mode === 'hybrid_required'
  if (hybridHeader) {
    const hv = await runHybridVerify();
    if (hv.verified) {
      return { authorized: true, authMethod: `hybrid:${hv.keyId}` };
    }
    return {
      authorized: false,
      status: hv.code === 'RUNTIME_PQC_UNAVAILABLE' ? 503 : 401,
      reason: hv.reason,
    };
  }

  if (isBreakGlassBearerAllowed()) {
    const bearer = verifyCronSecret(request);
    if (bearer.authorized) {
      await getKeyRegistryAdapter().appendAudit({
        serviceId: 'cron-dispatch',
        eventType: 'breakglass_bearer_fallback_used',
        actorId: 'operator_breakglass',
      });
      return { authorized: true, authMethod: 'breakglass_bearer' };
    }
  }

  return {
    authorized: false,
    status: 401,
    reason: 'Hybrid post-quantum service authentication required',
  };
}

async function handleCronExecution(request: Request): Promise<NextResponse> {
  const startTime = Date.now();

  const auth = await authorizeCronRequest(request);
  if (!auth.authorized) {
    return NextResponse.json(
      {
        success: false,
        error: auth.reason || 'Unauthorized',
      },
      { status: auth.status || 401 }
    );
  }

  const url = new URL(request.url);
  const requestedBatchSize = parseInt(url.searchParams.get('batch_size') || '0', 10);
  const batchSize = requestedBatchSize > 0 ? Math.min(requestedBatchSize, MAX_BATCH_SIZE) : DEFAULT_BATCH_SIZE;

  const requestedMaxDuration = parseInt(url.searchParams.get('max_duration_ms') || '0', 10);
  const maxDurationMs =
    requestedMaxDuration > 0 ? Math.min(requestedMaxDuration, DEFAULT_MAX_DURATION_MS) : DEFAULT_MAX_DURATION_MS;

  try {
    const [summary, retention, catalogSync] = await Promise.all([
      processDueJobBatch({ batchSize, maxDurationMs, workerPrefix: 'cron-worker' }),
      supabaseAdmin.rpc('purge_expired_intake_submissions', { p_limit: 100 }),
      MetaCatalogService.syncDueCatalogs(5).catch((err: any) => ({
        checked: 0,
        synced: 0,
        failed: 1,
        error: err?.message || 'Catalog scheduled sync failed',
      })),
    ]);
    if (retention.error || typeof retention.data !== 'number') {
      console.error('[Cron] Intake retention cleanup failed.', retention.error?.code);
      return NextResponse.json({ ...summary, catalogSync, success: false, intakeRetention: 'failed' }, { status: 503 });
    }
    return NextResponse.json({ ...summary, catalogSync, intakeSubmissionsPurged: retention.data }, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        success: false,
        workerId: `cron-worker-${Date.now()}`,
        error: 'Fatal scheduler processing error',
        durationMs: Date.now() - startTime,
      },
      { status: 500 }
    );
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  return handleCronExecution(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return handleCronExecution(request);
}

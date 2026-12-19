/**
 * StarX-Flow Production Vercel Cron Job Invoker
 * Route: /api/cron/process-jobs
 */

import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  DEFAULT_BATCH_SIZE,
  DEFAULT_MAX_DURATION_MS,
  MAX_BATCH_SIZE,
  processDueJobBatch,
  runIntakeRetentionForCron,
} from '@/lib/jobs/jobBatchProcessor';
import { MetaCatalogService } from '@/lib/meta/catalogService';
import {
  checkLegacyServicePolicy,
  getHybridServiceAuthMode,
  HYBRID_AUTH_HEADER,
  isBreakGlassBearerAllowed,
  preValidateHybridAuthHeader,
  SERVICE_ID_HEADER,
  verifyHybridServiceRequest,
} from '@/lib/crypto/hybridAuth';
import { runKeyAndLogMaintenance } from '@/lib/crypto/keyRegistry';
import { SECURITY_RATE_LIMITS, sharedRateLimiter } from '@/lib/entitlements/rateLimiter';
import { drainKnowledgePublications } from '@/lib/sxie/knowledge/publicationWorker';
import { drainSxieBackgroundWork } from '@/lib/sxie/events/sxieWorker';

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

const MAX_CRON_BODY_BYTES = 64 * 1024;

function resolveTrustedClientIp(request: Request): string {
  const vercelIp = request.headers.get('x-vercel-forwarded-for')?.split(',').pop()?.trim();
  const realIp = request.headers.get('x-real-ip')?.trim();
  const fwd = request.headers.get('x-forwarded-for')?.split(',').pop()?.trim();
  return vercelIp || realIp || fwd || 'internal';
}

async function readBoundedBody(request: Request, maxBytes: number): Promise<{ ok: true; text: string } | { ok: false }> {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { ok: false };
  }
  const cloned = request.clone();
  if (!cloned.body) return { ok: true, text: '' };
  const reader = cloned.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined);
          return { ok: false };
        }
        chunks.push(value);
      }
    }
    return { ok: true, text: Buffer.concat(chunks, total).toString('utf8') };
  } catch {
    return { ok: false };
  }
}

async function authorizeCronRequest(
  request: Request
): Promise<{
  authorized: boolean;
  status?: number;
  reason?: string;
  code?: string;
  authMethod?: string;
  serviceId?: string;
  keyId?: string;
  classicalVerified?: boolean;
  pqVerified?: boolean;
}> {
  const mode = getHybridServiceAuthMode();
  const url = new URL(request.url);
  const operation = url.searchParams.get('dry_run') === '1' ? 'cron.dry_run' : 'cron.process_jobs';
  const hybridHeader = request.headers.get(HYBRID_AUTH_HEADER);
  const claimedServiceId = request.headers.get(SERVICE_ID_HEADER);

  if (mode === 'off') {
    const bearer = verifyCronSecret(request);
    return bearer.authorized
      ? { authorized: true, authMethod: 'bearer_cron_secret' }
      : { authorized: false, status: 401, reason: bearer.reason };
  }

  // Apply both platform-verified IP and global instance rate-limits before header/body parsing
  if (hybridHeader) {
    const clientIp = resolveTrustedClientIp(request);
    const rl = sharedRateLimiter.checkSimultaneous([
      {
        bucketKey: `pqc_cron_auth:ip:${clientIp}`,
        capacityPerWindow: SECURITY_RATE_LIMITS.anonymousApiPerIp.limit,
        windowSeconds: SECURITY_RATE_LIMITS.anonymousApiPerIp.windowSeconds,
      },
      {
        bucketKey: 'pqc_cron_auth:global',
        capacityPerWindow: 120,
        windowSeconds: 60,
      },
    ]);
    if (!rl.allowed) {
      return { authorized: false, status: 429, reason: 'Too many hybrid authentication attempts' };
    }
  }

  const runHybridVerify = async () => {
    const targetPath = `${url.pathname}${url.search}`;
    // Pre-validate envelope structure, bounds, timestamps, and target BEFORE buffering HTTP body
    const pre = preValidateHybridAuthHeader({
      headerValue: hybridHeader,
      expectedAudience: 'starx-flow-api',
      expectedOperation: operation,
      expectedMethod: request.method,
      expectedTarget: targetPath,
      mode,
    });
    if (!pre.ok) {
      return { verified: false as const, mode, code: pre.code, reason: pre.reason };
    }

    let rawBody = '';
    if (request.method.toUpperCase() === 'POST' || request.method.toUpperCase() === 'PUT') {
      const bodyRead = await readBoundedBody(request, MAX_CRON_BODY_BYTES);
      if (!bodyRead.ok) {
        return { verified: false as const, mode, code: 'OVERSIZED_ENVELOPE' as const, reason: 'Request body exceeds 64 KiB cron limit' };
      }
      rawBody = bodyRead.text;
    }

    return verifyHybridServiceRequest({
      headerValue: hybridHeader,
      expectedAudience: 'starx-flow-api',
      expectedOperation: operation,
      expectedMethod: request.method,
      expectedTarget: targetPath,
      rawBody,
      mode,
    });
  };

  const mapErrorStatus = (code?: string) =>
    code === 'RUNTIME_PQC_UNAVAILABLE' || code === 'POLICY_STORE_UNAVAILABLE' || code === 'REPLAY_STORE_UNAVAILABLE'
      ? 503
      : code === 'UNAUTHORIZED_OPERATION'
        ? 403
        : 401;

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
        return { authorized: false, status: mapErrorStatus(hv.code), code: hv.code, reason: hv.reason };
      }
      return {
        authorized: true,
        authMethod: `hybrid:${hv.keyId}`,
        serviceId: hv.serviceId,
        keyId: hv.keyId,
        classicalVerified: hv.classicalVerified,
        pqVerified: hv.pqVerified,
      };
    }

    const bearer = verifyCronSecret(request);
    if (!bearer.authorized) {
      return { authorized: false, status: 401, reason: bearer.reason };
    }
    const legacyPolicy = await checkLegacyServicePolicy({ claimedServiceId, operation });
    if (!legacyPolicy.allowed) {
      return {
        authorized: false,
        status: legacyPolicy.status,
        code: legacyPolicy.code,
        reason: legacyPolicy.reason,
      };
    }
    return {
      authorized: true,
      authMethod: 'bearer_cron_secret',
      serviceId: legacyPolicy.serviceId,
    };
  }

  // mode === 'hybrid_required'
  if (hybridHeader) {
    const hv = await runHybridVerify();
    if (hv.verified) {
      return {
        authorized: true,
        authMethod: `hybrid:${hv.keyId}`,
        serviceId: hv.serviceId,
        keyId: hv.keyId,
        classicalVerified: hv.classicalVerified,
        pqVerified: hv.pqVerified,
      };
    }
    return { authorized: false, status: mapErrorStatus(hv.code), code: hv.code, reason: hv.reason };
  }

  if (isBreakGlassBearerAllowed()) {
    const bearer = verifyCronSecret(request);
    if (bearer.authorized) {
      const legacyPolicy = await checkLegacyServicePolicy({
        claimedServiceId,
        operation,
        requireExplicitBreakglass: true,
      });
      if (!legacyPolicy.allowed) {
        return {
          authorized: false,
          status: legacyPolicy.status,
          code: legacyPolicy.code,
          reason: legacyPolicy.reason,
        };
      }
      return { authorized: true, authMethod: 'breakglass_bearer', serviceId: legacyPolicy.serviceId };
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
  const invocationId = crypto.randomUUID();
  async function measure<T>(stage: string, run: () => PromiseLike<T>): Promise<T> {
    const started = Date.now();
    console.info('[Cron] stage started', { invocationId, stage });
    try {
      const result = await run();
      console.info('[Cron] stage finished', { invocationId, stage, durationMs: Date.now() - started });
      return result;
    } catch (error) {
      console.error('[Cron] stage failed', { invocationId, stage, durationMs: Date.now() - started });
      throw error;
    }
  }
  const auth = await measure('authentication', () => authorizeCronRequest(request));
  if (!auth.authorized) {
    return NextResponse.json(
      {
        success: false,
        ...(auth.code ? { code: auth.code } : {}),
        error: auth.reason || 'Unauthorized',
      },
      { status: auth.status || 401 }
    );
  }

  const url = new URL(request.url);
  if (url.searchParams.get('dry_run') === '1') {
    return NextResponse.json(
      {
        success: true,
        dryRun: true,
        authMethod: auth.authMethod || 'unknown',
        serviceId: auth.serviceId || null,
        keyId: auth.keyId || null,
        classicalVerified: Boolean(auth.classicalVerified),
        pqVerified: Boolean(auth.pqVerified),
        durationMs: Date.now() - startTime,
      },
      { status: 200 }
    );
  }

  const requestedBatchSize = parseInt(url.searchParams.get('batch_size') || '0', 10);
  const batchSize = requestedBatchSize > 0 ? Math.min(requestedBatchSize, MAX_BATCH_SIZE) : DEFAULT_BATCH_SIZE;

  const requestedMaxDuration = parseInt(url.searchParams.get('max_duration_ms') || '0', 10);
  const maxDurationMs =
    requestedMaxDuration > 0 ? Math.min(requestedMaxDuration, DEFAULT_MAX_DURATION_MS) : DEFAULT_MAX_DURATION_MS;

  try {
    const [summary, retention, catalogSync, knowledgeProjection, sxieBackground] = await Promise.all([
      measure('jobs', () => processDueJobBatch({ batchSize, maxDurationMs, workerPrefix: 'cron-worker' })),
      measure('intake-retention', runIntakeRetentionForCron),
      measure('catalog-sync', () => MetaCatalogService.syncDueCatalogs(5)).catch((err: any) => ({
        checked: 0,
        synced: 0,
        failed: 1,
        error: err?.message || 'Catalog scheduled sync failed',
      })),
      measure('knowledge-publications', () => drainKnowledgePublications(batchSize)),
      measure('sxie-background', () => drainSxieBackgroundWork(batchSize)),
    ]);
    if (isSupabaseAdminConfigured) {
      await measure('key-maintenance', runKeyAndLogMaintenance).catch(() => null);
    }
    if (retention.error || typeof retention.data !== 'number') {
      console.error('[Cron] Intake retention cleanup failed.', retention.error?.code);
      return NextResponse.json({ ...summary, catalogSync, knowledgeProjection, sxieBackground, success: false, intakeRetention: 'failed' }, { status: 503 });
    }
    return NextResponse.json({ ...summary, catalogSync, knowledgeProjection, sxieBackground, intakeSubmissionsPurged: retention.data }, { status: 200 });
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

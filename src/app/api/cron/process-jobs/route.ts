/**
 * StarX-Flow Production Vercel Cron Job Invoker
 * Route: /api/cron/process-jobs
 */

import { NextResponse } from 'next/server';
import { runSchedulerRetention } from '@/lib/jobs/schedulerRetention';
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
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { executeDueWebsitePublications } from '@/lib/command/cmsResolver';
import { runAutopilotProactiveTick } from '@/lib/autopilot/proactiveEngine';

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

  const bodyRead = await readBoundedBody(request, MAX_CRON_BODY_BYTES);
  if (!bodyRead.ok) return NextResponse.json({ success: false, error: 'Invalid scheduler request body' }, { status: 400 });
  let body: {
    dispatchId?: unknown;
    source?: unknown;
    fallbackOnly?: unknown;
    subsystems?: Record<string, unknown>;
  } = {};
  try {
    if (bodyRead.text.trim()) body = JSON.parse(bodyRead.text) ?? {};
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid scheduler request body' }, { status: 400 });
  }
  if (body.dispatchId !== undefined && (typeof body.dispatchId !== 'string' || !isValidUuid(body.dispatchId))) {
    return NextResponse.json({ success: false, error: 'Invalid scheduler dispatch identifier' }, { status: 400 });
  }
  const dispatchId = typeof body.dispatchId === 'string' ? body.dispatchId : crypto.randomUUID();
  // MEDIUM-3 fix: Never trust caller-supplied body.source to claim primary pg_cron identity!
  const source = auth.serviceId || 'legacy-cron';
  const verbose = url.searchParams.get('verbose') === '1';
  const fallbackOnly = body.fallbackOnly === true || url.searchParams.get('fallback_only') === '1';
  const retentionEnabled = process.env.SCHEDULER_RETENTION_ENABLED === 'true';

  type SubsystemMask = {
    jobs: boolean;
    outbox: boolean;
    cms: boolean;
    catalogs: boolean;
    aiReconcile: boolean;
    sxieSweep: boolean;
    autopilot: boolean;
    dailyMaintenance: boolean;
  };
  const allSubsystems: SubsystemMask = {
    jobs: true,
    outbox: true,
    cms: true,
    catalogs: true,
    aiReconcile: true,
    sxieSweep: true,
    autopilot: true,
    dailyMaintenance: true,
  };
  let activeSubsystems: SubsystemMask = allSubsystems;
  if (body.subsystems && typeof body.subsystems === 'object' && !Array.isArray(body.subsystems)) {
    const s = body.subsystems;
    activeSubsystems = {
      jobs: s.jobs === true,
      outbox: s.outbox === true,
      cms: s.cms === true,
      catalogs: s.catalogs === true,
      aiReconcile: s.aiReconcile === true,
      sxieSweep: s.sxieSweep === true,
      autopilot: s.autopilot === true,
      dailyMaintenance: s.dailyMaintenance === true,
    };
  }

  // Conditional fallback gate: GHA / Vercel fallback triggers exit cleanly when pg_cron is healthy!
  if (fallbackOnly && isSupabaseAdminConfigured) {
    const fbCheck = await measure('fallback-health-check', () =>
      supabaseAdmin.rpc('check_scheduler_fallback_needed', {
        p_stale_work_seconds: 180,
        p_heartbeat_stale_seconds: 1200,
      })
    );
    const fbMissing = fbCheck.error && (fbCheck.error.code === 'PGRST202' || fbCheck.error.code === '42883');
    if (!fbMissing) {
      if (fbCheck.error || !fbCheck.data || typeof fbCheck.data !== 'object') {
        return NextResponse.json({ ok: false, error: 'Fallback health check unavailable' }, { status: 503 });
      }
      const fb = fbCheck.data as { needed?: boolean; reason?: string; due?: Record<string, unknown> };
      if (!fb.needed) {
        return NextResponse.json(
          { ok: true, skipped: true, reason: fb.reason || 'primary_healthy' },
          { status: 200 }
        );
      }
      if (fb.due && typeof fb.due === 'object') {
        activeSubsystems = {
          jobs: fb.due.jobs === true,
          outbox: fb.due.outbox === true,
          cms: fb.due.cms === true,
          catalogs: fb.due.catalogs === true,
          aiReconcile: fb.due.aiReconcile === true,
          sxieSweep: fb.due.sxieSweep === true,
          autopilot: fb.due.autopilot === true,
          dailyMaintenance: fb.due.dailyMaintenance === true,
        };
      }
    }
  }

  console.info('[Cron] authenticated dispatch', { invocationId, dispatchId, source, fallbackOnly });
  if (isSupabaseAdminConfigured) {
    const accepted = await measure('dispatch-acceptance', () => supabaseAdmin.rpc('accept_scheduler_dispatch', {
      p_dispatch_id: dispatchId, p_invocation_id: invocationId, p_source: source,
    }));
    if (accepted.error || accepted.data !== true) {
      return NextResponse.json({ success: false, dispatchId, error: 'Scheduler dispatch could not be accepted' }, { status: accepted.error ? 503 : 409 });
    }
  }
  async function acknowledge(
    success: boolean,
    summary?: { workerId: string; processed: number; failed: number },
    completedSubsystems?: Record<string, boolean>
  ) {
    if (!isSupabaseAdminConfigured) return true;
    try {
      const { data, error } = await measure('dispatch-completion', () => supabaseAdmin.rpc('complete_scheduler_dispatch', {
        p_dispatch_id: dispatchId, p_invocation_id: invocationId, p_success: success,
        p_worker_id: summary?.workerId ?? null, p_processed: summary?.processed ?? null, p_failed: summary?.failed ?? null,
      }));
      if (error || data !== true) return false;
      if (success && completedSubsystems) {
        const ranAnyReal = Object.values(completedSubsystems).some(Boolean);
        // Only stamp verified primary success if at least one subsystem actually succeeded
        const markSource = ranAnyReal ? source : null;
        const markRes = await supabaseAdmin.rpc('mark_scheduler_subsystems_completed', {
          p_subsystems: completedSubsystems,
          p_dispatch_id: dispatchId,
          p_source: markSource,
        });
        if (markRes.error && markRes.error.code !== 'PGRST202' && markRes.error.code !== '42883') {
          console.error('[Cron] mark_scheduler_subsystems_completed failed', { dispatchId, code: markRes.error.code });
        }
      } else if (!success) {
        const failRes = await supabaseAdmin.rpc('record_scheduler_failure');
        if (failRes.error && failRes.error.code !== 'PGRST202' && failRes.error.code !== '42883') {
          console.error('[Cron] record_scheduler_failure failed', { dispatchId, code: failRes.error.code });
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  const requestedBatchSize = parseInt(url.searchParams.get('batch_size') || '0', 10);
  const batchSize = requestedBatchSize > 0 ? Math.min(requestedBatchSize, MAX_BATCH_SIZE) : DEFAULT_BATCH_SIZE;

  const requestedMaxDuration = parseInt(url.searchParams.get('max_duration_ms') || '0', 10);
  const maxDurationMs =
    requestedMaxDuration > 0 ? Math.min(requestedMaxDuration, DEFAULT_MAX_DURATION_MS) : DEFAULT_MAX_DURATION_MS;
  const deadlineMs = startTime + maxDurationMs;

  const noopJobSummary = {
    success: true,
    workerId: `cron-${dispatchId}-skipped`,
    claimed: 0,
    released: 0,
    processed: 0,
    succeeded: 0,
    failed: 0,
    timedOut: false,
    durationMs: 0,
    jobs: [],
  };

  try {
    const results = await Promise.allSettled([
      activeSubsystems.jobs
        ? measure('jobs', () => processDueJobBatch({ batchSize, maxDurationMs: Math.max(1, deadlineMs - Date.now()), workerPrefix: `cron-${dispatchId}` }))
        : Promise.resolve(noopJobSummary),
      activeSubsystems.dailyMaintenance
        ? measure('intake-retention', runIntakeRetentionForCron)
        : Promise.resolve({ data: 0, error: null }),
      activeSubsystems.catalogs
        ? measure('catalog-sync', () => MetaCatalogService.syncDueCatalogs(5, deadlineMs)).catch((err: any) => ({
            checked: 0,
            synced: 0,
            failed: 1,
            error: err?.message || 'Catalog scheduled sync failed',
          }))
        : Promise.resolve({ checked: 0, synced: 0, failed: 0, skipped: true }),
      activeSubsystems.outbox
        ? measure('knowledge-publications', () => drainKnowledgePublications(batchSize))
        : Promise.resolve({ available: true, attempted: 0, completed: 0, failed: 0, skipped: true }),
      activeSubsystems.sxieSweep || activeSubsystems.outbox
        ? measure('sxie-background', () => drainSxieBackgroundWork(batchSize, undefined, deadlineMs))
        : Promise.resolve({ organizationsScanned: 0, eventsClaimed: 0, eventsCompleted: 0, eventsFailed: 0, insightsDetected: 0, skipped: true }),
      activeSubsystems.aiReconcile
        ? measure('ai-credit-reconciliation', async () => {
            if (!isSupabaseAdminConfigured) return 0;
            const { data, error } = await supabaseAdmin.rpc('reconcile_stale_ai_turns', { p_limit: batchSize });
            if (error || !Number.isInteger(data)) throw new Error('AI credit reconciliation could not be verified');
            return data as number;
          })
        : Promise.resolve(0),
      isSupabaseAdminConfigured && activeSubsystems.dailyMaintenance
        ? measure('key-maintenance', runKeyAndLogMaintenance).catch((err: unknown) => {
            console.error('[Cron] key-maintenance failed', { dispatchId, err: err instanceof Error ? err.message : 'unknown' });
            return { failed: true as const };
          })
        : Promise.resolve(null),
      isSupabaseAdminConfigured && activeSubsystems.cms
        ? measure('cms-publications', executeDueWebsitePublications).catch((err: unknown) => {
            console.error('[Cron] cms-publications failed', { dispatchId, err: err instanceof Error ? err.message : 'unknown' });
            return { publishedCount: 0, expiredCount: 0, failedCount: 1, skipped: false };
          })
        : Promise.resolve({ publishedCount: 0, expiredCount: 0, failedCount: 0, skipped: true }),
      isSupabaseAdminConfigured && activeSubsystems.autopilot
        ? measure('autopilot-proactive', () => runAutopilotProactiveTick({ maxWorkspaces: 10 })).catch((err: unknown) => {
            console.error('[Cron] autopilot-proactive failed', { dispatchId, err: err instanceof Error ? err.message : 'unknown' });
            return {
              skipped: true,
              degraded: true,
              reason: err instanceof Error ? err.message : 'proactive_tick_error',
              workspacesScanned: 0,
              workspaceDetections: 0,
              platformDetections: 0,
              errors: [err instanceof Error ? err.message : 'proactive_tick_error'],
            };
          })
        : Promise.resolve({ skipped: true, degraded: false, reason: 'not_due', workspacesScanned: 0, workspaceDetections: 0, platformDetections: 0, errors: [] }),
      isSupabaseAdminConfigured && activeSubsystems.dailyMaintenance && retentionEnabled
        ? measure('scheduler-retention', async () => {
            const ret = await runSchedulerRetention(deadlineMs).catch((err: unknown) => {
              console.error('[Cron] scheduler-retention exception', { dispatchId, err: err instanceof Error ? err.message : 'unknown' });
              return { pruned: false, cronDeleted: 0, receiptsDeleted: 0 };
            });
            // Bounded expired-presence cleanup (up to 3 batches of 1,000 rows, isolated try/catch)
            try {
              for (let batch = 0; batch < 3; batch++) {
                const remainingMs = deadlineMs - Date.now() - 1000;
                if (remainingMs <= 0) break;
                const { data: pruned, error: pruneErr } = await supabaseAdmin
                  .rpc('prune_expired_conversation_presence', { p_grace_seconds: 3600, p_limit: 1000 })
                  .abortSignal(AbortSignal.timeout(Math.min(remainingMs, 2000)));
                if (pruneErr) {
                  if (pruneErr.code !== 'PGRST202' && pruneErr.code !== '42883') {
                    console.warn('[Cron] presence-retention failed', { dispatchId, code: pruneErr.code });
                  }
                  break;
                }
                if (typeof pruned !== 'number' || pruned < 1000) break;
              }
            } catch (err) {
              console.warn('[Cron] presence-retention exception', { dispatchId, err: err instanceof Error ? err.message : 'unknown' });
            }
            // Bounded Phase 7 native OTP/pairing/watch TTL cleanup (M4, non-fatal if migration pending)
            try {
              const remainingMs = deadlineMs - Date.now() - 1000;
              if (remainingMs > 0) {
                const { error: p7Err } = await supabaseAdmin
                  .rpc('prune_expired_native_phase7_records', { p_grace_seconds: 3600, p_limit: 1000 })
                  .abortSignal(AbortSignal.timeout(Math.min(remainingMs, 2000)));
                if (p7Err && p7Err.code !== 'PGRST202' && p7Err.code !== '42883') {
                  console.warn('[Cron] phase7-retention failed', { dispatchId, code: p7Err.code });
                }
              }
            } catch (err) {
              console.warn('[Cron] phase7-retention exception', { dispatchId, err: err instanceof Error ? err.message : 'unknown' });
            }
            return ret;
          })
        : Promise.resolve({ pruned: false, cronDeleted: 0, receiptsDeleted: 0 }),
    ] as const);
    // Await all launched workers even if one fails. Returning immediately from
    // Promise.all would leave other claimed work running after acknowledgement.
    function value<T>(result: PromiseSettledResult<T>): T {
      if (result.status === 'rejected') throw result.reason;
      return result.value;
    }
    const summary = value(results[0]);
    const retention = value(results[1]);
    const catalogSync = value(results[2]);
    const knowledgeProjection = value(results[3]);
    const sxieBackground = value(results[4]);
    const aiReconciliation = value(results[5]);
    const keyMaintResult = results[6]?.status === 'fulfilled' ? results[6].value : { failed: true };
    const keyMaintOk = !activeSubsystems.dailyMaintenance || !isSupabaseAdminConfigured || (keyMaintResult !== null && !('failed' in keyMaintResult));
    const cmsPublications = results[7]?.status === 'fulfilled' ? results[7].value : { publishedCount: 0, expiredCount: 0, failedCount: 1, skipped: false };
    const autopilotProactive = results[8]?.status === 'fulfilled' ? results[8].value : { skipped: true, degraded: true, workspacesScanned: 0, platformDetections: 0 };
    const schedRetention = results[9]?.status === 'fulfilled' ? results[9].value : { pruned: false, cronDeleted: 0, receiptsDeleted: 0 };
    if (retention.error || typeof retention.data !== 'number') {
      console.error('[Cron] Intake retention cleanup failed.', retention.error?.code);
      await acknowledge(false, summary);
      return NextResponse.json(
        verbose
          ? { ...summary, catalogSync, knowledgeProjection, sxieBackground, cmsPublications, autopilotProactive, success: false, intakeRetention: 'failed' }
          : { ok: false, id: dispatchId, err: 'intake_retention_failed' },
        { status: 503 }
      );
    }
    if (retentionEnabled && activeSubsystems.dailyMaintenance && !schedRetention.pruned) {
      console.error('[Cron] Scheduler retention incomplete, retry at next daily maintenance', { dispatchId });
    }
    const success =
      summary.success &&
      (!isSupabaseAdminConfigured || knowledgeProjection.available) &&
      catalogSync.failed === 0 &&
      sxieBackground.eventsFailed === 0 &&
      cmsPublications.failedCount === 0 &&
      !autopilotProactive.degraded &&
      keyMaintOk;
    // Stamp ONLY subsystems that genuinely executed and succeeded (failed ones retry next tick!)
    const completedSubsystems: Record<string, boolean> = {
      jobs: activeSubsystems.jobs && summary.success,
      outbox: activeSubsystems.outbox && (!isSupabaseAdminConfigured || knowledgeProjection.available) && sxieBackground.eventsFailed === 0,
      cms: activeSubsystems.cms && !('skipped' in cmsPublications && cmsPublications.skipped) && cmsPublications.failedCount === 0,
      catalogs: activeSubsystems.catalogs && !('skipped' in catalogSync && catalogSync.skipped) && catalogSync.failed === 0,
      aiReconcile: activeSubsystems.aiReconcile,
      sxieSweep: activeSubsystems.sxieSweep && !('skipped' in sxieBackground && sxieBackground.skipped) && sxieBackground.eventsFailed === 0,
      autopilot: activeSubsystems.autopilot && !autopilotProactive.skipped && !autopilotProactive.degraded,
      // A failed optional prune must not repeatedly trigger unrelated daily work.
      dailyMaintenance: activeSubsystems.dailyMaintenance && keyMaintOk,
      retentionPruned: Boolean(schedRetention.pruned),
    };
    if (!await acknowledge(success, summary, completedSubsystems)) {
      return NextResponse.json(
        verbose
          ? { ...summary, dispatchId, success: false, error: 'Scheduler completion acknowledgement unavailable' }
          : { ok: false, id: dispatchId, err: 'ack_unavailable' },
        { status: 503 }
      );
    }
    // Slim response payload for pg_net (~70–95 bytes vs 854 bytes!) unless ?verbose=1 requested
    if (!verbose) {
      return NextResponse.json(
        {
          ok: success,
          id: dispatchId,
          p: summary.processed,
          f: summary.failed,
          ev: sxieBackground.eventsCompleted,
          ms: Date.now() - startTime,
        },
        { status: success ? 200 : 503 }
      );
    }
    return NextResponse.json({ ...summary, success, dispatchId, catalogSync, knowledgeProjection, sxieBackground, aiReconciliation, cmsPublications, autopilotProactive, schedRetention, intakeSubmissionsPurged: retention.data }, { status: success ? 200 : 503 });
  } catch {
    await acknowledge(false);
    return NextResponse.json(
      verbose
        ? {
            success: false,
            dispatchId,
            workerId: `cron-worker-${Date.now()}`,
            error: 'Fatal scheduler processing error',
            durationMs: Date.now() - startTime,
          }
        : { ok: false, id: dispatchId, err: 'fatal', ms: Date.now() - startTime },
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

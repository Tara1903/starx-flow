import crypto from 'crypto';
import { ReceptionistJobScheduler } from './receptionistJobScheduler';
import { OutboundDispatcher } from '../inbox/outboundDispatcher';
import { CrmSequenceService } from '../crm/sequenceService';
import { isSupabaseAdminConfigured } from '../supabaseAdmin';
import { canDispatchQueuedMarketing } from './queuedMarketingConsent';
import { sendAndroidAlert, queueAndroidAlert } from '../mobile/androidPushDelivery';

export const DEFAULT_MAX_DURATION_MS = 25000;
export const DEFAULT_BATCH_SIZE = 25;
export const MAX_BATCH_SIZE = 50;
export const DEFAULT_LEASE_SECONDS = 60;

export interface ProcessedJobOutcome {
  jobId: string;
  jobType: string;
  status: 'completed' | 'failed' | 'suppressed';
  error?: string;
}

export interface JobBatchResult {
  success: boolean;
  workerId: string;
  claimed: number;
  released: number;
  processed: number;
  succeeded: number;
  failed: number;
  timedOut: boolean;
  durationMs: number;
  jobs: ProcessedJobOutcome[];
}

/**
 * Shared atomic job batch processor invoked by both scheduled cron (/api/cron/process-jobs)
 * and authenticated staff trigger (/api/jobs/run).
 */
export async function processDueJobBatch(options?: {
  batchSize?: number;
  maxDurationMs?: number;
  workerPrefix?: string;
  organizationId?: string;
}): Promise<JobBatchResult> {
  const startTime = Date.now();
  const batchSize =
    options?.batchSize && options.batchSize > 0
      ? Math.min(options.batchSize, MAX_BATCH_SIZE)
      : DEFAULT_BATCH_SIZE;
  const maxDurationMs =
    options?.maxDurationMs && options.maxDurationMs > 0
      ? Math.min(options.maxDurationMs, DEFAULT_MAX_DURATION_MS)
      : DEFAULT_MAX_DURATION_MS;
  const workerId = `${options?.workerPrefix || 'cron-worker'}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

  const claimedJobs = await ReceptionistJobScheduler.claimDueJobs(
    workerId,
    batchSize,
    DEFAULT_LEASE_SECONDS,
    options?.organizationId
  );

  if (!claimedJobs || claimedJobs.length === 0) {
    return {
      success: true,
      workerId,
      claimed: 0,
      released: 0,
      processed: 0,
      succeeded: 0,
      failed: 0,
      timedOut: false,
      durationMs: Date.now() - startTime,
      jobs: [],
    };
  }

  const results: ProcessedJobOutcome[] = [];
  let succeeded = 0;
  let failed = 0;
  let timedOut = false;
  let released = 0;

  for (const [index, job] of claimedJobs.entries()) {
    if (Date.now() - startTime >= maxDurationMs) {
      timedOut = true;
      released = await ReceptionistJobScheduler.releaseUnstartedJobs(workerId, claimedJobs.slice(index).map(({ id }) => id));
      break;
    }

    try {
      const processResult = await ReceptionistJobScheduler.processJob(
        job,
        workerId,
        async (channel: string, recipient: string, payload: any) => {
          if (job.jobType === 'agent_execution') return { success: true, suppressed: true };
          if (!await canDispatchQueuedMarketing(job)) return { success: true, suppressed: true };
          if (Date.parse(job.claimExpiresAt ?? '') <= Date.now()) {
            return { success: false, error: 'Job lease expired before dispatch.' };
          }
          if (job.jobType === 'delayed_notification' && payload.androidAlertType) return sendAndroidAlert(job);
          if (
            [
              'appointment_reminder',
              'lead_followup',
              'delivery_retry',
              'delayed_notification',
              'review_request',
              'winback_followup',
            ].includes(job.jobType)
          ) {
            const text =
              payload.messageText || payload.text || payload.content || 'Update from receptionist';
            const channelMapped = (channel.charAt(0).toUpperCase() +
              channel.slice(1).toLowerCase()) as any;

            const dispatchResult = await OutboundDispatcher.dispatch({
              organizationId: job.organizationId,
              conversationId: payload.conversationId || job.targetId || `cron-${job.id}`,
              channel: channelMapped,
              recipient,
              text,
              subject: payload.subject,
              inReplyTo: payload.inReplyTo,
              messageId: payload.messageId,
              templateName: payload.templateName,
              templateLanguage: payload.templateLanguage,
              enforceWindowCheck: channelMapped === 'WhatsApp' && !payload.templateName,
              idempotencyKey: payload.idempotencyKey || `receptionist-job:${job.id}`,
              scheduleRetry: false,
              requireProvider: process.env.NODE_ENV === 'production' || isSupabaseAdminConfigured,
            });

            return {
              success: dispatchResult.success,
              messageId: dispatchResult.externalMessageId,
              error: dispatchResult.error,
            };
          }

          return { success: false, error: 'Unsupported receptionist job type.' };
        }
      );

      if (!processResult.suppressed && job.jobType === 'lead_followup' && job.payload?.enrollmentId &&
        (processResult.completed || processResult.terminalFailure)) {
        await CrmSequenceService.onSequenceJobOutcome(
          job,
          Boolean(processResult.success && processResult.completed),
          processResult.error
        );
      }

      if (processResult.success && processResult.completed) {
        succeeded++;
        results.push({ jobId: job.id, jobType: job.jobType, status: processResult.suppressed ? 'suppressed' : 'completed' });
        if (job.jobType === 'appointment_reminder' && !processResult.suppressed) {
          await queueAndroidAlert({
            organizationId: job.organizationId,
            entityId: job.targetId || job.id,
            eventId: `reminder:${job.id}`,
            eventType: 'appointment_reminder',
          }).catch(() => {});
        }
      } else {
        failed++;
        results.push({
          jobId: job.id,
          jobType: job.jobType,
          status: 'failed',
          error: processResult.error || 'Job execution failed',
        });
        if (processResult.terminalFailure && !job.payload?.androidAlertType) {
          await queueAndroidAlert({
            organizationId: job.organizationId,
            entityId: job.targetId || job.id,
            eventId: `job-fail:${job.id}`,
            eventType: 'automation_failure',
          }).catch(() => {});
        }
      }
    } catch (jobErr: any) {
      failed++;
      results.push({
        jobId: job.id,
        jobType: job.jobType,
        status: 'failed',
        error: jobErr?.message || 'Unexpected job processing exception',
      });
    }
  }

  return {
    success: true,
    workerId,
    claimed: claimedJobs.length,
    released,
    processed: results.length,
    succeeded,
    failed,
    timedOut,
    durationMs: Date.now() - startTime,
    jobs: results,
  };
}

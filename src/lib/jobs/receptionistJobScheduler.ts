/**
 * StarX-Flow Durable Receptionist Job Scheduler (24/7 Operations)
 * Handles durable background jobs for:
 *   - Scheduled appointment reminders (24h / 2h before confirmed slot)
 *   - Lead follow-ups (unconverted client inquiries)
 *   - Outbound delivery retries with exponential backoff & lease fencing
 */

import crypto from 'crypto';
import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { supabase } from '../supabase';
import { UsageService } from '../usage/usageService';
import { loadOrganizationEntitlements } from '../entitlements/enforceEntitlement';
import { aiTurnReceipt, withStartedAiTurn } from '../usage/aiTurnLifecycle';

export type ReceptionistJobType = 
  | 'appointment_reminder' 
  | 'lead_followup' 
  | 'delivery_retry' 
  | 'delayed_notification'
  | 'review_request'
  | 'winback_followup'
  | 'agent_execution'
  | 'lead_discovery';

export type ReceptionistChannel = 
  | 'whatsapp' 
  | 'instagram' 
  | 'messenger' 
  | 'email' 
  | 'web';

export type ReceptionistJobStatus = 
  | 'pending' 
  | 'processing' 
  | 'completed' 
  | 'failed' 
  | 'cancelled';

export interface ReceptionistJob {
  id: string;
  organizationId: string;
  jobType: ReceptionistJobType;
  targetId: string;
  channel: ReceptionistChannel;
  recipient: string;
  payload: Record<string, any>;
  status: ReceptionistJobStatus;
  scheduledFor: string;
  claimExpiresAt?: string | null;
  workerId?: string | null;
  idempotencyKey?: string | null;
  attempts: number;
  maxAttempts: number;
  lastError?: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
}

export interface ScheduleJobOptions {
  organizationId: string;
  jobType: ReceptionistJobType;
  targetId: string;
  channel: ReceptionistChannel;
  recipient: string;
  payload?: Record<string, any>;
  scheduledFor?: Date | string;
  idempotencyKey?: string;
  maxAttempts?: number;
}

export class FleetEnqueueError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super('Fleet execution could not be scheduled.');
  }
}

export class ReceptionistJobScheduler {
  // In-memory job registry for sandbox & offline test execution
  private static inMemoryJobs = new Map<string, ReceptionistJob>();
  private static executedJobOutbox: Array<{ jobId: string; channel: string; recipient: string; payload: any; sentAt: string }> = [];

  static clearInMemory(): void {
    this.inMemoryJobs.clear();
    this.executedJobOutbox = [];
  }

  static getInMemoryJobs(): ReceptionistJob[] {
    return Array.from(this.inMemoryJobs.values());
  }

  static getJob(id: string): ReceptionistJob | undefined {
    return this.inMemoryJobs.get(id);
  }

  static getExecutedOutbox(): Array<{ jobId: string; channel: string; recipient: string; payload: any; sentAt: string }> {
    return this.executedJobOutbox;
  }

  static getExecutedJobs(): typeof ReceptionistJobScheduler.executedJobOutbox {
    return [...this.executedJobOutbox];
  }

  static async scheduleAgentExecution(params: {
    organizationId: string;
    agentId: string;
    requestedBy: string;
    message: string;
    scheduledFor?: Date | string;
    idempotencyKey: string;
  }): Promise<{ success: boolean; job: Pick<ReceptionistJob, 'id' | 'status' | 'scheduledFor'>; duplicate?: boolean }> {
    if (!/^[0-9a-f-]{36}$/i.test(params.organizationId) || !/^[0-9a-f-]{36}$/i.test(params.agentId)) {
      throw new Error('A valid workspace and agent are required for Fleet execution.');
    }
    if (!params.message.trim() || params.message.length > 4000) throw new Error('Fleet task must be 1–4000 characters.');
    if (isSupabaseAdminConfigured) {
      let resolved: Awaited<ReturnType<typeof UsageService.resolveOrganizationPlanForAdmission>>;
      try {
        resolved = await UsageService.resolveOrganizationPlanForAdmission(params.organizationId);
      } catch {
        throw new FleetEnqueueError('FLEET_UNAVAILABLE', 503);
      }
      const { plan, expectedPlan } = resolved;
      const { data, error } = await supabaseAdmin.rpc('enqueue_fleet_execution', {
        p_organization_id: params.organizationId, p_agent_id: params.agentId, p_actor_id: params.requestedBy,
        p_message: params.message.trim(), p_scheduled_for: new Date(params.scheduledFor || Date.now()).toISOString(),
        p_idempotency_key: params.idempotencyKey, p_expected_plan: expectedPlan,
        p_workflow_limit: plan.limits.workflow_executions,
      });
      if (error || !data || typeof data !== 'object') throw new FleetEnqueueError('FLEET_UNAVAILABLE', 503);
      if ((data.code === 'queued' || data.code === 'duplicate') && typeof data.id === 'string' &&
          typeof data.status === 'string' && typeof data.scheduled_for === 'string') {
        return { success: true, duplicate: data.code === 'duplicate',
          job: { id: data.id, status: data.status as ReceptionistJobStatus, scheduledFor: data.scheduled_for } };
      }
      const conflicts = ['conflict', 'stopped', 'inactive', 'workspace_changed', 'overlap', 'queue_full', 'invalid_state'];
      const status = data.code === 'forbidden' ? 403 : data.code === 'not_found' ? 404 :
        data.code === 'limit_reached' ? 402 : data.code === 'invalid' ? 422 : conflicts.includes(data.code) ? 409 : 503;
      throw new FleetEnqueueError(status === 503 ? 'FLEET_UNAVAILABLE' : data.code, status);
    }
    return this.scheduleJob({
      organizationId: params.organizationId, jobType: 'agent_execution', targetId: params.agentId,
      channel: 'web', recipient: params.requestedBy,
      scheduledFor: params.scheduledFor || new Date(), idempotencyKey: `agent:${params.idempotencyKey}`,
      maxAttempts: 3,
      payload: { agentId: params.agentId, requestedBy: params.requestedBy, message: params.message.trim() },
    });
  }

  /**
   * Schedules a new background job with strict tenant isolation and idempotency.
   */
  static async scheduleJob(options: ScheduleJobOptions): Promise<{ success: boolean; job: ReceptionistJob; duplicate?: boolean }> {
    const {
      organizationId,
      jobType,
      targetId,
      channel,
      recipient,
      payload = {},
      scheduledFor = new Date(),
      idempotencyKey,
      maxAttempts = 3,
    } = options;

    if (!organizationId) {
      throw new Error('SECURITY VIOLATION: organizationId is required to schedule a background job.');
    }

    const scheduledDate = typeof scheduledFor === 'string' ? new Date(scheduledFor) : scheduledFor;
    const nowIso = new Date().toISOString();
    const jobId = `job-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

    // Derive or use provided idempotency key
    const effectiveKey = idempotencyKey || `${organizationId}:${jobType}:${targetId}:${recipient}`;

    // 1. Check in-memory registry for duplicates
    if (!isSupabaseAdminConfigured) {
      for (const job of this.inMemoryJobs.values()) {
        if (job.organizationId === organizationId && job.idempotencyKey === effectiveKey) {
          return { success: true, job, duplicate: true };
        }
      }
    }

    const newJob: ReceptionistJob = {
      id: jobId,
      organizationId,
      jobType,
      targetId,
      channel,
      recipient,
      payload,
      status: 'pending',
      scheduledFor: scheduledDate.toISOString(),
      attempts: 0,
      maxAttempts,
      idempotencyKey: effectiveKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    // 2. Persist to PostgreSQL if configured
    if (isSupabaseAdminConfigured) {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const { data, error } = await client
          .from('receptionist_jobs')
          .insert({
            organization_id: organizationId,
            job_type: jobType,
            target_id: targetId,
            channel,
            recipient,
            payload,
            status: 'pending',
            scheduled_for: scheduledDate.toISOString(),
            idempotency_key: effectiveKey,
            max_attempts: maxAttempts,
          })
          .select('*')
          .maybeSingle();

        if (error) {
          if (error.code === '23505') {
            // Unique constraint violation on idempotency key
            const { data: existing } = await client
              .from('receptionist_jobs')
              .select('*')
              .eq('organization_id', organizationId)
              .eq('idempotency_key', effectiveKey)
              .single();

            if (existing) {
              return { success: true, job: this.mapDbRowToJob(existing), duplicate: true };
            }
          }
        } else if (data) {
          const persisted = this.mapDbRowToJob(data);
          return { success: true, job: persisted, duplicate: false };
        }
      } catch { /* report the storage failure below */ }
      throw new Error('Could not persist the receptionist job');
    }

    this.inMemoryJobs.set(jobId, newJob);
    return { success: true, job: newJob, duplicate: false };
  }

  /**
   * Schedules an automated appointment reminder (e.g. 24 hours prior to appointment time).
   */
  static async scheduleAppointmentReminder(params: {
    organizationId: string;
    appointmentId: string;
    customerName: string;
    customerPhone?: string | null;
    customerEmail?: string | null;
    serviceName: string;
    startTime: string;
    channel?: ReceptionistChannel;
    hoursNotice?: number;
  }): Promise<{ success: boolean; job: ReceptionistJob; duplicate?: boolean }> {
    const {
      organizationId,
      appointmentId,
      customerName,
      customerPhone,
      customerEmail,
      serviceName,
      startTime,
      channel = customerPhone ? 'whatsapp' : 'email',
      hoursNotice = 24,
    } = params;

    const recipient = (channel === 'email' ? customerEmail : customerPhone) || customerPhone || customerEmail || customerName;
    if (!recipient) {
      throw new Error(`Cannot schedule reminder: Missing recipient address for channel "${channel}".`);
    }

    const apptDate = new Date(startTime);
    const reminderTime = new Date(apptDate.getTime() - hoursNotice * 60 * 60 * 1000);
    // If appointment is sooner than notice window, schedule immediately (in 1 minute)
    const effectiveScheduledFor = reminderTime.getTime() > Date.now() ? reminderTime : new Date(Date.now() + 60000);

    const idempotencyKey = `reminder:${appointmentId}:${apptDate.toISOString()}:${hoursNotice}h:${recipient}`;

    return await this.scheduleJob({
      organizationId,
      jobType: 'appointment_reminder',
      targetId: appointmentId,
      channel,
      recipient,
      scheduledFor: effectiveScheduledFor,
      idempotencyKey,
      payload: {
        appointmentId,
        customerName,
        serviceName,
        startTime,
        hoursNotice,
        messageText: `Friendly reminder: Your appointment for ${serviceName} is scheduled for ${apptDate.toLocaleDateString()} at ${apptDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Reply YES to confirm or RESCHEDULE if needed.`,
      },
    });
  }

  /**
   * Schedules an automated lead follow-up job (e.g. following after-hours inquiry).
   */
  static async scheduleLeadFollowup(params: {
    organizationId: string;
    conversationId: string;
    customerName: string;
    channel: ReceptionistChannel;
    recipient: string;
    inquiry: string;
    scheduledFor?: Date | string;
    payload?: Record<string, any>;
  }): Promise<{ success: boolean; job: ReceptionistJob; duplicate?: boolean }> {
    const {
      organizationId,
      conversationId,
      customerName,
      channel,
      recipient,
      inquiry,
      scheduledFor = new Date(Date.now() + 3600000),
      payload = {},
    } = params;

    const idempotencyKey = `followup:${conversationId}:${recipient}`;

    return await this.scheduleJob({
      organizationId,
      jobType: 'lead_followup',
      targetId: conversationId,
      channel,
      recipient,
      scheduledFor,
      idempotencyKey,
      payload: {
        conversationId,
        customerName,
        inquiry,
        messageText: payload.messageText || `Hello ${customerName}, following up on your inquiry about ${inquiry}. How can we assist you further?`,
        ...payload,
      },
    });
  }

  /**
   * Schedules a delivery retry job following an outbound failure.
   */
  static async scheduleDeliveryRetry(params: {
    organizationId: string;
    targetId: string;
    channel: ReceptionistChannel;
    recipient: string;
    payload: Record<string, any>;
    delaySeconds?: number;
  }): Promise<{ success: boolean; job: ReceptionistJob; duplicate?: boolean }> {
    const {
      organizationId,
      targetId,
      channel,
      recipient,
      payload,
      delaySeconds = 60,
    } = params;

    return await this.scheduleJob({
      organizationId,
      jobType: 'delivery_retry',
      targetId,
      channel,
      recipient,
      scheduledFor: new Date(Date.now() + delaySeconds * 1000),
      idempotencyKey: `retry:${targetId}:${Date.now()}`,
      payload,
    });
  }

  /**
   * Atomically claims due background jobs using database lease fencing.
   */
  static async claimDueJobs(
    workerId: string,
    batchSize = 10,
    leaseSeconds = 60,
    organizationId?: string,
  ): Promise<ReceptionistJob[]> {
    if (isSupabaseAdminConfigured) {
      const { data, error } = await supabaseAdmin.rpc('claim_receptionist_jobs', {
        p_worker_id: workerId,
        p_batch_size: batchSize,
        p_lease_seconds: leaseSeconds,
        ...(organizationId === undefined ? {} : { p_organization_id: organizationId }),
      });

      if (error || !Array.isArray(data)) {
        throw new Error('Could not claim receptionist jobs');
      }
      const jobs = data.map((row) => this.mapDbRowToJob(row));
      if (organizationId !== undefined && jobs.some(job => job.organizationId !== organizationId)) {
        throw new Error('Job claim returned a different workspace');
      }
      return jobs;
    }

    // In-memory claiming logic with lease check
    const claimed: ReceptionistJob[] = [];
    const now = Date.now();

    for (const job of this.inMemoryJobs.values()) {
      if (claimed.length >= batchSize) break;
      if (organizationId !== undefined && job.organizationId !== organizationId) continue;

      const isDue = new Date(job.scheduledFor).getTime() <= now;
      const isExpired = job.status === 'processing' && job.claimExpiresAt && new Date(job.claimExpiresAt).getTime() < now;
      const isClaimable = (job.status === 'pending' && isDue) || (isExpired && job.attempts < job.maxAttempts);

      if (isClaimable) {
        job.status = 'processing';
        job.workerId = workerId;
        job.attempts += 1;
        job.claimExpiresAt = new Date(now + leaseSeconds * 1000).toISOString();
        job.updatedAt = new Date(now).toISOString();
        claimed.push({ ...job });
      }
    }

    return claimed;
  }

  static async releaseUnstartedJobs(workerId: string, jobIds: string[]): Promise<number> {
    if (!jobIds.length) return 0;
    if (isSupabaseAdminConfigured) {
      const { data, error } = await supabaseAdmin.rpc('release_unstarted_receptionist_jobs', {
        p_worker_id: workerId,
        p_job_ids: jobIds,
      });
      if (error || !Number.isInteger(data)) throw new Error('Could not release unstarted receptionist jobs');
      return data;
    }

    let released = 0;
    for (const id of jobIds) {
      const job = this.inMemoryJobs.get(id);
      if (!job || job.status !== 'processing' || job.workerId !== workerId ||
        !job.claimExpiresAt || Date.parse(job.claimExpiresAt) <= Date.now()) continue;
      job.status = 'pending';
      job.workerId = null;
      job.claimExpiresAt = null;
      job.attempts = Math.max(0, job.attempts - 1);
      job.updatedAt = new Date().toISOString();
      released++;
    }
    return released;
  }

  /**
   * Processes a claimed background job, executing external side effects and recording completion.
   */
  static async processJob(
    job: ReceptionistJob,
    workerId: string = job.workerId || 'default-worker',
    dispatcher?: (channel: string, recipient: string, payload: any) => Promise<{ success: boolean; suppressed?: boolean; messageId?: string; error?: string }>
  ): Promise<{ success: boolean; completed: boolean; suppressed?: boolean; terminalFailure?: boolean; error?: string }> {
    // 1. Verify lease ownership prior to dispatch (Lease Fencing)
    const now = Date.now();
    if (job.workerId !== workerId) {
      return { success: false, completed: false, error: 'FENCING VIOLATION: Worker ID mismatch' };
    }
    if (!job.claimExpiresAt || Date.parse(job.claimExpiresAt) <= now || job.status !== 'processing') {
      return { success: false, completed: false, error: 'FENCING VIOLATION: Lease expired before dispatch' };
    }

    let suppressed = false;
    let fleetStarted = false;
    let fleetSettlementAttempted = false;
    try {
      if (job.jobType === 'lead_discovery') {
        const { executeFinderSearch, FinderSearchSchema } = await import('../crm/finderSearch');
        const query = FinderSearchSchema.parse(job.payload);
        const result = await executeFinderSearch(query, job.organizationId, job.targetId, `finder-job:${job.id}`, true);
        const { data, error } = await supabaseAdmin.rpc('complete_lead_discovery_job', {
          p_job_id: job.id, p_workspace_id: job.organizationId, p_worker_id: workerId, p_result: result,
        });
        if (error || data !== true) throw new Error('Discovery results could not be saved under the current job lease.');
        return { success: true, completed: true };
      }
      if (job.jobType === 'agent_execution') {
        const verifyEntitlement = async () => {
          const current = await loadOrganizationEntitlements(job.organizationId, { requireConfirmedRead: true });
          if (current.isReadOnly || !current.featureFlags.ai_workforce) {
            throw new Error('Fleet execution is unavailable for this workspace subscription.');
          }
        };
        await verifyEntitlement();
        const { plan, expectedPlan } = await UsageService.resolveOrganizationPlanForAdmission(job.organizationId, true);
        const receipt = aiTurnReceipt(job.organizationId, job.recipient);
        const { data: admission, error: admissionError } = await supabaseAdmin.rpc('fleet_begin_execution', {
          p_job_id: job.id, p_worker_id: workerId, p_expected_plan: expectedPlan,
          p_requests_limit: plan.limits.ai_requests,
          p_conversations_limit: plan.limits.ai_conversations ?? plan.limits.ai_requests,
          p_operation_id: receipt.operationId,
        });
        // An unknown admission outcome must never be followed by inference or a
        // second admission; the durable started marker fences lease recovery.
        if (admissionError) return { success: false, completed: false, error: 'Fleet admission outcome is uncertain.' };
        if (admission !== 'allowed') throw new Error('Fleet execution was not admitted.');
        fleetStarted = true;
        const { data: agent, error: agentError } = await supabaseAdmin.from('agents')
          .select('id,user_id,organization_id,role,name,is_active,fleet_paused,system_prompt,permissions,knowledge_categories,max_execution_steps,require_human_approval')
          .eq('id', job.targetId).eq('organization_id', job.organizationId).maybeSingle();
        if (agentError || !agent || !agent.is_active || agent.fleet_paused) throw new Error('Fleet agent unavailable or inactive in this workspace.');
        const { AIProvider } = await import('../ai/provider');
        const { mapPermissionsToAllowedTools } = await import('../ai/agentFleetService');
        const remainingMs = Date.parse(job.claimExpiresAt) - Date.now() - 2000;
        if (remainingMs <= 0) throw new Error('Fleet execution lease expired before inference.');
        const signal = AbortSignal.timeout(Math.min(remainingMs, 25000));
        const outcomes: Array<{ tool: string; outcome: string }> = [];
        let tokens = 0;
        const verifyFence = async () => {
          signal.throwIfAborted();
          await verifyEntitlement();
          const { data, error } = await supabaseAdmin.rpc('fleet_execution_guard', { p_job_id: job.id, p_worker_id: workerId });
          if (error || data !== 'allowed') throw new Error('Fleet execution authorization or lease is no longer valid.');
          const { data: currentAgent, error: currentAgentError } = await supabaseAdmin.from('agents')
            .select('is_active,fleet_paused,permissions,require_human_approval')
            .eq('id', job.targetId).eq('organization_id', job.organizationId).maybeSingle();
          if (currentAgentError || !currentAgent || !currentAgent.is_active || currentAgent.fleet_paused) {
            throw new Error('Fleet agent is no longer active.');
          }
          if (JSON.stringify(currentAgent.permissions ?? []) !== JSON.stringify(agent.permissions ?? []) ||
              Boolean(currentAgent.require_human_approval) !== Boolean(agent.require_human_approval)) {
            throw new Error('Fleet agent permissions or approval policy changed.');
          }
          signal.throwIfAborted();
        };
        const result = await withStartedAiTurn(receipt, () => AIProvider.executeAgent({
          userId: agent.user_id, organizationId: job.organizationId, role: agent.role,
          channel: 'Sandbox', customerMessage: String(job.payload.message || ''),
          customSystemPrompt: agent.system_prompt, allowedTools: mapPermissionsToAllowedTools(agent.permissions),
          knowledgeCategories: agent.knowledge_categories || [], maxExecutionSteps: agent.max_execution_steps,
          requireHumanApproval: agent.require_human_approval, enableTools: true, includeTrace: true,
          actorType: 'ai_agent',
        }, {
          signal,
          beforeInference: verifyFence,
          beforeTool: verifyFence,
          reportUsage: value => { if (typeof value === 'number' && Number.isFinite(value) && value > 0) tokens += value; },
          reportTool: outcome => { outcomes.push(outcome); },
        }));
        await verifyFence();
        if (result.provider !== 'gemini' && result.provider !== 'nvidia') {
          throw new Error('Fleet execution did not complete with a live provider.');
        }
        fleetSettlementAttempted = true;
        const { data: settled, error: settleError } = await supabaseAdmin.rpc('settle_fleet_execution', {
          p_job_id: job.id, p_worker_id: workerId,
          p_outcome: result.requiresHumanHandoff || agent.require_human_approval ? 'awaiting_approval' : 'completed',
          p_error: null,
          p_details: { provider: result.provider, model: result.model, replyText: result.replyText.slice(0, 2000), toolOutcomes: outcomes,
            ragChunksCount: result.trace?.ragChunksCount || 0, memoriesCount: result.trace?.memoriesCount || 0,
            latencyMs: result.trace?.latencyMs || 0, usage: { totalTokens: tokens } },
        });
        if (settleError || !['completed', 'waiting_for_approval'].includes(settled)) {
          return { success: false, completed: false, error: 'Fleet settlement outcome is uncertain or no longer authorized.' };
        }
        return { success: true, completed: settled === 'completed', suppressed: true };
      }
      // 2. Execute side effect
      if (dispatcher && isSupabaseAdminConfigured && job.jobType === 'appointment_reminder') {
        const { data: appointment, error } = await supabaseAdmin.from('appointments')
          .select('status,start_time').eq('id', job.targetId).eq('organization_id', job.organizationId).maybeSingle();
        if (error) throw new Error('Could not verify the appointment before sending its reminder');
        suppressed = appointment?.status !== 'confirmed' && appointment?.status !== 'scheduled';
        if (appointment) {
          const scheduledStart = Date.parse(appointment.start_time);
          suppressed ||= scheduledStart <= Date.now() || scheduledStart !== Date.parse(job.payload?.startTime);
        }
        if (Date.parse(job.claimExpiresAt) <= Date.now()) {
          return { success: false, completed: false, error: 'Job lease expired while verifying the appointment' };
        }
      }
      if (dispatcher && !suppressed) {
        const dispatchRes = await dispatcher(job.channel, job.recipient, job.payload);
        if (!dispatchRes.success) {
          throw new Error(dispatchRes.error || 'Outbound dispatch failed');
        }
        suppressed = dispatchRes.suppressed === true;
      }

    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Job execution failed';
      if (fleetStarted) {
        if (fleetSettlementAttempted) return { success: false, completed: false, error: 'Fleet settlement outcome is uncertain.' };
        // Do not blindly retry after inference may have begun. Settle the attempt
        // as failed under its current lease; unknown acknowledgements remain fenced.
        const { data, error: settleError } = await supabaseAdmin.rpc('settle_fleet_execution', {
          p_job_id: job.id, p_worker_id: workerId, p_outcome: 'failed', p_error: errorMsg.slice(0, 300), p_details: {},
        });
        return { success: false, completed: false, terminalFailure: data === 'failed',
          error: settleError || !['failed', 'cancelled'].includes(data) ? 'Fleet failure outcome is uncertain.' : errorMsg };
      }
      const terminalFailure = job.attempts >= job.maxAttempts;
      const delaySeconds = Math.min(3600, 30 * 2 ** Math.max(0, job.attempts - 1));
      if (isSupabaseAdminConfigured) {
        const { data, error: writeError } = await supabaseAdmin.rpc('fail_receptionist_job', {
          p_job_id: job.id,
          p_worker_id: workerId,
          p_error: errorMsg.slice(0, 1000),
          p_retry_delay_seconds: delaySeconds,
        });
        if (writeError || data !== true) {
          return { success: false, completed: false, error: 'Job failure could not be recorded under its active claim' };
        }
      } else {
        this.inMemoryJobs.set(job.id, {
          ...job, lastError: errorMsg, claimExpiresAt: null,
          status: terminalFailure ? 'failed' : 'pending',
          scheduledFor: terminalFailure ? job.scheduledFor : new Date(Date.now() + delaySeconds * 1000).toISOString(),
        });
      }
      return { success: false, completed: false, terminalFailure, error: errorMsg };
    }

    // Acknowledgement is independent from dispatch. An unknown write outcome is
    // recovered under the existing lease and must not be counted as completed.
    if (isSupabaseAdminConfigured) {
      const { data, error } = await supabaseAdmin.rpc('complete_receptionist_job', {
        p_job_id: job.id, p_worker_id: workerId,
      });
      if (error || data !== true) {
        return { success: false, completed: false, error: 'Job completion could not be recorded under its active claim' };
      }
    } else {
      const completedAt = new Date().toISOString();
      this.inMemoryJobs.set(job.id, {
        ...job, status: 'completed', completedAt, claimExpiresAt: null, updatedAt: completedAt,
      });
      if (!suppressed) this.executedJobOutbox.push({
        jobId: job.id, channel: job.channel, recipient: job.recipient, payload: job.payload, sentAt: completedAt,
      });
    }
    if (!suppressed && !(job.jobType === 'delayed_notification' && job.payload?.androidAlertType)) await UsageService.recordUsage({
      userId: job.organizationId, organizationId: job.organizationId, metricType: 'workflow_executions',
      quantity: 1, idempotencyKey: `usage:job:${job.id}`,
    }).catch(() => console.warn('[ReceptionistJobScheduler] Could not record completed job usage.'));
    return { success: true, completed: true, suppressed };
  }

  private static mapDbRowToJob(row: any): ReceptionistJob {
    return {
      id: row.id,
      organizationId: row.organization_id,
      jobType: row.job_type,
      targetId: row.target_id,
      channel: row.channel,
      recipient: row.recipient,
      payload: row.payload || {},
      status: row.status,
      scheduledFor: row.scheduled_for,
      claimExpiresAt: row.claim_expires_at,
      workerId: row.worker_id,
      idempotencyKey: row.idempotency_key,
      attempts: row.attempts || 0,
      maxAttempts: row.max_attempts || 3,
      lastError: row.last_error,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      completedAt: row.completed_at,
    };
  }
}

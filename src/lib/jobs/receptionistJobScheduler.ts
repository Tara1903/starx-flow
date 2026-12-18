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
  }): Promise<{ success: boolean; job: ReceptionistJob; duplicate?: boolean }> {
    if (!/^[0-9a-f-]{36}$/i.test(params.organizationId) || !/^[0-9a-f-]{36}$/i.test(params.agentId)) {
      throw new Error('A valid workspace and agent are required for Fleet execution.');
    }
    if (!params.message.trim() || params.message.length > 4000) throw new Error('Fleet task must be 1–4000 characters.');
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
        const entitlements = await loadOrganizationEntitlements(job.organizationId, { requireConfirmedRead: true });
        if (entitlements.isReadOnly || !entitlements.featureFlags.ai_workforce) {
          throw new Error('Fleet execution is unavailable for this workspace subscription.');
        }
        const { data: agent, error: agentError } = await supabaseAdmin.from('agents')
          .select('id,user_id,organization_id,role,name,is_active,system_prompt,permissions,knowledge_categories,max_execution_steps,require_human_approval')
          .eq('id', job.targetId).eq('organization_id', job.organizationId).maybeSingle();
        if (agentError || !agent || !agent.is_active) throw new Error('Fleet agent unavailable or inactive in this workspace.');
        if (Date.parse(job.claimExpiresAt) <= Date.now()) throw new Error('Fleet execution lease expired before inference.');
        const { AIProvider } = await import('../ai/provider');
        const { mapPermissionsToAllowedTools, estimateTurnCostUsd } = await import('../ai/agentFleetService');
        const result = await AIProvider.executeAgent({
          userId: agent.user_id, organizationId: job.organizationId, role: agent.role,
          channel: 'Sandbox', customerMessage: String(job.payload.message || ''),
          customSystemPrompt: agent.system_prompt, allowedTools: mapPermissionsToAllowedTools(agent.permissions),
          knowledgeCategories: agent.knowledge_categories || [], maxExecutionSteps: agent.max_execution_steps,
          requireHumanApproval: agent.require_human_approval, enableTools: true, includeTrace: true,
          actorType: 'ai_agent',
        });
        if (Date.parse(job.claimExpiresAt) <= Date.now()) throw new Error('Fleet execution lease expired during inference.');
        const estimatedCostUsd = estimateTurnCostUsd({
          provider: result.provider,
          inputChars: String(job.payload.message || '').length,
          outputChars: result.replyText.length,
        });
        const executionMode = result.requiresHumanHandoff || agent.require_human_approval ? 'proposed' : 'live';
        const { error: traceError } = await supabaseAdmin.from('ai_intelligence_traces').insert({
          organization_id: job.organizationId, agent_id: agent.id, agent_name: agent.name,
          intent: agent.role, channel: 'fleet', provider: result.provider, model: result.model,
          tool_names_used: (result.toolExecutions || []).map((tool) => tool.tool),
          rag_chunks_count: result.trace?.ragChunksCount || 0, memories_count: result.trace?.memoriesCount || 0,
          requires_handoff: result.requiresHumanHandoff, latency_ms: result.trace?.latencyMs || 0,
          estimated_cost_usd: estimatedCostUsd,
          execution_mode: executionMode,
          status: result.requiresHumanHandoff ? 'handoff' : 'completed',
          metadata: { durableJobId: job.id, replyText: result.replyText.slice(0, 2000), toolExecutions: result.toolExecutions || [] },
        });
        if (traceError) throw new Error('Fleet execution result could not be persisted.');
        suppressed = true;
      }
      // 2. Execute side effect
      if (job.jobType !== 'agent_execution' && dispatcher && isSupabaseAdminConfigured && job.jobType === 'appointment_reminder') {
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
      if (job.jobType !== 'agent_execution' && dispatcher && !suppressed) {
        const dispatchRes = await dispatcher(job.channel, job.recipient, job.payload);
        if (!dispatchRes.success) {
          throw new Error(dispatchRes.error || 'Outbound dispatch failed');
        }
        suppressed = dispatchRes.suppressed === true;
      }

    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Job execution failed';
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

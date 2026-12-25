import { z } from 'zod';
import { ToolExecutor, type ToolExecutionContext } from '@/lib/ai/tools/toolExecutor';
import { TOOL_SCHEMAS, type ToolName } from '@/lib/ai/tools/schemas';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import type { ActionApprovalStatus, ActionRiskTier } from '@/lib/sxie/types';
import { computeContentHash } from '@/lib/sxie/knowledge/factExtractor';
import { ACTION_RISK_TIERS } from './decisionEngine';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { InboxService } from '@/lib/inbox/inboxService';
import { actionSnapshotDigest, revalidateApprovalSnapshot, sealApprovalSnapshot, unsealApprovalSnapshot } from './approvalSnapshot';

export type SupportedActionName =
  | ToolName
  | 'createLead'
  | 'createTask'
  | 'createOrder'
  | 'updateOrderStatus'
  | 'sendReply'
  | 'triggerWorkflow';

export interface GovernedActionInput {
  organizationId: string;
  actorUserId: string;
  sessionType: 'customer' | 'staff' | 'system';
  agentId?: string | null;
  planId?: string | null;
  correlationId: string;
  idempotencyKey: string;
  actionName: SupportedActionName;
  params: Record<string, unknown>;
  allowedTools?: string[];
  humanTakeoverActive?: boolean;
  consentGranted?: boolean;
  requireConsent?: boolean;
  requireHumanApproval?: boolean;
  entitlementAllowed?: boolean;
  customExecutor?: (name: SupportedActionName, params: Record<string, unknown>) => Promise<{
    success: boolean;
    data?: unknown;
    error?: string;
    uncertain?: boolean;
  }>;
  toolContext?: ToolExecutionContext;
}

export interface GovernedActionRecord {
  id: string;
  organizationId: string;
  planId?: string | null;
  correlationId: string;
  actionName: SupportedActionName;
  riskTier: ActionRiskTier;
  idempotencyKey: string;
  inputDigest: string;
  status: 'pending' | 'awaiting_approval' | 'approved' | 'rejected' | 'succeeded' | 'failed' | 'uncertain';
  approvalStatus: ActionApprovalStatus;
  approvedBy?: string | null;
  params: Record<string, unknown>;
  resultSummary?: Record<string, unknown> | null;
  executedAt?: string | null;
  createdAt: string;
}

const STAFF_ONLY_ACTIONS = new Set<SupportedActionName>([
  'lookupCustomer',
  'createTask',
  'updateOrderStatus',
  'triggerWorkflow',
]);

const MUTATING_ACTIONS = new Set<SupportedActionName>([
  'bookAppointment',
  'modifyAppointment',
  'cancelAppointment',
  'updateCustomerProfile',
  'saveCustomerPreference',
  'createLead',
  'createTask',
  'createOrder',
  'updateOrderStatus',
  'sendReply',
  'triggerWorkflow',
]);

const ACTION_PARAM_SCHEMAS: Partial<Record<SupportedActionName, z.ZodType<Record<string, unknown>>>> = {
  checkCalendarAvailability: z.object({ date: z.string().min(4) }).passthrough(),
  bookAppointment: z.object({ date: z.string().min(4) }).passthrough(),
  cancelAppointment: z.object({ appointmentId: z.string().min(1) }).passthrough(),
  createLead: z.object({ name: z.string().trim().min(1) }).passthrough(),
  createTask: z.object({ title: z.string().trim().min(1) }).passthrough(),
  createOrder: z.object({ totalAmount: z.number().nonnegative() }).passthrough(),
  updateOrderStatus: z.object({ orderId: z.string().min(1), status: z.string().min(1) }).passthrough(),
  sendReply: z.object({ conversationId: z.string().min(1), text: z.string().trim().min(1).max(6000) }),
  escalateToHuman: z.object({ reason: z.string().min(1) }).passthrough(),
};

const CORE_TOOL_NAMES = new Set<string>([
  'checkCalendarAvailability',
  'bookAppointment',
  'modifyAppointment',
  'cancelAppointment',
  'lookupCustomer',
  'updateCustomerProfile',
  'getOrderStatus',
  'escalateToHuman',
  'saveCustomerPreference',
  'searchCatalogProducts',
  'compareCatalogProducts',
]);

/**
 * Authoritative Action Registry executing validated, workspace-authorized, permission-checked,
 * consent-aware, approval-gated, idempotent domain actions with full audit records.
 */
export class ActionRegistry {
  private static ledgerByOrg = new Map<string, GovernedActionRecord[]>();

  static clearMemoryForTests(organizationId?: string): void {
    if (organizationId) {
      this.ledgerByOrg.delete(organizationId);
      return;
    }
    this.ledgerByOrg.clear();
  }

  static listActions(organizationId: string): GovernedActionRecord[] {
    return [...(this.ledgerByOrg.get(organizationId) || [])];
  }

  static async listPendingApprovals(organizationId: string): Promise<GovernedActionRecord[]> {
    if (!isSupabaseAdminConfigured) return this.listActions(organizationId).filter(action => action.status === 'awaiting_approval');
    const { data, error } = await supabaseAdmin.from('sxie_action_executions')
      .select('id,plan_id,correlation_id,action_name,risk_tier,idempotency_key,input_digest,status,approval_status,created_at')
      .eq('organization_id', organizationId).eq('status', 'awaiting_approval')
      .gt('approval_expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(50);
    if (error) {
      throw new Error(`Failed to load pending approvals: ${error.message || 'database error'}`);
    }
    if (!Array.isArray(data)) return [];
    return data.map(row => ({
      id: row.id, organizationId, planId: row.plan_id, correlationId: row.correlation_id,
      actionName: row.action_name, riskTier: row.risk_tier, idempotencyKey: row.idempotency_key, inputDigest: row.input_digest,
      status: row.status, approvalStatus: row.approval_status, params: {}, createdAt: row.created_at,
    }));
  }

  static async execute(input: GovernedActionInput): Promise<{
    allowed: boolean;
    deduplicated: boolean;
    record: GovernedActionRecord;
    code?: string;
    error?: string;
  }> {
    const riskTier = ACTION_RISK_TIERS[input.actionName] ?? 'internal_write';
    const durable = isSupabaseAdminConfigured && isValidUuid(input.organizationId) && !input.toolContext?.simulationOnly;
    const needsApproval = Boolean(input.requireHumanApproval) || riskTier === 'financial' || riskTier === 'destructive';
    const inputDigest = durable && needsApproval
      ? actionSnapshotDigest(input.params, input.actionName)
      : computeContentHash(JSON.stringify({ actionName: input.actionName, params: input.params }));
    const orgLedger = this.ledgerByOrg.get(input.organizationId) || [];

    // 1. Strict idempotency deduplication & payload-mismatch guard
    const prior = durable ? undefined : orgLedger.find((r) => r.idempotencyKey === input.idempotencyKey);
    if (prior) {
      if (prior.inputDigest !== inputDigest) {
        return {
          allowed: false,
          deduplicated: false,
          record: prior,
          code: 'IDEMPOTENCY_MISMATCH',
          error: 'Idempotency key was already assigned to a different action payload.',
        };
      }
      return {
        allowed: prior.status === 'succeeded' || prior.status === 'awaiting_approval',
        deduplicated: true,
        record: prior,
      };
    }

    const baseRecord: GovernedActionRecord = {
      id: globalThis.crypto.randomUUID(),
      organizationId: input.organizationId,
      planId: input.planId ?? null,
      correlationId: input.correlationId,
      actionName: input.actionName,
      riskTier,
      idempotencyKey: input.idempotencyKey,
      inputDigest,
      status: 'pending',
      approvalStatus: 'not_required',
      params: input.params,
      createdAt: new Date().toISOString(),
    };

    const failAndRecord = async (code: string, message: string) => {
      baseRecord.status = 'failed';
      baseRecord.resultSummary = { code, error: message };
      orgLedger.push(baseRecord);
      this.ledgerByOrg.set(input.organizationId, orgLedger);
      if (durable) await this.reserveAction(baseRecord).catch(() => null);
      return { allowed: false, deduplicated: false, record: baseRecord, code, error: message };
    };

    // 2. Schema validation
    const liveToolSchema = input.toolContext && !input.toolContext.simulationOnly
      ? TOOL_SCHEMAS[input.actionName as ToolName] : undefined;
    const schema = liveToolSchema ?? ACTION_PARAM_SCHEMAS[input.actionName];
    if (schema) {
      const parsed = schema.safeParse(input.params);
      if (!parsed.success) {
        return failAndRecord('INVALID_ACTION_INPUT', parsed.error.issues[0]?.message || 'Invalid action input.');
      }
    }

    // 3. Session & Role authorization (customer sessions never run staff-only mutations)
    if (input.sessionType === 'customer' && STAFF_ONLY_ACTIONS.has(input.actionName)) {
      return failAndRecord('FORBIDDEN_STAFF_ACTION', `End-customer sessions cannot invoke "${input.actionName}".`);
    }

    // 4. Agent permission allowlist
    if (input.allowedTools && !input.allowedTools.includes(input.actionName)) {
      return failAndRecord('AGENT_PERMISSION_DENIED', `Action "${input.actionName}" is not enabled for this agent.`);
    }

    // 5. Human takeover suppression for conflicting AI mutations
    if (input.humanTakeoverActive && MUTATING_ACTIONS.has(input.actionName)) {
      return failAndRecord('HUMAN_TAKEOVER_ACTIVE', 'Conversation is under human control; autonomous mutation blocked.');
    }

    // 6. Consent & entitlement checks
    if (input.requireConsent && input.consentGranted === false) {
      return failAndRecord('CONSENT_REQUIRED', 'Customer consent is required before performing this action.');
    }
    if (input.entitlementAllowed === false) {
      return failAndRecord('ENTITLEMENT_EXCEEDED', 'Workspace entitlement or usage limit exceeded.');
    }

    // 7. Approval gate for high-risk or approval-required operations
    if (needsApproval) {
      baseRecord.status = 'awaiting_approval';
      baseRecord.approvalStatus = 'pending';
      baseRecord.resultSummary = { message: `Pending administrator approval (${riskTier}).` };
    }

    if (durable) {
      try {
        const approval = needsApproval ? this.buildApproval(baseRecord, input) : undefined;
        const previous = await this.reserveAction(baseRecord, approval, isValidUuid(input.actorUserId) ? input.actorUserId : undefined);
        if (previous) {
          if (previous.inputDigest !== inputDigest) {
            return {
              allowed: false, deduplicated: false, record: { ...baseRecord, status: 'failed' },
              code: 'IDEMPOTENCY_MISMATCH', error: 'Idempotency key was already assigned to a different action payload.',
            };
          }
          return {
            allowed: previous.status === 'succeeded' || previous.status === 'awaiting_approval',
            deduplicated: true,
            record: previous,
          };
        }
      } catch {
        return {
          allowed: false, deduplicated: false, record: { ...baseRecord, status: 'uncertain' },
          code: 'ACTION_LEDGER_UNAVAILABLE', error: 'Could not confirm a durable execution reservation.',
        };
      }
    }
    const current = this.ledgerByOrg.get(input.organizationId) ?? orgLedger;
    current.push(durable && needsApproval ? { ...baseRecord, params: {} } : baseRecord);
    this.ledgerByOrg.set(input.organizationId, current);
    if (needsApproval) return { allowed: true, deduplicated: false, record: durable ? { ...baseRecord, params: {} } : baseRecord };
    return this.runActionInvocation(baseRecord, input, durable);
  }

  static async reviewPendingAction(input: {
    organizationId: string;
    actionId: string;
    planId?: string;
    reviewerUserId: string;
    decision: 'approved' | 'rejected';
    customExecutor?: GovernedActionInput['customExecutor'];
    toolContext?: ToolExecutionContext;
  }): Promise<GovernedActionRecord | null> {
    const durable = isSupabaseAdminConfigured && isValidUuid(input.organizationId) && !input.toolContext?.simulationOnly;
    if (durable) return this.reviewDurableAction(input);

    const ledger = this.ledgerByOrg.get(input.organizationId) || [];
    const record = ledger.find((r) => r.id === input.actionId && r.organizationId === input.organizationId);
    if (!record || record.status !== 'awaiting_approval' || (input.planId && record.planId !== input.planId)) return null;

    record.approvedBy = input.reviewerUserId;
    if (input.decision === 'rejected') {
      record.status = 'rejected';
      record.approvalStatus = 'rejected';
      record.resultSummary = { message: 'Rejected by workspace administrator.' };
      return record;
    }

    record.approvalStatus = 'approved';
    record.status = 'approved';
    const res = await this.runActionInvocation(record, {
      organizationId: record.organizationId,
      actorUserId: input.reviewerUserId,
      actionName: record.actionName,
      params: record.params,
      customExecutor: input.customExecutor,
      toolContext: input.toolContext,
    }, durable);
    return res.record;
  }

  private static buildApproval(record: GovernedActionRecord, input: GovernedActionInput) {
    const schema = TOOL_SCHEMAS[input.actionName as ToolName] ?? ACTION_PARAM_SCHEMAS[input.actionName];
    const params = schema?.parse(input.params) ?? input.params;
    return {
      approval_payload: sealApprovalSnapshot({
        version: 1, organizationId: input.organizationId, actionId: record.id,
        actionName: input.actionName, requestedBy: input.actorUserId, planId: input.planId ?? null,
        agentId: input.agentId ?? null, sessionType: input.sessionType,
        allowedTools: input.allowedTools, requiresConsent: Boolean(input.requireConsent),
        params: params as Record<string, unknown>, conversationId: input.toolContext?.conversationId,
        leadId: input.toolContext?.leadId, bookingTimezone: input.toolContext?.bookingTimezone,
      }),
      requested_by: input.actorUserId,
      approval_expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    };
  }

  private static async reviewDurableAction(input: Parameters<typeof ActionRegistry.reviewPendingAction>[0]) {
    const { organizationId, actionId, reviewerUserId, decision } = input;
    const { data: row, error } = await supabaseAdmin.from('sxie_action_executions')
      .select('id,plan_id,action_name,approval_payload,approval_expires_at,requested_by,risk_tier,idempotency_key,input_digest,correlation_id,created_at')
      .eq('organization_id', organizationId).eq('id', actionId).eq('status', 'awaiting_approval').maybeSingle();
    if (error || !row || (input.planId && row.plan_id !== input.planId)) return null;
    const record: GovernedActionRecord = {
      id: row.id, organizationId, planId: row.plan_id, actionName: row.action_name,
      riskTier: row.risk_tier, correlationId: row.correlation_id, idempotencyKey: row.idempotency_key,
      inputDigest: row.input_digest, status: decision, approvalStatus: decision,
      approvedBy: reviewerUserId, params: {}, createdAt: row.created_at,
    };
    let context: ToolExecutionContext | undefined;
    if (decision === 'approved') {
      const snapshot = unsealApprovalSnapshot(row.approval_payload);
      if (!snapshot || snapshot.organizationId !== organizationId || snapshot.actionId !== actionId
        || snapshot.actionName !== row.action_name || snapshot.requestedBy !== row.requested_by
        || snapshot.planId !== row.plan_id || Date.parse(row.approval_expires_at ?? '') <= Date.now()
        || (ACTION_RISK_TIERS[snapshot.actionName] ?? 'internal_write') !== row.risk_tier
        || (snapshot.sessionType === 'customer' && STAFF_ONLY_ACTIONS.has(record.actionName))
        || (record.actionName === 'sendReply' && !isValidUuid(snapshot.conversationId))
        || (!CORE_TOOL_NAMES.has(record.actionName) && record.actionName !== 'sendReply' && !input.customExecutor)) return null;
      const schema = TOOL_SCHEMAS[record.actionName as ToolName] ?? ACTION_PARAM_SCHEMAS[record.actionName];
      const validation = schema?.safeParse(snapshot.params);
      if (!validation?.success) return null;
      try {
        context = (await revalidateApprovalSnapshot(snapshot)) ?? undefined;
      } catch {
        return null;
      }
      if (!context) return null;
      if (record.actionName === 'sendReply' && (!context.conversationId || snapshot.params.conversationId !== context.conversationId)) return null;
      record.params = validation.data as Record<string, unknown>;
    }
    const { data: claimed, error: claimError } = await supabaseAdmin.rpc('sxie_claim_action_approval', {
      p_org: organizationId, p_action: actionId, p_plan: row.plan_id,
      p_reviewer: reviewerUserId, p_decision: decision, p_expected_payload: row.approval_payload,
    });
    if (claimError || claimed !== true) return null;
    if (decision === 'rejected') {
      const cached = this.ledgerByOrg.get(organizationId)?.find(item => item.id === actionId);
      if (cached) Object.assign(cached, record);
      return record;
    }
    const result = await this.runActionInvocation(record, {
      organizationId, actorUserId: row.requested_by, actionName: record.actionName, params: record.params,
      customExecutor: input.customExecutor, toolContext: context,
    }, true);
    const cached = this.ledgerByOrg.get(organizationId)?.find(item => item.id === actionId);
    if (cached) Object.assign(cached, result.record, { params: {} });
    return { ...result.record, params: {} };
  }

  private static async runActionInvocation(
    record: GovernedActionRecord,
    input: Pick<GovernedActionInput, 'actionName' | 'params' | 'customExecutor' | 'toolContext' | 'organizationId' | 'actorUserId'>,
    durable: boolean,
  ) {
    if (durable && !input.customExecutor && record.actionName === 'createTask' && record.idempotencyKey.startsWith('outbox:')) {
      let allowed = false;
      try {
        const { data, error } = await supabaseAdmin.rpc('sxie_complete_workflow_followup', {
          p_org: record.organizationId, p_action: record.id, p_actor: input.actorUserId, p_title: input.params.title,
        });
        allowed = data === true && !error;
      } catch {
        // A transport failure may follow a committed task and receipt.
      }
      record.status = allowed ? 'succeeded' : 'uncertain';
      record.resultSummary = allowed ? { ok: true, data: { taskId: record.id } }
        : { error: 'The workflow task receipt could not be confirmed.' };
      return { allowed, deduplicated: false, record, error: allowed ? undefined : String(record.resultSummary.error) };
    }
    try {
      let outcome: { success: boolean; data?: unknown; error?: string; uncertain?: boolean };
      if (input.customExecutor) {
        outcome = await input.customExecutor(input.actionName, input.params);
      } else if (durable && record.status === 'approved' && record.actionName === 'sendReply' && input.toolContext?.conversationId) {
        const posted = await InboxService.postMessage({
          organizationId: record.organizationId, userId: input.actorUserId,
          conversationId: input.toolContext.conversationId, content: String(record.params.text),
          role: 'human', durableOperationId: record.id,
        });
        outcome = {
          success: posted.delivery?.success === true,
          uncertain: posted.delivery?.attempted === true && !posted.delivery.success,
          data: { messageId: posted.message.id, providerReference: posted.delivery?.externalMessageId },
          error: 'Confirmed delivery receipt unavailable.',
        };
      } else if (CORE_TOOL_NAMES.has(input.actionName) && input.toolContext) {
        const res = await ToolExecutor.executeTool(
          input.actionName as ToolName,
          input.params,
          input.toolContext
        );
        const external = durable && (record.riskTier === 'external_comm' || record.riskTier === 'booking_mutation');
        outcome = { success: res.success, data: res.data, error: res.error,
          uncertain: external && !res.success && !res.conflict &&
            (!res.errorCode || res.errorCode === 'BOOKING_UNAVAILABLE') };
      } else {
        outcome = {
          success: true,
          data: { actionName: input.actionName, recorded: true },
        };
      }

      if (outcome.uncertain) {
        record.status = 'uncertain';
        record.resultSummary = { uncertain: true, error: outcome.error || 'External provider outcome uncertain.' };
      } else if (!outcome.success) {
        record.status = 'failed';
        record.resultSummary = { error: outcome.error || 'Action execution failed.' };
      } else {
        record.status = 'succeeded';
        record.executedAt = new Date().toISOString();
        record.resultSummary = { ok: true, data: outcome.data ?? null };
      }
    } catch (err) {
      const ambiguous = durable && ['external_comm', 'booking_mutation', 'financial'].includes(record.riskTier);
      record.status = ambiguous ? 'uncertain' : 'failed';
      record.resultSummary = { error: ambiguous ? 'External receipt could not be confirmed.'
        : err instanceof Error ? err.message : 'Action invocation error' };
    }

    if (durable) {
      try {
        const { data, error } = await supabaseAdmin.from('sxie_action_executions')
          .update({
            status: record.status,
            result_summary: record.resultSummary ?? null,
            executed_at: record.executedAt ?? null,
          })
          .eq('id', record.id).eq('organization_id', record.organizationId)
          .in('status', ['pending', 'approved']).select('id').maybeSingle();
        if (error || !data) throw new Error('Action completion could not be recorded');
      } catch {
        record.status = 'uncertain';
        record.resultSummary = { error: 'Action was dispatched. Its final receipt could not be confirmed.' };
      }
    }

    return {
      allowed: record.status === 'succeeded',
      deduplicated: false,
      record,
      error: record.status === 'succeeded' ? undefined : String(record.resultSummary?.error || 'Action failed'),
    };
  }

  private static async reserveAction(
    record: GovernedActionRecord,
    approval?: ReturnType<typeof ActionRegistry.buildApproval>,
    requestedBy?: string,
  ): Promise<GovernedActionRecord | null> {
      const { data, error } = await supabaseAdmin.from('sxie_action_executions').upsert(
        {
          id: record.id,
          organization_id: record.organizationId,
          plan_id: record.planId ?? null,
          correlation_id: record.correlationId,
          action_name: record.actionName,
          risk_tier: record.riskTier,
          idempotency_key: record.idempotencyKey,
          input_digest: record.inputDigest,
          status: record.status,
          approval_status: record.approvalStatus,
          approved_by: record.approvedBy ?? null,
          result_summary: record.resultSummary ?? null,
          executed_at: record.executedAt ?? null,
          created_at: record.createdAt,
          ...(requestedBy ? { requested_by: requestedBy } : {}),
          ...(approval ?? {}),
          ...(record.status === 'pending' ? {
            dispatch_started_at: record.createdAt,
            reconciliation_due_at: new Date(Date.parse(record.createdAt) + 15 * 60 * 1000).toISOString(),
          } : {}),
        },
        { onConflict: 'organization_id,idempotency_key', ignoreDuplicates: true }
      ).select('id').maybeSingle();
      if (error) throw error;
      if (data) return null;
      const previous = await supabaseAdmin.from('sxie_action_executions')
        .select('id,input_digest,status,approval_status,result_summary,executed_at,created_at')
        .eq('organization_id', record.organizationId).eq('idempotency_key', record.idempotencyKey).single();
      if (previous.error || !previous.data) throw previous.error ?? new Error('Action reservation missing');
      const row = previous.data;
      return {
        ...record, id: row.id, inputDigest: row.input_digest, status: row.status,
        approvalStatus: row.approval_status, resultSummary: row.result_summary,
        executedAt: row.executed_at, createdAt: row.created_at,
      };
  }
}

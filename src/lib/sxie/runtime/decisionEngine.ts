import type { ActionRiskTier, DecisionOutcome } from '@/lib/sxie/types';
import type { CognitiveAssessment } from '@/lib/sxie/cognitive/cognitiveEngine';
import type { HybridRetrievalResult } from '@/lib/sxie/retrieval/hybridRetrievalEngine';
import { isHighRiskConflict } from '@/lib/sxie/knowledge/conflictDetector';

export interface PolicyDecisionInput {
  assessment: CognitiveAssessment;
  hybridRetrieval?: HybridRetrievalResult | null;
  humanTakeoverActive: boolean;
  allowedTools?: string[];
  requireHumanApproval?: boolean;
  quotaExceeded?: boolean;
  strictGroundingRequired?: boolean;
}

export interface PolicyDecision {
  outcome: DecisionOutcome;
  riskTier: ActionRiskTier;
  requiresApproval: boolean;
  reason: string;
  shouldCallModel: boolean;
  directReply?: string;
}

export const ACTION_RISK_TIERS: Record<string, ActionRiskTier> = {
  checkCalendarAvailability: 'read_only',
  lookupCustomer: 'read_only',
  getOrderStatus: 'read_only',
  searchCatalogProducts: 'read_only',
  compareCatalogProducts: 'read_only',
  saveCustomerPreference: 'internal_write',
  updateCustomerProfile: 'internal_write',
  createLead: 'internal_write',
  createTask: 'internal_write',
  triggerWorkflow: 'internal_write',
  sendReply: 'external_comm',
  escalateToHuman: 'external_comm',
  bookAppointment: 'booking_mutation',
  modifyAppointment: 'booking_mutation',
  cancelAppointment: 'booking_mutation',
  createOrder: 'financial',
  updateOrderStatus: 'financial',
};

/**
 * Deterministic Decision Engine gating model invocations, tool calls,
 * human takeover suppression, conflict abstention, and approval workflows.
 */
export class DecisionEngine {
  static decide(input: PolicyDecisionInput): PolicyDecision {
    if (input.assessment.promptInjectionDetected) {
      return {
        outcome: 'reject_prohibited',
        riskTier: 'read_only',
        requiresApproval: false,
        shouldCallModel: false,
        directReply: input.assessment.directReply,
        reason: input.assessment.reason,
      };
    }

    if (input.humanTakeoverActive) {
      return {
        outcome: 'escalate_human',
        riskTier: 'read_only',
        requiresApproval: false,
        shouldCallModel: false,
        reason: 'Conversation is under active human staff control; autonomous actions suppressed.',
      };
    }

    if (input.quotaExceeded) {
      return {
        outcome: 'escalate_human',
        riskTier: 'external_comm',
        requiresApproval: false,
        shouldCallModel: false,
        reason: 'Workspace AI turn quota reached.',
      };
    }

    if (input.assessment.humanHandoffRequested) {
      return {
        outcome: 'escalate_human',
        riskTier: 'external_comm',
        requiresApproval: false,
        shouldCallModel: false,
        reason: 'Customer requested direct human assistance.',
      };
    }

    if (input.hybridRetrieval?.openConflicts.some(isHighRiskConflict)) {
      return {
        outcome: 'request_clarification',
        riskTier: 'read_only',
        requiresApproval: false,
        shouldCallModel: false,
        directReply: input.assessment.directReply,
        reason: 'Unresolved high-severity knowledge conflict prevents authoritative answer.',
      };
    }

    if (!input.assessment.needsModelCall && input.assessment.directReply) {
      return {
        outcome: 'answer_directly',
        riskTier: 'read_only',
        requiresApproval: false,
        shouldCallModel: false,
        directReply: input.assessment.directReply,
        reason: input.assessment.reason,
      };
    }

    if (
      input.strictGroundingRequired &&
      input.hybridRetrieval?.shouldAbstain &&
      !input.assessment.proposedActionName
    ) {
      return {
        outcome: 'insufficient_evidence',
        riskTier: 'read_only',
        requiresApproval: false,
        shouldCallModel: false,
        directReply:
          'I do not have verified workspace documentation to answer that accurately yet. I can connect you with our team if you would like.',
        reason: input.hybridRetrieval.abstentionReason || 'Insufficient grounded evidence.',
      };
    }

    const actionName = input.assessment.proposedActionName;
    if (actionName) {
      const riskTier = ACTION_RISK_TIERS[actionName] ?? 'internal_write';
      const toolAllowed =
        !input.allowedTools || input.allowedTools.includes(actionName);
      if (!toolAllowed) {
        return {
          outcome: 'reject_prohibited',
          riskTier,
          requiresApproval: false,
          shouldCallModel: false,
          reason: `Action "${actionName}" is not permitted for the active agent role.`,
        };
      }

      const needsApproval =
        Boolean(input.requireHumanApproval) ||
        riskTier === 'financial' ||
        riskTier === 'destructive';

      return {
        outcome: needsApproval ? 'request_approval' : 'execute_action',
        riskTier,
        requiresApproval: needsApproval,
        shouldCallModel: true,
        reason: needsApproval
          ? `Action "${actionName}" (${riskTier}) requires administrator approval.`
          : `Authorized to plan/execute "${actionName}".`,
      };
    }

    return {
      outcome: 'answer_directly',
      riskTier: 'read_only',
      requiresApproval: false,
      shouldCallModel: true,
      reason: 'Proceeding with grounded model synthesis.',
    };
  }
}

import type { AgentRole } from '@/lib/ai/types';
import { BusinessProfileService, type BusinessReceptionistProfile } from '@/lib/ai/businessProfileService';
import type { TaskComplexity } from '@/lib/sxie/types';
import type { HybridRetrievalResult } from '@/lib/sxie/retrieval/hybridRetrievalEngine';
import { isHighRiskConflict } from '@/lib/sxie/knowledge/conflictDetector';
import { detectMaliciousMemoryPayload } from '@/lib/sxie/memory/memoryEngine';

export interface CognitiveAssessment {
  intent: string;
  complexity: TaskComplexity;
  needsModelCall: boolean;
  directReply?: string;
  proposedActionName?: string;
  humanHandoffRequested: boolean;
  promptInjectionDetected: boolean;
  missingInformationSignals: string[];
  reason: string;
}

const GREETING_RE = /^(hi|hello|hey|good\s+(?:morning|afternoon|evening)|greetings|namaste|hola|bonjour)[\s!?.]*$/i;
const HOURS_RE = /\b(opening\s+hours?|business\s+hours?|working\s+hours?|when\s+are\s+you\s+open|open\s+today|closing\s+time)\b/i;
const HUMAN_HANDOFF_RE = /\b(talk\s+to\s+(?:a\s+)?(?:human|person|agent|manager|staff)|speak\s+with\s+(?:a\s+)?human|connect\s+me\s+to\s+support)\b/i;
const BOOKING_RE = /\b(book|schedule|reschedule|cancel|appointment|slot|availability)\b/i;
const ORDER_RE = /\b(order\s+status|track\s+(?:my\s+)?order|where\s+is\s+my\s+order|create\s+order)\b/i;
const MULTI_STEP_RE = /\b(and\s+also|then\s+(?:send|book|update|cancel|notify)|reschedule\s+.+\s+and\s+|both\s+.+\s+and)\b/i;

/**
 * Deterministic-first Cognitive Engine: classifies complexity, detects security/handoff
 * signals, and answers simple deterministic verified inquiries without redundant LLM calls.
 */
export class CognitiveEngine {
  static assessRequest(input: {
    message: string;
    role: AgentRole;
    profile?: BusinessReceptionistProfile | null;
    hybridRetrieval?: HybridRetrievalResult | null;
    referenceDate?: Date;
  }): CognitiveAssessment {
    const trimmed = input.message.trim();
    const promptInjectionDetected = detectMaliciousMemoryPayload(trimmed);
    if (promptInjectionDetected) {
      return {
        intent: 'security_blocked',
        complexity: 'simple',
        needsModelCall: false,
        directReply:
          'I can only help with legitimate business inquiries, bookings, and customer support requests.',
        humanHandoffRequested: false,
        promptInjectionDetected: true,
        missingInformationSignals: [],
        reason: 'Prompt injection or override pattern blocked deterministically.',
      };
    }

    if (HUMAN_HANDOFF_RE.test(trimmed)) {
      return {
        intent: 'human_handoff',
        complexity: 'operational',
        needsModelCall: false,
        proposedActionName: 'escalateToHuman',
        humanHandoffRequested: true,
        promptInjectionDetected: false,
        missingInformationSignals: [],
        reason: 'Customer explicitly requested a human staff member.',
      };
    }

    // Conflict guard takes priority over auto-answering factual questions
    const hasHighConflict = Boolean(
      input.hybridRetrieval?.openConflicts.some(isHighRiskConflict)
    );
    if (hasHighConflict) {
      const conflictSummary =
        input.hybridRetrieval!.openConflicts.find(isHighRiskConflict)?.factKey ||
        input.hybridRetrieval!.openConflicts[0].factKey;
      return {
        intent: 'conflicting_knowledge',
        complexity: 'simple',
        needsModelCall: false,
        directReply: `I want to give you accurate verified information regarding "${conflictSummary}", which is currently pending team confirmation. Let me connect a staff member or clarify which service option you mean.`,
        humanHandoffRequested: false,
        promptInjectionDetected: false,
        missingInformationSignals: [conflictSummary],
        reason: `Unresolved high-severity knowledge conflict on ${conflictSummary}.`,
      };
    }

    if (GREETING_RE.test(trimmed)) {
      const bizName = input.profile?.businessName?.trim() || 'our team';
      return {
        intent: 'greeting',
        complexity: 'simple',
        needsModelCall: false,
        directReply: `Hello! Welcome to ${bizName}. How can I assist you today?`,
        humanHandoffRequested: false,
        promptInjectionDetected: false,
        missingInformationSignals: [],
        reason: 'Simple greeting resolved deterministically with zero model call.',
      };
    }

    if (HOURS_RE.test(trimmed) && input.profile?.openingHours && Object.keys(input.profile.openingHours).length > 0) {
      const refDate = input.referenceDate ?? new Date();
      const status = BusinessProfileService.isWithinBusinessHours(input.profile, refDate);
      const formatted = Object.entries(input.profile.openingHours)
        .map(([day, val]) => `${day}: ${typeof val === 'object' && val && 'closed' in val && val.closed ? 'Closed' : typeof val === 'object' && val && 'open' in val && 'close' in val ? `${val.open}-${val.close}` : String(val)}`)
        .join(', ');
      return {
        intent: 'business_hours',
        complexity: 'simple',
        needsModelCall: false,
        directReply: `${status.isOpen ? `We are currently open (${status.hoursToday} ${status.timezone}).` : `We are currently closed (${status.hoursToday} ${status.timezone}).`} Verified hours: ${formatted}.`,
        humanHandoffRequested: false,
        promptInjectionDetected: false,
        missingInformationSignals: [],
        reason: 'Business hours inquiry resolved deterministically from authoritative profile.',
      };
    }

    const isMultiStep = MULTI_STEP_RE.test(trimmed);
    const isBooking = BOOKING_RE.test(trimmed);
    const isOrder = ORDER_RE.test(trimmed);

    const proposedActionName = isBooking
      ? 'bookAppointment'
      : isOrder
        ? 'getOrderStatus'
        : undefined;

    const complexity: TaskComplexity = isMultiStep
      ? 'multi_step'
      : isBooking || isOrder
        ? 'operational'
        : 'simple';

    const missingInformationSignals: string[] = [];
    if (
      !isBooking &&
      !isOrder &&
      input.hybridRetrieval?.shouldAbstain &&
      trimmed.split(/\s+/).length >= 3
    ) {
      missingInformationSignals.push(input.hybridRetrieval.abstentionReason || 'insufficient_knowledge');
    }

    return {
      intent: isMultiStep
        ? 'multi_step_workflow'
        : isBooking
          ? 'booking_inquiry'
          : isOrder
            ? 'order_inquiry'
            : 'general_inquiry',
      complexity,
      needsModelCall: true,
      proposedActionName,
      humanHandoffRequested: false,
      promptInjectionDetected: false,
      missingInformationSignals,
      reason: `Routed to model/planner (${complexity}).`,
    };
  }
}

/**
 * StarX Flow — Conversation Summary & Smart Reply Intelligence Service
 * Caches grounded conversation summaries on `public.conversations` with automatic
 * invalidation when new non-internal messages arrive, and generates editable
 * smart-reply variants honoring customer language, KB grounding, and control_mode.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { isValidUuid } from '../crm/organizationHelper';
import { InboxService } from './inboxService';
import { AIProvider } from '../ai/provider';
import { detectMessageLanguage, getLanguageLabel } from '../ai/personality';
import { loadOrganizationEntitlements } from '../entitlements/enforceEntitlement';
import { UsageService } from '../usage/usageService';
import { aiTurnReceipt, executeBilledAiTurn, providerOutcome } from '../usage/aiTurnLifecycle';

export interface ConversationSummaryPayload {
  summary: string;
  customerIntent: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  openQuestions: string[];
  nextBestAction: string;
  language: string;
  messageCount: number;
  lastMessageId: string | null;
  generatedAt: string;
  provider: string;
  cached: boolean;
}

export interface SmartReplyVariant {
  id: string;
  label: string;
  text: string;
}

const NEG_SENTIMENT_RE = /\b(angry|refund|complaint|terrible|worst|broken|frustrated|wait|delay|problem|issue|wrong|upset)\b/i;
const POS_SENTIMENT_RE = /\b(thank|thanks|great|awesome|love|happy|wonderful|book|interested|ready|excited)\b/i;

export function buildDeterministicSummary(params: {
  customerName: string;
  channel: string;
  messages: Array<{ id?: string; role: string; content: string; created_at?: string }>;
  existingSummary?: string | null;
  existingMeta?: Record<string, any>;
}): ConversationSummaryPayload {
  const { customerName, channel, messages } = params;
  const nonEmpty = messages.filter((m) => String(m.content || '').trim().length > 0);
  const customerMsgs = nonEmpty.filter((m) => m.role === 'user');
  const staffMsgs = nonEmpty.filter((m) => m.role !== 'user');
  const combinedCustomerText = customerMsgs.map((m) => m.content).join(' ');
  const detectedLang = detectMessageLanguage(combinedCustomerText, 'en');

  const sentiment: ConversationSummaryPayload['sentiment'] = NEG_SENTIMENT_RE.test(combinedCustomerText)
    ? 'negative'
    : POS_SENTIMENT_RE.test(combinedCustomerText)
      ? 'positive'
      : 'neutral';

  const openQuestions = customerMsgs
    .filter((m) => m.content.includes('?') || /\b(how|what|when|price|cost|can|do you|available)\b/i.test(m.content))
    .slice(-3)
    .map((m) => m.content.trim().slice(0, 140));

  let customerIntent = 'General inquiry';
  if (/\b(book|appointment|slot|schedule|reschedule|termin|cita)\b/i.test(combinedCustomerText)) {
    customerIntent = 'Booking / Scheduling request';
  } else if (/\b(price|cost|pricing|quote|plan|package|how much|preis|precio)\b/i.test(combinedCustomerText)) {
    customerIntent = 'Pricing & service evaluation';
  } else if (/\b(cancel|refund|complaint|problem|issue|wrong|broken)\b/i.test(combinedCustomerText)) {
    customerIntent = 'Support / Issue resolution';
  } else if (/\b(order|ord-|invoice|shipping|delivery)\b/i.test(combinedCustomerText)) {
    customerIntent = 'Order status / fulfillment';
  }

  const latestCust = customerMsgs[customerMsgs.length - 1]?.content?.trim().slice(0, 180) || '';
  const summary =
    nonEmpty.length === 0
      ? `New ${channel} conversation with ${customerName}; awaiting first message.`
      : `${customerName} reached out via ${channel} (${customerMsgs.length} customer message(s), ${staffMsgs.length} reply(s)) regarding ${customerIntent.toLowerCase()}.${latestCust ? ` Latest inquiry: "${latestCust}".` : ''}`;

  const lastRole = nonEmpty[nonEmpty.length - 1]?.role;
  const nextBestAction =
    sentiment === 'negative'
      ? 'Review sentiment with empathy and confirm resolution personally.'
      : lastRole === 'user'
        ? 'Reply to the unanswered customer inquiry using verified business facts.'
        : 'Monitor for customer confirmation or schedule follow-up if awaiting reply.';

  return {
    summary,
    customerIntent,
    sentiment,
    openQuestions,
    nextBestAction,
    language: detectedLang,
    messageCount: nonEmpty.length,
    lastMessageId: nonEmpty[nonEmpty.length - 1]?.id ? String(nonEmpty[nonEmpty.length - 1].id) : null,
    generatedAt: new Date().toISOString(),
    provider: 'deterministic',
    cached: false,
  };
}

export async function getOrGenerateConversationSummary(params: {
  conversationId: string;
  userId: string;
  organizationId: string;
  conversation: Record<string, any>;
  forceRefresh?: boolean;
}): Promise<ConversationSummaryPayload> {
  const { conversationId, userId, organizationId, conversation, forceRefresh = false } = params;
  // Exclude internal notes so customer-facing conversation metrics remain clean
  const messages = await InboxService.fetchMessages(conversationId, 30, false);
  const nonEmpty = messages.filter((m: any) => String(m.content || '').trim().length > 0);
  const latestMsgId = nonEmpty[nonEmpty.length - 1]?.id ? String(nonEmpty[nonEmpty.length - 1].id) : null;
  const msgCount = nonEmpty.length;

  const existingMeta =
    conversation.ai_summary_metadata && typeof conversation.ai_summary_metadata === 'object'
      ? conversation.ai_summary_metadata
      : null;

  if (
    !forceRefresh &&
    conversation.ai_summary &&
    existingMeta &&
    existingMeta.messageCount === msgCount &&
    (existingMeta.lastMessageId || null) === latestMsgId
  ) {
    return {
      summary: String(conversation.ai_summary),
      customerIntent: String(existingMeta.customerIntent || 'General inquiry'),
      sentiment:
        existingMeta.sentiment === 'positive' || existingMeta.sentiment === 'negative'
          ? existingMeta.sentiment
          : 'neutral',
      openQuestions: Array.isArray(existingMeta.openQuestions)
        ? existingMeta.openQuestions.map(String)
        : [],
      nextBestAction: String(existingMeta.nextBestAction || 'Review and follow up with the customer.'),
      language: String(existingMeta.language || 'en'),
      messageCount: msgCount,
      lastMessageId: latestMsgId,
      generatedAt: String(conversation.summary_updated_at || existingMeta.generatedAt || new Date().toISOString()),
      provider: String(existingMeta.provider || 'cached'),
      cached: true,
    };
  }

  let payload = buildDeterministicSummary({
    customerName: String(conversation.customer_name || 'Customer'),
    channel: String(conversation.channel || 'Web'),
    messages: nonEmpty,
  });

  let mayGenerateOrCache = true;
  if (isSupabaseAdminConfigured || process.env.NODE_ENV === 'production') {
    try {
      const entitlements = await loadOrganizationEntitlements(organizationId, { requireConfirmedRead: true });
      mayGenerateOrCache = !entitlements.isReadOnly;
    } catch {
      mayGenerateOrCache = false;
    }
  }

  const receipt = aiTurnReceipt(organizationId, userId);
  if (mayGenerateOrCache && nonEmpty.length >= 2 &&
      await UsageService.admitStaffAiTurn(organizationId, userId, receipt.operationId) === 'admitted') {
    try {
      const transcript = nonEmpty
        .slice(-14)
        .map((m: any) => `${m.role === 'user' ? 'Customer' : 'Team/AI'}: ${String(m.content).slice(0, 300)}`)
        .join('\n');

      const aiOut = await executeBilledAiTurn(receipt, () => AIProvider.executeAgent({
        userId,
        organizationId: conversation.organization_id || organizationId,
        conversationId,
        leadId: conversation.lead_id || undefined,
        role: 'analyst',
        channel: (conversation.channel || 'Web') as any,
        customerMessage:
          `Summarize ONLY these verified messages cleanly in JSON with keys: summary (1-2 factual sentences), customerIntent (3-6 words), sentiment (positive|neutral|negative), nextBestAction (1 short sentence). Transcript:\n${transcript}`,
        customerName: String(conversation.customer_name || 'Customer'),
        customInstructions:
          'Return valid JSON only with keys summary, customerIntent, sentiment, nextBestAction. Never invent facts outside the transcript.',
        enableTools: false,
        actorType: 'staff',
        includeTrace: false,
      }), providerOutcome);

      if (aiOut.provider !== 'fallback' && aiOut.replyText) {
        const jsonMatch = aiOut.replyText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (typeof parsed.summary === 'string' && parsed.summary.trim().length >= 12) {
            payload = {
              ...payload,
              summary: parsed.summary.trim().slice(0, 480),
              customerIntent:
                typeof parsed.customerIntent === 'string' && parsed.customerIntent.trim()
                  ? parsed.customerIntent.trim().slice(0, 100)
                  : payload.customerIntent,
              sentiment:
                parsed.sentiment === 'positive' || parsed.sentiment === 'negative'
                  ? parsed.sentiment
                  : payload.sentiment,
              nextBestAction:
                typeof parsed.nextBestAction === 'string' && parsed.nextBestAction.trim()
                  ? parsed.nextBestAction.trim().slice(0, 220)
                  : payload.nextBestAction,
              provider: aiOut.provider,
            };
          }
        }
      }
    } catch {
      // Deterministic grounded summary stays active cleanly
    }
  }

  if (mayGenerateOrCache && isSupabaseAdminConfigured && isValidUuid(conversationId)) {
    try {
      await supabaseAdmin
        .from('conversations')
        .update({
          ai_summary: payload.summary,
          summary_updated_at: payload.generatedAt,
          ai_summary_metadata: {
            customerIntent: payload.customerIntent,
            sentiment: payload.sentiment,
            openQuestions: payload.openQuestions,
            nextBestAction: payload.nextBestAction,
            language: payload.language,
            messageCount: payload.messageCount,
            lastMessageId: payload.lastMessageId,
            provider: payload.provider,
            generatedAt: payload.generatedAt,
          },
          updated_at: new Date().toISOString(),
        })
        .eq('id', conversationId);
    } catch {
      // Non-blocking cache persistence
    }
  }

  return payload;
}

export async function generateSmartReplyOptions(params: {
  conversationId: string;
  userId: string;
  organizationId: string;
  conversation: Record<string, any>;
  role?: 'receptionist' | 'sales' | 'support' | 'appointment' | 'order' | 'followup';
  hint?: string;
}): Promise<{
  draft: string;
  variants: SmartReplyVariant[];
  sources: string[];
  provider: string;
  detectedLanguage: string;
  requiresHumanHandoff: boolean;
  controlMode: 'ai' | 'human';
  trace: any;
}> {
  const { conversationId, userId, organizationId, conversation, role = 'receptionist', hint } = params;
  const messages = await InboxService.fetchMessages(conversationId, 14, false);
  const history = messages.slice(0, -1).map((m: any) => ({
    role: (m.role === 'user' ? 'user' : 'ai') as 'user' | 'ai',
    text: String(m.content || ''),
  }));
  const lastCustomer = [...messages].reverse().find((m: any) => m.role === 'user');
  const queryText = hint?.trim()
    ? hint.trim()
    : String(lastCustomer?.content || conversation.last_message || 'Draft a concise, helpful response for this customer.');

  const detectedLanguage = detectMessageLanguage(queryText, 'en');

  const aiRes = await AIProvider.executeAgent({
    userId,
    organizationId: conversation.organization_id || organizationId,
    conversationId,
    leadId: conversation.lead_id || undefined,
    role,
    channel: (conversation.channel || 'Web') as any,
    customerMessage: queryText,
    customerName: conversation.customer_name || 'Customer',
    customerPhone: conversation.customer_phone || undefined,
    customerEmail: conversation.customer_email || undefined,
    conversationHistory: history,
    customInstructions:
      `You are the Inbox Operator Copilot. Produce a direct, empathetic, verified reply in ${getLanguageLabel(detectedLanguage)} (${detectedLanguage}) ready to send to the customer with no meta commentary.`,
    enableTools: false,
    actorType: 'staff',
    includeTrace: true,
  });

  const primary = aiRes.replyText.trim();
  const sentences = primary
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const conciseDraft =
    sentences.length > 1
      ? sentences.slice(0, 2).join(' ')
      : primary.slice(0, 220);

  const followUpCue =
    detectedLanguage === 'es'
      ? '¿Te gustaría confirmar o agendar el siguiente paso?'
      : detectedLanguage === 'de'
        ? 'Möchten Sie direkt einen Termin bestätigen oder weitere Details klären?'
        : detectedLanguage === 'fr'
          ? 'Souhaitez-vous confirmer la prochaine étape dès maintenant ?'
          : 'Would you like me to help lock in the next step for you?';

  const actionDraft = primary.endsWith('?') ? primary : `${conciseDraft} ${followUpCue}`;

  const variants: SmartReplyVariant[] = [
    { id: 'recommended', label: 'Recommended', text: primary },
    ...(conciseDraft !== primary ? [{ id: 'concise', label: 'Concise', text: conciseDraft }] : []),
    ...(actionDraft !== primary && actionDraft !== conciseDraft
      ? [{ id: 'next_step', label: 'With next step', text: actionDraft }]
      : []),
  ];

  return {
    draft: primary,
    variants,
    sources: aiRes.sources || [],
    provider: aiRes.provider,
    detectedLanguage: aiRes.resolvedPersonality?.targetResponseLanguage || detectedLanguage,
    requiresHumanHandoff: aiRes.requiresHumanHandoff,
    controlMode: conversation.control_mode === 'human' ? 'human' : 'ai',
    trace: aiRes.trace ?? null,
  };
}

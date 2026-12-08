/**
 * StarX Flow — AI Knowledge Gap Detection & Owner Resolution Service
 * Detects unanswered or low-confidence substantive customer questions cleanly
 * (ignoring greetings/chitchat/already-handled booking & order requests),
 * deduplicates recurring inquiries per workspace topic, and allows owners to
 * resolve gaps directly into the verified Knowledge Base.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { isValidUuid, newUuid } from '../crm/organizationHelper';
import { MULTILINGUAL_UNLISTED_RE } from './personality';
import { MultiTenantRAG } from '../rag/multiTenantRAG';

export type KnowledgeGapReason =
  | 'explicit_uncertainty'
  | 'low_kb_match'
  | 'handoff_missing_info'
  | 'fallback_unanswered';

export interface KnowledgeGapRecord {
  id: string;
  organizationId: string;
  topicKey: string;
  topicLabel: string;
  category: string;
  sampleQuestions: string[];
  latestQuestion: string;
  latestAiReply: string | null;
  channel: string;
  lastTraceId: string | null;
  lastConversationId: string | null;
  occurrenceCount: number;
  confidenceScore: number;
  detectionReason: KnowledgeGapReason;
  status: 'open' | 'resolved' | 'dismissed';
  resolvedDocumentId: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface GapEvaluationInput {
  customerMessage: string;
  replyText: string;
  provider: string;
  ragChunksCount: number;
  requiresHumanHandoff: boolean;
  handoffReason?: string;
  toolNamesUsed?: string[];
  profileConfigured?: boolean;
  servicesCount?: number;
  faqsCount?: number;
}

export interface GapDetectionSignal {
  isGap: boolean;
  reason: KnowledgeGapReason;
  category: string;
  topicKey: string;
  topicLabel: string;
  confidenceScore: number;
}

const CHITCHAT_ONLY_RE =
  /^(hi|hello|hey|hola|hallo|bonjour|ciao|namaste|ok|okay|yes|no|sure|thanks|thank you|danke|merci|gracias|bye|goodbye|good morning|good evening)[!.\s?]*$/i;

const CATEGORY_MATCHERS: Array<{ category: string; label: string; pattern: RegExp }> = [
  {
    category: 'pricing',
    label: 'Pricing, Rates & Payment Options',
    pattern: /(price|pricing|cost|how much|rate|fee|quote|discount|insurance|payment|pay|tarif|preis|preise|precio|cuanto|combien|tarifa|कितना|कीमत)/i,
  },
  {
    category: 'hours',
    label: 'Operating Hours & Availability',
    pattern: /(open|hours|opening|close|weekend|sunday|saturday|when are you|öffnungszeiten|horario|horaires|orari|कब खुलता)/i,
  },
  {
    category: 'policies',
    label: 'Cancellation, Refund & Deposit Policies',
    pattern: /(cancel|refund|reschedule|deposit|warranty|guarantee|policy|storno|erstattung|reembolso|annulation|política)/i,
  },
  {
    category: 'booking',
    label: 'Booking Process & Prerequisites',
    pattern: /(book|appointment|preparation|prepare|bring|prerequisite|consultation|termin|cita|rendez-vous)/i,
  },
  {
    category: 'location',
    label: 'Location, Parking & Access',
    pattern: /(where|address|location|parking|directions|near|adresse|wo befindet|ubicación|adresse|dirección)/i,
  },
  {
    category: 'services',
    label: 'Services, Treatments & Eligibility',
    pattern: /(offer|service|treatment|product|include|duration|how long|do you have|do you do|angebot|servicios|prestations)/i,
  },
  {
    category: 'compliance',
    label: 'Safety, Certifications & Compliance',
    pattern: /(safe|certified|license|age|allergy|side effect|requirement|gdpr|hipaa|certif)/i,
  },
];

function normalizeTopicSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 5)
    .join('-');
}

export function evaluateKnowledgeGapSignal(input: GapEvaluationInput): GapDetectionSignal {
  const msg = (input.customerMessage || '').trim();
  const reply = (input.replyText || '').trim();
  const tools = input.toolNamesUsed || [];

  const noGap: GapDetectionSignal = {
    isGap: false,
    reason: 'low_kb_match',
    category: 'general',
    topicKey: '',
    topicLabel: '',
    confidenceScore: 0,
  };

  if (msg.length < 10 || CHITCHAT_ONLY_RE.test(msg)) {
    return noGap;
  }

  // Successful domain tool resolution means inquiry was answered cleanly
  const resolvedByTool = tools.some((t) =>
    ['bookAppointment', 'checkCalendarAvailability', 'modifyAppointment', 'getOrderStatus'].includes(t)
  );
  if (resolvedByTool && !MULTILINGUAL_UNLISTED_RE.test(reply)) {
    return noGap;
  }

  // Infrastructure/quota/deactivated failures are operational errors, not customer KB gaps
  if (
    input.handoffReason &&
    /(quota|allowance|read-only|deactivated|failure recovery|billing dispute)/i.test(input.handoffReason)
  ) {
    return noGap;
  }

  const matchedCat = CATEGORY_MATCHERS.find((c) => c.pattern.test(msg));
  const category = matchedCat?.category || 'general';
  const topicLabel = matchedCat?.label || `Customer Question: ${msg.slice(0, 64)}`;
  const slugTail = normalizeTopicSlug(msg) || 'general-inquiry';
  const topicKey = `${category}:${matchedCat ? category : slugTail}`.slice(0, 120);

  const replyLower = reply.toLowerCase();
  const explicitUncertainty =
    MULTILINGUAL_UNLISTED_RE.test(replyLower) ||
    /(couldn't find|do not have that information|not sure|don't have details|not specified in our|verify directly with our team)/i.test(
      replyLower
    );

  if (explicitUncertainty) {
    return {
      isGap: true,
      reason: 'explicit_uncertainty',
      category,
      topicKey,
      topicLabel,
      confidenceScore: 0.92,
    };
  }

  const isFallbackAck =
    input.provider === 'fallback' &&
    /(received your message|reviewing your inquiry|recibido tu mensaje|prüft ihre anfrage)/i.test(replyLower);

  if (isFallbackAck) {
    return {
      isGap: true,
      reason: 'fallback_unanswered',
      category,
      topicKey,
      topicLabel,
      confidenceScore: 0.88,
    };
  }

  if (input.requiresHumanHandoff && input.ragChunksCount === 0 && !/human|manager|owner/i.test(msg)) {
    return {
      isGap: true,
      reason: 'handoff_missing_info',
      category,
      topicKey,
      topicLabel,
      confidenceScore: 0.8,
    };
  }

  // Only flag low_kb_match when user specifically asked a question/pricing/service/policy inquiry AND had 0 KB/FAQ/service hits
  const looksLikeQuestion = msg.includes('?') || Boolean(matchedCat);
  if (
    looksLikeQuestion &&
    input.ragChunksCount === 0 &&
    (input.servicesCount ?? 0) === 0 &&
    (input.faqsCount ?? 0) === 0
  ) {
    return {
      isGap: true,
      reason: 'low_kb_match',
      category,
      topicKey,
      topicLabel,
      confidenceScore: 0.72,
    };
  }

  return noGap;
}

function rowToGap(row: Record<string, any>): KnowledgeGapRecord {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    topicKey: String(row.topic_key),
    topicLabel: String(row.topic_label),
    category: String(row.category || 'general'),
    sampleQuestions: Array.isArray(row.sample_questions) ? row.sample_questions.map(String) : [],
    latestQuestion: String(row.latest_question || ''),
    latestAiReply: row.latest_ai_reply ? String(row.latest_ai_reply) : null,
    channel: String(row.channel || 'web'),
    lastTraceId: row.last_trace_id ? String(row.last_trace_id) : null,
    lastConversationId: row.last_conversation_id ? String(row.last_conversation_id) : null,
    occurrenceCount: Number(row.occurrence_count || 1),
    confidenceScore: Number(row.confidence_score || 0),
    detectionReason: (row.detection_reason as KnowledgeGapReason) || 'low_kb_match',
    status: row.status === 'resolved' || row.status === 'dismissed' ? row.status : 'open',
    resolvedDocumentId: row.resolved_document_id ? String(row.resolved_document_id) : null,
    resolvedBy: row.resolved_by ? String(row.resolved_by) : null,
    resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
    resolutionNote: row.resolution_note ? String(row.resolution_note) : null,
    firstSeenAt: String(row.first_seen_at || row.created_at || new Date().toISOString()),
    lastSeenAt: String(row.last_seen_at || row.updated_at || new Date().toISOString()),
  };
}

export class KnowledgeGapService {
  private static inMemoryGaps = new Map<string, KnowledgeGapRecord>();

  static clearInMemory(): void {
    this.inMemoryGaps.clear();
  }

  static async recordFromTurn(params: {
    organizationId: string;
    channel: string;
    conversationId?: string | null;
    traceId?: string | null;
    evaluation: GapEvaluationInput;
  }): Promise<KnowledgeGapRecord | null> {
    const signal = evaluateKnowledgeGapSignal(params.evaluation);
    if (!signal.isGap) return null;

    if (isSupabaseAdminConfigured && isValidUuid(params.organizationId)) {
      try {
        const { data: gapId, error } = await supabaseAdmin.rpc('record_workspace_knowledge_gap', {
          p_organization_id: params.organizationId,
          p_topic_key: signal.topicKey,
          p_topic_label: signal.topicLabel,
          p_category: signal.category,
          p_question: params.evaluation.customerMessage.slice(0, 280),
          p_ai_reply: params.evaluation.replyText.slice(0, 400),
          p_channel: params.channel,
          p_trace_id: isValidUuid(params.traceId) ? params.traceId : null,
          p_conversation_id: isValidUuid(params.conversationId) ? params.conversationId : null,
          p_confidence_score: signal.confidenceScore,
          p_detection_reason: signal.reason,
        });
        if (!error && gapId) {
          const { data: row } = await supabaseAdmin
            .from('workspace_knowledge_gaps')
            .select('*')
            .eq('id', gapId)
            .maybeSingle();
          if (row) return rowToGap(row);
        }
      } catch {
        // Fallback cleanly to in-memory for non-migrated / test setups
      }
    }

    const memKey = `${params.organizationId}::${signal.topicKey}`;
    const existing = this.inMemoryGaps.get(memKey);
    const now = new Date().toISOString();
    if (existing) {
      const cleanQ = params.evaluation.customerMessage.trim().slice(0, 280);
      const nextSamples = existing.sampleQuestions.includes(cleanQ)
        ? existing.sampleQuestions
        : [cleanQ, ...existing.sampleQuestions].slice(0, 5);
      const updated: KnowledgeGapRecord = {
        ...existing,
        sampleQuestions: nextSamples,
        latestQuestion: cleanQ,
        latestAiReply: params.evaluation.replyText.slice(0, 400),
        channel: params.channel,
        occurrenceCount: existing.occurrenceCount + 1,
        confidenceScore: Math.max(existing.confidenceScore, signal.confidenceScore),
        detectionReason: signal.reason,
        status: existing.status === 'dismissed' ? 'dismissed' : 'open',
        resolvedDocumentId: existing.status === 'resolved' ? null : existing.resolvedDocumentId,
        resolvedAt: existing.status === 'resolved' ? null : existing.resolvedAt,
        lastSeenAt: now,
      };
      this.inMemoryGaps.set(memKey, updated);
      return updated;
    }

    const created: KnowledgeGapRecord = {
      id: newUuid(),
      organizationId: params.organizationId,
      topicKey: signal.topicKey,
      topicLabel: signal.topicLabel,
      category: signal.category,
      sampleQuestions: [params.evaluation.customerMessage.trim().slice(0, 280)],
      latestQuestion: params.evaluation.customerMessage.trim().slice(0, 280),
      latestAiReply: params.evaluation.replyText.slice(0, 400),
      channel: params.channel,
      lastTraceId: params.traceId || null,
      lastConversationId: params.conversationId || null,
      occurrenceCount: 1,
      confidenceScore: signal.confidenceScore,
      detectionReason: signal.reason,
      status: 'open',
      resolvedDocumentId: null,
      resolvedBy: null,
      resolvedAt: null,
      resolutionNote: null,
      firstSeenAt: now,
      lastSeenAt: now,
    };
    this.inMemoryGaps.set(memKey, created);
    return created;
  }

  static async listGaps(params: {
    organizationId: string;
    status?: 'open' | 'resolved' | 'dismissed' | 'all';
    limit?: number;
  }): Promise<KnowledgeGapRecord[]> {
    const limit = Math.min(100, Math.max(1, params.limit ?? 40));
    if (isSupabaseAdminConfigured && isValidUuid(params.organizationId)) {
      try {
        let q = supabaseAdmin
          .from('workspace_knowledge_gaps')
          .select('*')
          .eq('organization_id', params.organizationId)
          .order('occurrence_count', { ascending: false })
          .order('last_seen_at', { ascending: false })
          .limit(limit);
        if (params.status && params.status !== 'all') {
          q = q.eq('status', params.status);
        }
        const { data, error } = await q;
        if (!error && Array.isArray(data)) {
          return data.map(rowToGap);
        }
      } catch {
        // Fallback below
      }
    }

    return Array.from(this.inMemoryGaps.values())
      .filter((g) => g.organizationId === params.organizationId)
      .filter((g) => !params.status || params.status === 'all' || g.status === params.status)
      .sort((a, b) => b.occurrenceCount - a.occurrenceCount || b.lastSeenAt.localeCompare(a.lastSeenAt))
      .slice(0, limit);
  }

  static async resolveGap(params: {
    organizationId: string;
    userId: string;
    gapId: string;
    action: 'resolve_with_kb' | 'resolve_manual' | 'dismiss' | 'reopen';
    kbTitle?: string;
    kbDocumentType?: 'faq' | 'text';
    kbContent?: string;
    resolutionNote?: string;
  }): Promise<{ gap: KnowledgeGapRecord | null; documentId?: string | null }> {
    let existing: KnowledgeGapRecord | null = null;
    if (isSupabaseAdminConfigured && isValidUuid(params.organizationId)) {
      const { data } = await supabaseAdmin
        .from('workspace_knowledge_gaps')
        .select('*')
        .eq('id', params.gapId)
        .eq('organization_id', params.organizationId)
        .maybeSingle();
      if (data) existing = rowToGap(data);
    } else {
      existing =
        Array.from(this.inMemoryGaps.values()).find(
          (g) => g.id === params.gapId && g.organizationId === params.organizationId
        ) || null;
    }

    if (!existing) return { gap: null };

    let resolvedDocumentId: string | null = existing.resolvedDocumentId;
    if (params.action === 'resolve_with_kb' && params.kbContent?.trim()) {
      const ingestResult = await MultiTenantRAG.ingestDocument({
        userId: params.userId,
        organizationId: params.organizationId,
        title: (params.kbTitle || existing.topicLabel).trim().slice(0, 140),
        documentType: params.kbDocumentType || 'faq',
        content: params.kbContent.trim(),
        metadata: {
          resolvedGapId: existing.id,
          topicKey: existing.topicKey,
          resolvedBy: params.userId,
        },
      });
      resolvedDocumentId = ingestResult.documentId;
    }

    const nextStatus: KnowledgeGapRecord['status'] =
      params.action === 'dismiss'
        ? 'dismissed'
        : params.action === 'reopen'
          ? 'open'
          : 'resolved';
    const now = new Date().toISOString();

    if (isSupabaseAdminConfigured && isValidUuid(params.organizationId)) {
      const { data, error } = await supabaseAdmin
        .from('workspace_knowledge_gaps')
        .update({
          status: nextStatus,
          resolved_document_id: nextStatus === 'open' ? null : resolvedDocumentId,
          resolved_by: nextStatus === 'open' ? null : params.userId,
          resolved_at: nextStatus === 'open' ? null : now,
          resolution_note: params.resolutionNote?.trim() || existing.resolutionNote,
          updated_at: now,
        })
        .eq('id', params.gapId)
        .eq('organization_id', params.organizationId)
        .select('*')
        .maybeSingle();

      if (!error && data) {
        return { gap: rowToGap(data), documentId: resolvedDocumentId };
      }
    }

    const memKey = `${existing.organizationId}::${existing.topicKey}`;
    const updated: KnowledgeGapRecord = {
      ...existing,
      status: nextStatus,
      resolvedDocumentId: nextStatus === 'open' ? null : resolvedDocumentId,
      resolvedBy: nextStatus === 'open' ? null : params.userId,
      resolvedAt: nextStatus === 'open' ? null : now,
      resolutionNote: params.resolutionNote?.trim() || existing.resolutionNote,
    };
    this.inMemoryGaps.set(memKey, updated);
    return { gap: updated, documentId: resolvedDocumentId };
  }
}

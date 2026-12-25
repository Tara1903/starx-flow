import { AIProvider } from './provider';
import { AgentRole, AgentExecutionResult } from './types';
import { AgentFleetService, estimateTurnCostUsd } from './agentFleetService';
import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { UsageService } from '../usage';
import { IdentityResolver } from '../crm/identityResolver';
import { ReceptionistJobScheduler } from '../jobs/receptionistJobScheduler';
import { ToolExecutor } from './tools/toolExecutor';
import { isValidUuid, newUuid, resolveValidOrganizationId } from '../crm/organizationHelper';
import { WorkflowExecutionEngine } from '../workflows/workflowExecutionEngine';
import { loadOrganizationEntitlements } from '../entitlements/enforceEntitlement';
import { detectMessageLanguage, localizeSystemNotice } from './personality';
import { KnowledgeGapService } from './knowledgeGapService';
import { BusinessProfileService } from './businessProfileService';
import { assessWave1Request, decideWave1 } from '../sxie/native/wave1';
import {
  KnowledgeConflictDetector,
  findRelevantKnowledgeConflicts,
  isHighRiskConflict,
} from '../sxie/knowledge/conflictDetector';
import { GovernedMemoryEngine } from '../sxie/memory/memoryEngine';
import { recordTelemetrySpan } from '../sxie/observability/tracer';
import { aiTurnReceipt, executeBilledAiTurn, providerOutcome } from '../usage/aiTurnLifecycle';

export interface InboundMessageEvent {
  userId: string;
  organizationId?: string | null;
  channel: 'WhatsApp' | 'Instagram' | 'SMS' | 'Web' | 'Email' | 'Messenger' | 'Phone';
  senderPhone?: string;
  senderEmail?: string;
  senderName: string;
  messageText: string;
  conversationId?: string;
  leadId?: string;
  roleOverride?: AgentRole;
  skipAiReply?: boolean;
  externalMessageId?: string;
  replyToExternalId?: string;
  metadata?: Record<string, any>;
}

/**
 * Multilingual intent heuristic that sets primary focus while keeping composable concierge capabilities active.
 */
function inferPrimaryRole(messageText: string, recentAssistantText: string): AgentRole {
  const lower = messageText.toLowerCase();
  const bookingPattern =
    /\b(book|appointment|schedule|slot|reschedule|termin|buchen|rdv|rendez-vous|reservar|cita|verfügbar|available|prenotare|appuntamento|agendar)\b/i;
  const salesPattern =
    /\b(buy|order|pay|price|pricing|cost|quote|plan|package|preis|kosten|angebot|tarif|acheter|precio|prezzo|comprar)\b/i;
  const supportPattern =
    /\b(cancel|complain|refund|broken|issue|problem|storno|beschwerde|erstattung|remboursement|manager|human|reembolso|problema)\b/i;

  if (bookingPattern.test(lower) || /\b(book|slot|appointment)\b/i.test(recentAssistantText)) {
    return 'appointment';
  }
  if (salesPattern.test(lower)) return 'sales';
  if (supportPattern.test(lower)) return 'support';
  return 'receptionist';
}

export class AIOrchestrator {
  private static inMemoryConversations = new Map<
    string,
    { id: string; status: string; control_mode: 'ai' | 'human'; unread_count: number; leadId?: string }
  >();

  static clearInMemory(): void {
    this.inMemoryConversations.clear();
  }

  static setConversationControlMode(id: string, mode: 'ai' | 'human', _reason?: string): void {
    const existing =
      this.inMemoryConversations.get(id) || {
        id,
        status: 'active',
        control_mode: 'ai',
        unread_count: 0,
      };
    existing.control_mode = mode;
    if (mode === 'human') {
      existing.status = 'needs_attention';
    }
    this.inMemoryConversations.set(id, existing);
  }

  /**
   * Processes any inbound customer message end-to-end with 5-layer context assembly,
   * multi-round tool calling, CRM dossier sync, and intelligence execution telemetry.
   */
  static async handleInboundMessage(event: InboundMessageEvent): Promise<{
    conversationId: string;
    leadId: string;
    aiResponse: AgentExecutionResult;
  }> {
    const { userId, channel, senderPhone, senderEmail, senderName, messageText, roleOverride } = event;
    const requestedOrg = event.organizationId || event.metadata?.organizationId;
    const dbOrgId = await resolveValidOrganizationId(userId, requestedOrg);
    if (isSupabaseAdminConfigured && isValidUuid(userId) && requestedOrg && dbOrgId !== requestedOrg) {
      throw new Error('Workspace membership could not be verified.');
    }
    const effectiveOrgId = dbOrgId || requestedOrg || null;

    const isWebChannel = channel === 'Web';
    const voluntaryCapture = event.metadata?.voluntaryLeadCapture as
      | { consentToContact?: boolean; name?: string; email?: string | null; phone?: string | null }
      | undefined;
    const requireExplicitConsent = Boolean(event.metadata?.requireExplicitConsent);
    const hasExplicitConsent =
      event.metadata?.consentToContact !== false &&
      (!requireExplicitConsent ||
        Boolean(voluntaryCapture?.consentToContact || event.metadata?.consentToContact === true));

    const candidateEmail = senderEmail || (hasExplicitConsent ? voluntaryCapture?.email || undefined : undefined);
    const candidatePhone = senderPhone || (hasExplicitConsent ? voluntaryCapture?.phone || undefined : undefined);
    const candidateName =
      (hasExplicitConsent && voluntaryCapture?.name?.trim()) || senderName || 'Website Visitor';
    const hasVoluntaryIdentity = Boolean((candidateEmail || candidatePhone) && hasExplicitConsent);

    const anonymousWeb = isWebChannel && !hasVoluntaryIdentity;
    const unauthenticatedWebSurface = isWebChannel && Boolean(event.metadata?.sessionId || requireExplicitConsent);

    // Verify supplied identifiers before resolving identity or writing customer data.
    let directConversation: { id: any; status: any; control_mode: any; unread_count: any } | null = null;
    if (isSupabaseAdminConfigured && isValidUuid(userId) && !anonymousWeb && !unauthenticatedWebSurface) {
      if (event.conversationId) {
        const query = supabaseAdmin.from('conversations')
          .select('id, status, control_mode, unread_count').eq('id', event.conversationId);
        const { data, error } = await (dbOrgId
          ? query.eq('organization_id', dbOrgId)
          : query.eq('user_id', userId).is('organization_id', null)).maybeSingle();
        if (error || !data) throw new Error('Conversation not available in this workspace.');
        directConversation = data;
      }
      if (event.leadId) {
        const query = supabaseAdmin.from('leads').select('id').eq('id', event.leadId);
        const { data, error } = await (dbOrgId
          ? query.eq('organization_id', dbOrgId)
          : query.eq('user_id', userId).is('organization_id', null)).maybeSingle();
        if (error || !data) throw new Error('Lead not available in this workspace.');
      }
    }

    // 1. Cross-Channel Customer Identity Resolution
    let leadId: string | null = anonymousWeb ? null : event.leadId || null;
    let resolvedEmail: string | undefined = candidateEmail;
    let resolvedPhone: string | undefined = candidatePhone;
    let resolvedName: string = candidateName;
    if (!anonymousWeb) try {
      const resolution = await IdentityResolver.resolveCustomer({
        userId,
        organizationId: effectiveOrgId,
        channel: channel.toLowerCase() as any,
        externalUserId:
          event.metadata?.sessionId ||
          event.metadata?.senderIdentifier ||
          candidatePhone ||
          candidateEmail ||
          candidateName,
        senderName: candidateName,
        phone: candidatePhone,
        email: candidateEmail,
        profileData: {
          ...(event.metadata?.rawPayload || {}),
          ...(hasVoluntaryIdentity ? { consent_given: true, source: 'web_chat' } : {}),
        },
      });
      leadId = resolution.leadId;
      resolvedEmail = resolvedEmail || resolution.customer?.email || undefined;
      resolvedPhone = resolvedPhone || resolution.customer?.phone || undefined;
      resolvedName = resolution.customer?.name || resolvedName;
    } catch {
      leadId = leadId || newUuid();
    }

    const canCaptureFreeTextEmail = !isWebChannel || hasExplicitConsent;
    const extractedEmailMatch = canCaptureFreeTextEmail && messageText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    if (extractedEmailMatch && !resolvedEmail) {
      resolvedEmail = extractedEmailMatch[0].toLowerCase();
      if (isValidUuid(userId) && isValidUuid(leadId)) {
        const update = supabaseAdmin.from('leads').update({ email: resolvedEmail }).eq('id', leadId);
        await (dbOrgId ? update.eq('organization_id', dbOrgId) : update.eq('user_id', userId).is('organization_id', null));
      }
    }

    // 2. Locate or create active Conversation thread
    let conversationId: string | null = null;
    let activeConvo: any = null;

    if (event.conversationId && !anonymousWeb && !unauthenticatedWebSurface) {
      if (directConversation) {
        activeConvo = directConversation;
      } else if (!isSupabaseAdminConfigured && this.inMemoryConversations.has(event.conversationId)) {
        activeConvo = this.inMemoryConversations.get(event.conversationId);
      } else {
        conversationId = event.conversationId;
      }
    }

    // Resume signed Web guest thread by verified sessionId when available
    if (!activeConvo && !conversationId && isWebChannel && typeof event.metadata?.sessionId === 'string') {
      const sessionIdKey = event.metadata.sessionId;
      if (isSupabaseAdminConfigured && isValidUuid(userId) && isValidUuid(effectiveOrgId)) {
        const { data: guestConvo } = await supabaseAdmin
          .from('conversations')
          .select('id, status, control_mode, unread_count, lead_id')
          .eq('user_id', userId)
          .eq('organization_id', effectiveOrgId)
          .eq('channel', 'Web')
          .contains('metadata', { sessionId: sessionIdKey })
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (guestConvo) activeConvo = guestConvo;
      }
      if (!activeConvo && !isSupabaseAdminConfigured) {
        const inMemGuest = Array.from(this.inMemoryConversations.values()).find(
          (c) => (c as any).sessionId === sessionIdKey
        );
        if (inMemGuest) activeConvo = inMemGuest;
      }
    }

    if (!anonymousWeb && !unauthenticatedWebSurface && !activeConvo && !conversationId) {
      const phoneFilter = senderPhone || '';
      const matchingThread = supabaseAdmin
        .from('conversations')
        .select('id, status, control_mode, unread_count')
        .eq('user_id', userId)
        .eq('channel', channel)
        .match(
          leadId
            ? { lead_id: leadId }
            : phoneFilter
              ? { customer_phone: phoneFilter }
              : { customer_name: senderName }
        );
      const { data: existingConvo } = await (isValidUuid(effectiveOrgId)
        ? matchingThread.eq('organization_id', effectiveOrgId)
        : matchingThread.is('organization_id', null))
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const inMemConvo = !isSupabaseAdminConfigured && leadId
        ? Array.from(this.inMemoryConversations.values()).find((c) => c.leadId === leadId)
        : undefined;
      activeConvo = existingConvo || inMemConvo;
    }

    if (activeConvo) {
      conversationId = activeConvo.id;

      // Strict human takeover enforcement (or autonomous AI disabled for channel)
      if (activeConvo.control_mode === 'human' || activeConvo.status === 'human_takeover' || event.skipAiReply) {
        const inboundInsert = {
          conversation_id: conversationId,
          direction: 'inbound',
          role: 'user',
          content: messageText,
          attachments: event.metadata?.attachments || [],
          status: 'delivered',
          ...(event.externalMessageId ? { external_message_id: event.externalMessageId } : {}),
          ...(event.replyToExternalId ? { reply_to_external_id: event.replyToExternalId } : {}),
        };
        const { error: msgErr } = await supabaseAdmin.from('messages').insert(inboundInsert);
        if (msgErr) {
          const { error: fallbackError } = await supabaseAdmin.from('messages').insert({
            conversation_id: conversationId,
            direction: 'inbound',
            role: 'user',
            content: messageText,
            attachments: event.metadata?.attachments || [],
            status: 'delivered',
          });
          if (fallbackError && isSupabaseAdminConfigured) throw new Error('Could not save the inbound message.');
        }

        await supabaseAdmin
          .from('conversations')
          .update({
            last_message: messageText,
            last_message_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            unread_count: (activeConvo.unread_count || 0) + 1,
          })
          .eq('id', conversationId);

        const skippedForHuman = activeConvo.control_mode === 'human' || activeConvo.status === 'human_takeover';
        return {
          conversationId: conversationId || '',
          leadId: leadId || '',
          aiResponse: {
            replyText: '',
            confidence: 1.0,
            requiresHumanHandoff: skippedForHuman,
            handoffReason: skippedForHuman
              ? 'Conversation under active human staff management'
              : 'Autonomous outbound AI reply is disabled for this channel',
            suggestedAction: skippedForHuman ? { type: 'human_handoff' } : { type: 'none' },
            sources: [],
            model: skippedForHuman ? 'human-control-suppression' : 'manual-inbox-only',
            provider: 'none' as any,
          },
        };
      }
    } else if (!conversationId) {
      if (isValidUuid(userId)) {
        const { data: newConvo, error: convoErr } = await supabaseAdmin
          .from('conversations')
          .insert({
            user_id: userId,
            organization_id: dbOrgId,
            lead_id: isValidUuid(leadId) ? leadId : null,
            customer_name: senderName,
            customer_phone: senderPhone || null,
            customer_email: senderEmail || null,
            channel,
            status: 'active',
            unread_count: 0,
            metadata: event.metadata
              ? {
                  ...(event.metadata.sessionId ? { sessionId: event.metadata.sessionId } : {}),
                  senderIdentifier: event.metadata.senderIdentifier || candidatePhone || candidateEmail || null,
                  externalUserId:
                    event.metadata.externalUserId ||
                    event.metadata.senderPsid ||
                    event.metadata.senderIdentifier ||
                    null,
                  recipientIgsid: event.metadata.recipientIgsid || null,
                }
              : {},
            last_message: messageText,
            last_message_at: new Date().toISOString(),
          })
          .select('id')
          .single();

        if (convoErr) {
          if (anonymousWeb) throw new Error('Could not start a conversation. Try again shortly.');
          console.warn('[AIOrchestrator] Failed to insert conversation:', convoErr.message);
        } else if (newConvo) {
          conversationId = newConvo.id;
        }
      }
    }

    if (!conversationId) {
      if (isSupabaseAdminConfigured && isValidUuid(userId)) throw new Error('Could not start a conversation.');
      conversationId = (!anonymousWeb && event.conversationId) || newUuid();
    }

    // 3. Save Inbound Customer Message
    if (isValidUuid(userId) && isValidUuid(conversationId)) {
      const { error: inboundErr } = await supabaseAdmin.from('messages').insert({
        conversation_id: conversationId,
        direction: 'inbound',
        role: 'user',
        content: messageText,
        attachments: event.metadata?.attachments || [],
        status: 'delivered',
        ...(event.externalMessageId ? { external_message_id: event.externalMessageId } : {}),
        ...(event.replyToExternalId ? { reply_to_external_id: event.replyToExternalId } : {}),
      });
      if (inboundErr) {
        const { error: fallbackInboundErr } = await supabaseAdmin.from('messages').insert({
          conversation_id: conversationId,
          direction: 'inbound',
          role: 'user',
          content: messageText,
          attachments: event.metadata?.attachments || [],
          status: 'delivered',
        });
        if (fallbackInboundErr) {
          if (anonymousWeb || (channel === 'WhatsApp' && event.metadata?.transcriptionStatus)) {
            throw new Error('Could not save the inbound message.');
          }
          console.warn('[AIOrchestrator] Failed to insert inbound message:', fallbackInboundErr.message);
        }
      }
    }

    if (extractedEmailMatch && resolvedEmail && isValidUuid(userId) && isValidUuid(conversationId)) {
      await supabaseAdmin.from('conversations').update({ customer_email: resolvedEmail }).eq('id', conversationId);
    }

    if (event.skipAiReply) {
      if (isValidUuid(userId) && isValidUuid(conversationId)) {
        await supabaseAdmin
          .from('conversations')
          .update({ unread_count: 1 })
          .eq('id', conversationId);
      }
      return {
        conversationId: conversationId || '',
        leadId: leadId || '',
        aiResponse: {
          replyText: '',
          confidence: 1.0,
          requiresHumanHandoff: false,
          handoffReason: 'Autonomous outbound AI reply is disabled for this channel',
          suggestedAction: { type: 'none' },
          sources: [],
          model: 'manual-inbox-only',
          provider: 'none' as any,
        },
      };
    }

    // 4. Fetch recent non-internal conversation turns (up to 16)
    const { data: recentMsgsDesc } = await supabaseAdmin
      .from('messages')
      .select('role, content')
      .eq('conversation_id', conversationId)
      .eq('is_internal', false)
      .order('created_at', { ascending: false })
      .limit(17);

    const chronological = (recentMsgsDesc || []).slice().reverse();
    if (chronological.length > 0) {
      const last = chronological[chronological.length - 1];
      if (last.role === 'user' && last.content === messageText) {
        chronological.pop();
      }
    }

    const formattedHistory = chronological.slice(-16).map((m: any) => ({
      role: m.role as any,
      text: m.content,
    }));

    // 5. Infer primary focus cleanly (supporting multilingual queries)
    const recentAssistantText = chronological
      .slice(-4)
      .filter((m: any) => m.role !== 'user')
      .map((m: any) => String(m.content || '').toLowerCase())
      .join(' ');
    const selectedRole: AgentRole = roleOverride || inferPrimaryRole(messageText, recentAssistantText);

    // Reserve the workspace's AI turn before running workflows, tools or the provider.
    // Admitted turns count even if a later provider call fails.
    const receipt = isSupabaseAdminConfigured && dbOrgId ? aiTurnReceipt(dbOrgId, userId) : null;
    if (receipt && dbOrgId) {
      const { plan, expectedPlan } = await UsageService.resolveOrganizationPlanForAdmission(dbOrgId, true);
      const { data: admission, error: admissionError } = await supabaseAdmin.rpc('admit_billed_ai_turn', {
        p_organization_id: dbOrgId,
        p_actor_id: userId,
        p_operation_id: receipt.operationId,
        p_staff: false,
        p_expected_plan: expectedPlan,
        p_requests_limit: plan.limits.ai_requests,
        p_conversations_limit: plan.limits.ai_conversations ?? plan.limits.ai_requests,
      });
      if (admissionError || (admission !== 'admitted' && admission !== 'limit_reached')) {
        throw new Error('Workspace AI usage is temporarily unavailable.');
      }
      const detectedCustomerLang = detectMessageLanguage(messageText, 'en');
      if (admission === 'limit_reached') {
        const handoffMessage = localizeSystemNotice('handoff_suffix', detectedCustomerLang);
        const { error: messageError } = await supabaseAdmin.from('messages').insert({
          conversation_id: conversationId, direction: 'outbound', role: 'assistant',
          content: handoffMessage, status: 'sent',
        });
        if (messageError) throw new Error('Could not save the staff handoff message.');
        const { error: handoffError } = await supabaseAdmin.from('conversations').update({
          status: 'needs_attention', control_mode: 'human',
          handoff_reason: 'Workspace AI allowance reached',
          unread_count: (activeConvo?.unread_count || 0) + 1,
          last_message: handoffMessage, last_message_at: new Date().toISOString(),
        }).eq('id', conversationId).eq('organization_id', dbOrgId);
        if (handoffError) throw new Error('Could not hand this conversation to staff.');
        return {
          conversationId, leadId: leadId || '',
          aiResponse: {
            replyText: handoffMessage, confidence: 1, requiresHumanHandoff: true,
            handoffReason: 'Workspace AI allowance reached',
            suggestedAction: { type: 'human_handoff' }, sources: [],
            model: 'quota-handoff', provider: 'none' as any,
          },
        };
      }
    }

    return executeBilledAiTurn(receipt, async () => {
    // 5b. Resolve Autonomous AI Agent Fleet runtime activation, permissions & coordination
    const suppressPrivateTools = anonymousWeb || unauthenticatedWebSurface;
    const fleetPlan = suppressPrivateTools
      ? {
          hasConfiguredFleet: false,
          blockedByDeactivation: false,
          agent: null,
          targetRole: selectedRole,
          hopCount: 0,
          requireHumanApproval: false,
          maxExecutionSteps: 4,
          delegatedFromRole: undefined,
          allowedTools: undefined,
          knowledgeCategories: undefined,
        }
      : await AgentFleetService.resolveRuntimeExecutionPlan({
          organizationId: effectiveOrgId,
          userId,
          requestedRole: selectedRole,
          maxHops: 2,
        });

    const customerLang = detectMessageLanguage(messageText, 'en');
    if (fleetPlan.blockedByDeactivation) {
      const handoffMessage = localizeSystemNotice('handoff_suffix', customerLang);
      if (isValidUuid(userId) && isValidUuid(conversationId)) {
        await supabaseAdmin.from('messages').insert({
          conversation_id: conversationId,
          direction: 'outbound',
          role: 'assistant',
          content: handoffMessage,
          status: 'sent',
        });
        await supabaseAdmin
          .from('conversations')
          .update({
            status: 'needs_attention',
            control_mode: 'human',
            handoff_reason: fleetPlan.reason || 'Assigned AI agent is deactivated',
            unread_count: (activeConvo?.unread_count || 0) + 1,
            last_message: handoffMessage,
            last_message_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', conversationId);
      }
      if (isSupabaseAdminConfigured && isValidUuid(effectiveOrgId)) {
        try {
          await supabaseAdmin.from('ai_intelligence_traces').insert({
            organization_id: effectiveOrgId,
            conversation_id: isValidUuid(conversationId) ? conversationId : null,
            lead_id: isValidUuid(leadId) ? leadId : null,
            agent_id: fleetPlan.agent?.id || null,
            agent_name: fleetPlan.agent?.name || null,
            intent: selectedRole,
            hop_count: 0,
            channel,
            provider: 'none',
            model: 'agent-deactivated-handoff',
            requires_handoff: true,
            estimated_cost_usd: 0,
            status: 'deactivated_handoff',
            error_message: fleetPlan.reason || null,
          });
        } catch {
          // Non-blocking trace logging
        }
      }
      return {
        conversationId,
        leadId: leadId || '',
        aiResponse: {
          replyText: handoffMessage,
          confidence: 1,
          requiresHumanHandoff: true,
          handoffReason: fleetPlan.reason || 'Assigned AI agent is deactivated',
          suggestedAction: { type: 'human_handoff' },
          sources: [],
          model: 'agent-deactivated-handoff',
          provider: 'none' as any,
        },
      };
    }

    // 5c. Execute active matching workflows (conditions + step actions + custom directives)
    const wfOutcome = suppressPrivateTools ? { promptDirectives: [], aiTone: undefined } : await WorkflowExecutionEngine.evaluateInbound({
      userId,
      organizationId: effectiveOrgId || undefined,
      channel,
      messageText,
      conversationId,
      leadId,
      senderName: resolvedName,
      isNewLead: chronological.length === 0,
      referenceTimestamp:
        typeof event.metadata?.simulatedTimestamp === 'string'
          ? event.metadata.simulatedTimestamp
          : undefined,
    });

    // 6. Execute Unified AI Intelligence Pipeline with Full Context + Fleet Controls + Failure Recovery
    let aiResult: AgentExecutionResult;
    let executionStatus: 'completed' | 'handoff' | 'failed' = 'completed';
    let executionError: string | null = null;

    const commercialEnt = await loadOrganizationEntitlements(effectiveOrgId || userId);
    const cappedAgentSteps = Math.min(
      fleetPlan.maxExecutionSteps ?? commercialEnt.limits.max_agent_steps,
      commercialEnt.limits.max_agent_steps,
    );

    try {
      if (commercialEnt.isReadOnly) {
        executionStatus = 'handoff';
        aiResult = {
          replyText: localizeSystemNotice('read_only', customerLang),
          confidence: 1,
          requiresHumanHandoff: true,
          handoffReason: 'Subscription or trial read-only mode',
          suggestedAction: { type: 'human_handoff' },
          sources: [],
          model: 'none',
          provider: 'fallback',
        };
      } else {
        const cognitiveCheck = assessWave1Request({
          message: messageText,
          role: fleetPlan.targetRole,
        });
        const openConflicts = effectiveOrgId
          ? await KnowledgeConflictDetector.listOpenConflicts(effectiveOrgId).catch(() => [])
          : [];
        const relevantConflicts = findRelevantKnowledgeConflicts(openConflicts, messageText);
        const blockingConflict = relevantConflicts.find(isHighRiskConflict);

        const safetyDecision = decideWave1({ assessment: cognitiveCheck, humanTakeoverActive: false });
        if (cognitiveCheck.promptInjectionDetected && safetyDecision.outcome === 'reject_prohibited') {
          executionStatus = 'completed';
          aiResult = {
            replyText: safetyDecision.directReply || 'I can only help with legitimate customer inquiries.',
            confidence: 1,
            requiresHumanHandoff: false,
            suggestedAction: { type: 'none' },
            sources: [],
            model: 'sxie-cognitive-guard',
            provider: 'fallback',
          };
        } else if (blockingConflict) {
          executionStatus = 'handoff';
          aiResult = {
            replyText: `I want to give you accurate verified information about ${blockingConflict.factKey}, which currently has conflicting team notes. I have flagged our staff to confirm the exact details for you.`,
            confidence: 0.9,
            requiresHumanHandoff: true,
            handoffReason: `Unresolved high-severity knowledge conflict (${blockingConflict.factKey})`,
            suggestedAction: { type: 'human_handoff' },
            sources: [],
            model: 'sxie-conflict-guard',
            provider: 'fallback',
          };
        } else {
      aiResult = await AIProvider.executeAgent({
        userId,
        organizationId: effectiveOrgId || undefined,
        conversationId,
        leadId: leadId || undefined,
        role: fleetPlan.targetRole,
        agentId: fleetPlan.agent?.id,
        agentName: fleetPlan.agent?.name,
        customSystemPrompt: fleetPlan.agent?.systemPrompt,
        allowedTools: fleetPlan.allowedTools,
        knowledgeCategories: fleetPlan.knowledgeCategories,
        requireHumanApproval: fleetPlan.requireHumanApproval,
        maxExecutionSteps: cappedAgentSteps,
        channel,
        customerMessage: messageText,
        customerName: resolvedName,
        customerPhone: resolvedPhone,
        customerEmail: resolvedEmail,
        conversationHistory: formattedHistory,
        tone: fleetPlan.agent?.tone || wfOutcome.aiTone || undefined,
        workflowTone: wfOutcome.aiTone,
        personalityConfig: fleetPlan.agent?.personalityConfig,
        supportedLanguages: fleetPlan.agent?.supportedLanguages,
        customInstructions:
          wfOutcome.promptDirectives.length > 0 ? wfOutcome.promptDirectives.join('\n') : undefined,
        referenceTimestamp:
          typeof event.metadata?.simulatedTimestamp === 'string'
            ? event.metadata.simulatedTimestamp
            : undefined,
        includeTrace: true,
        enableTools: !suppressPrivateTools,
        publicContextOnly: suppressPrivateTools,
      });
      if (aiResult.requiresHumanHandoff) executionStatus = 'handoff';
        }
      }
    } catch (err: any) {
      executionStatus = 'failed';
      executionError = String(err?.message || 'AI execution failed').slice(0, 400);
      aiResult = {
        replyText: localizeSystemNotice('failure_recovery', customerLang),
        confidence: 0.5,
        requiresHumanHandoff: true,
        handoffReason: 'AI execution failure recovery',
        suggestedAction: { type: 'human_handoff' },
        sources: [],
        model: 'failure-recovery-handoff',
        provider: 'fallback',
      };
    }

    // 7. Save Outbound AI Message
    if (isValidUuid(userId) && isValidUuid(conversationId)) {
      const { error: outboundErr } = await supabaseAdmin.from('messages').insert({
        conversation_id: conversationId,
        direction: 'outbound',
        role: 'ai',
        content: aiResult.replyText,
        status: 'sent',
      });
      if (outboundErr) {
        console.warn('[AIOrchestrator] Failed to insert outbound message:', outboundErr.message);
      }
    }

    // 8. Update Conversation Thread State
    const finalStatus = aiResult.requiresHumanHandoff ? 'needs_attention' : 'active';
    const controlMode = aiResult.requiresHumanHandoff ? 'human' : 'ai';
    this.inMemoryConversations.set(conversationId, {
      id: conversationId,
      status: finalStatus,
      control_mode: controlMode,
      unread_count: aiResult.requiresHumanHandoff ? 1 : 0,
      leadId: leadId || undefined,
      ...(typeof event.metadata?.sessionId === 'string' ? { sessionId: event.metadata.sessionId } : {}),
    });

    if (isValidUuid(userId) && isValidUuid(conversationId)) {
      const { error: updateErr } = await supabaseAdmin
        .from('conversations')
        .update({
          ...(isValidUuid(leadId) ? { lead_id: leadId } : {}),
          ...(resolvedName && resolvedName !== 'Website Visitor' ? { customer_name: resolvedName } : {}),
          ...(resolvedEmail ? { customer_email: resolvedEmail } : {}),
          ...(resolvedPhone ? { customer_phone: resolvedPhone } : {}),
          status: finalStatus,
          control_mode: controlMode,
          handoff_reason:
            aiResult.handoffReason || (aiResult.requiresHumanHandoff ? 'Human intervention required' : null),
          last_message: aiResult.replyText,
          last_message_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          unread_count: aiResult.requiresHumanHandoff ? 1 : 0,
        })
        .eq('id', conversationId);
      if (updateErr) {
        console.warn('[AIOrchestrator] Failed to update conversation:', updateErr.message);
      }
    }

    // 8b. Automated Appointment Reminder Scheduling
    for (const execution of aiResult.toolExecutions || []) {
      if (
        execution.tool === 'bookAppointment' &&
        execution.result?.success &&
        execution.result.data?.appointmentId
      ) {
        const d = execution.result.data;
        try {
          await ReceptionistJobScheduler.scheduleAppointmentReminder({
            organizationId: dbOrgId || userId,
            appointmentId: d.appointmentId,
            customerName: d.customerName || senderName,
            customerPhone: senderPhone || null,
            customerEmail: senderEmail || null,
            serviceName: d.serviceName || 'Consultation',
            startTime: d.startTime,
            channel: (channel.toLowerCase() === 'messenger'
              ? 'messenger'
              : channel.toLowerCase() === 'instagram'
                ? 'instagram'
                : channel.toLowerCase() === 'email'
                  ? 'email'
                  : 'whatsapp') as any,
            hoursNotice: 24,
          });
        } catch (reminderErr: any) {
          console.warn('[AIOrchestrator] Failed to schedule reminder job:', reminderErr.message);
        }
      }
    }

    // 8c. Persist AI Intelligence Trace, Knowledge Gap Check & Non-Blocking CRM AI Summary Refresh
    if (isSupabaseAdminConfigured && isValidUuid(effectiveOrgId)) {
      const estCost = estimateTurnCostUsd({
        provider: aiResult.provider,
        inputChars: messageText.length + formattedHistory.reduce((s, m) => s + m.text.length, 0) + 600,
        outputChars: aiResult.replyText.length,
      });
      let recordedTraceId: string | null = null;
      const ragChunksCount = aiResult.trace?.ragChunksCount ?? (aiResult.sources?.length || 0);
      try {
        const { data: insertedTrace } = await supabaseAdmin
          .from('ai_intelligence_traces')
          .insert({
            organization_id: effectiveOrgId,
            conversation_id: isValidUuid(conversationId) ? conversationId : null,
            lead_id: isValidUuid(leadId) ? leadId : null,
            agent_id: fleetPlan.agent?.id || null,
            agent_name: fleetPlan.agent?.name || null,
            delegated_from_role: fleetPlan.delegatedFromRole || null,
            hop_count: fleetPlan.hopCount || 0,
            channel,
            provider: aiResult.provider,
            model: aiResult.model,
            intent: fleetPlan.targetRole,
            rag_chunks_count: ragChunksCount,
            memories_count: aiResult.trace?.memoriesCount ?? 0,
            crm_linked: aiResult.trace?.crmLinked ?? Boolean(isValidUuid(leadId)),
            tool_names_used: (aiResult.toolExecutions || []).map((t) => t.tool),
            requires_handoff: aiResult.requiresHumanHandoff,
            latency_ms: aiResult.trace?.latencyMs ?? 0,
            estimated_cost_usd: estCost,
            status: executionStatus,
            execution_mode: 'live',
            error_message: executionError,
            metadata: {
              contextSourcesUsed: aiResult.trace?.contextSourcesUsed || [],
              customerQuestionSnippet: messageText.trim().slice(0, 180),
              replySnippet: aiResult.replyText.trim().slice(0, 200),
              detectedLanguage: aiResult.resolvedPersonality?.detectedCustomerLanguage || customerLang,
              targetResponseLanguage: aiResult.resolvedPersonality?.targetResponseLanguage || customerLang,
              resolvedTone: aiResult.resolvedPersonality?.tone || null,
              handoffReason: aiResult.handoffReason || null,
            },
          })
          .select('id')
          .maybeSingle();
        recordedTraceId = insertedTrace?.id ? String(insertedTrace.id) : null;
      } catch {
        // Non-blocking trace logging
      }

      if (executionStatus !== 'failed') {
        if (effectiveOrgId && messageText.trim().length >= 8) {
          await GovernedMemoryEngine.writeMemory({
            organizationId: effectiveOrgId,
            tier: 'episodic',
            leadId: isValidUuid(leadId) ? leadId : null,
            conversationId,
            memoryKey: `turn.${selectedRole}`,
            content: `[${channel}] Customer asked: "${messageText.trim().slice(0, 140)}". Outcome: ${executionStatus}.`,
            provenanceActor: 'system',
            verified: true,
          }).catch(() => null);
        }
        recordTelemetrySpan({
          correlationId: event.externalMessageId || conversationId,
          organizationId: effectiveOrgId,
          stage: `orchestrator.inbound.${channel}.${selectedRole}`,
          status: executionStatus === 'handoff' ? 'blocked' : 'ok',
          durationMs: aiResult.trace?.latencyMs ?? 0,
        });
        try {
          const profileForGap = await BusinessProfileService.getProfile(effectiveOrgId, userId);
          await KnowledgeGapService.recordFromTurn({
            organizationId: effectiveOrgId,
            channel,
            conversationId,
            traceId: recordedTraceId,
            evaluation: {
              customerMessage: messageText,
              replyText: aiResult.replyText,
              provider: aiResult.provider,
              ragChunksCount,
              requiresHumanHandoff: aiResult.requiresHumanHandoff,
              handoffReason: aiResult.handoffReason,
              toolNamesUsed: (aiResult.toolExecutions || []).map((t) => t.tool),
              profileConfigured: profileForGap.isConfigured,
              servicesCount: profileForGap.services.length,
              faqsCount: profileForGap.faqs.length,
            },
          });
        } catch {
          // Non-blocking knowledge gap evaluation
        }
      }

      if (isValidUuid(leadId) && messageText.trim().length >= 16) {
        try {
          const conciseIntent = `[${channel} ${selectedRole}] Latest inquiry: "${messageText.trim().slice(0, 140)}"${aiResult.requiresHumanHandoff ? ' (Human follow-up requested)' : ''}`;
          const summaryUpdate = supabaseAdmin
            .from('leads')
            .update({
              ai_summary: conciseIntent,
              last_contact_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq('id', leadId);
          await (dbOrgId
            ? summaryUpdate.eq('organization_id', dbOrgId)
            : summaryUpdate.eq('user_id', userId).is('organization_id', null));
        } catch {
          // Non-blocking summary update
        }
      }
    }

    // 9. Central Idempotent Usage Accounting & Telemetry
    const eventId = event.metadata?.eventId;
    if (!isSupabaseAdminConfigured || !dbOrgId) await UsageService.recordUsage({
      userId,
      organizationId: dbOrgId,
      metricType: 'ai_requests',
      quantity: 1,
      idempotencyKey: eventId ? `usage:ai:${eventId}` : undefined,
      metadata: {
        channel,
        role: selectedRole,
        requiresHumanHandoff: aiResult.requiresHumanHandoff,
      },
    });

    if (channel === 'WhatsApp') {
      await UsageService.recordUsage({
        userId,
        organizationId: dbOrgId,
        metricType: 'whatsapp_messages',
        quantity: 1,
        idempotencyKey: eventId ? `usage:wa:${eventId}` : undefined,
      });
    }

    await supabaseAdmin.from('execution_logs').insert({
      user_id: userId,
      organization_id: dbOrgId,
      type: 'ai_reply',
      channel,
      message: `[Agent: ${selectedRole} · ${aiResult.provider}] Responded to ${senderName}. Handoff: ${aiResult.requiresHumanHandoff}`,
    });

    if (
      (channel === 'WhatsApp' || channel === 'Instagram') &&
      isValidUuid(userId) &&
      effectiveOrgId === '215ae89e-80bc-40f8-89e4-5dfd1254ddbe'
    ) {
      await this.syncAdminDemoLead({
        channel,
        phone: resolvedPhone || senderPhone,
        email: resolvedEmail || senderEmail,
        name: resolvedName || senderName,
        externalId: event.metadata?.senderIdentifier,
        messageText,
        conversationId,
      });
    }

    if (!isSupabaseAdminConfigured || !dbOrgId) await UsageService.recordUsage({
      userId,
      organizationId: dbOrgId,
      metricType: 'ai_conversations',
      quantity: 1,
      idempotencyKey: eventId ? `usage:conversation:${eventId}` : undefined,
    });

    return {
      conversationId,
      leadId: leadId || '',
      aiResponse: aiResult,
    };
    }, result => providerOutcome(result.aiResponse));
  }

  /**
   * Helper for direct appointment booking with conflict checking & 24h reminder scheduling
   */
  static async bookAppointment(params: {
    userId: string;
    organizationId?: string | null;
    customerName: string;
    customerPhone?: string | null;
    customerEmail?: string | null;
    serviceName: string;
    startTime: string;
    endTime?: string;
    channel?: 'whatsapp' | 'instagram' | 'messenger' | 'email' | 'web';
  }): Promise<{ success: boolean; appointmentId?: string; error?: string }> {
    const result = await ToolExecutor.executeTool(
      'bookAppointment',
      {
        customerName: params.customerName,
        customerPhone: params.customerPhone,
        customerEmail: params.customerEmail,
        serviceName: params.serviceName,
        startTime: params.startTime,
        endTime: params.endTime || new Date(new Date(params.startTime).getTime() + 45 * 60000).toISOString(),
      },
      {
        userId: params.userId,
        organizationId: params.organizationId,
        actorType: 'ai_agent',
        customerPhone: params.customerPhone,
        customerEmail: params.customerEmail,
      }
    );

    if (result.success && result.data?.appointmentId) {
      try {
        await ReceptionistJobScheduler.scheduleAppointmentReminder({
          organizationId: params.organizationId || params.userId,
          appointmentId: result.data.appointmentId,
          customerName: params.customerName,
          customerPhone: params.customerPhone || null,
          customerEmail: params.customerEmail || null,
          serviceName: params.serviceName,
          startTime: params.startTime,
          channel: params.channel || 'whatsapp',
          hoursNotice: 24,
        });
      } catch (err: any) {
        console.warn('[AIOrchestrator] Reminder schedule error:', err.message);
      }
      return { success: true, appointmentId: result.data.appointmentId };
    }

    return { success: false, error: result.error };
  }

  private static async syncAdminDemoLead(params: {
    channel: 'WhatsApp' | 'Instagram';
    phone?: string;
    email?: string;
    name: string;
    externalId?: string;
    messageText: string;
    conversationId: string | null;
  }): Promise<void> {
    try {
      const cleanPhone = (params.phone || '').trim();
      const digits = cleanPhone.replace(/\D/g, '');
      const cleanName = (params.name || '').trim() || `${params.channel} Support Inquiry`;
      const cleanEmail = params.email?.trim().toLowerCase();
      const cleanExternalId = (params.externalId || '').trim().replace(/^@/, '');
      const snippet = (params.messageText || '').trim().slice(0, 300);
      const isInstagram = params.channel === 'Instagram';
      const noteLine = `[${params.channel} Support] Latest: ${snippet || 'Inbound message'} (Conv: ${params.conversationId || 'pending'})`;

      let existing: {
        id: string;
        full_name: string | null;
        work_email: string | null;
        primary_need: string | null;
      } | null = null;

      if (isInstagram && cleanExternalId) {
        const igPseudoEmail = `${cleanExternalId}@instagram.starxflow.com`;
        const { data } = await supabaseAdmin
          .from('demo_requests')
          .select('id, full_name, work_email, primary_need')
          .eq('work_email', igPseudoEmail)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        existing = data;
      } else if (digits.length >= 7) {
        const { data } = await supabaseAdmin
          .from('demo_requests')
          .select('id, full_name, work_email, primary_need')
          .eq('preferred_contact', 'whatsapp')
          .ilike('phone', `%${digits.slice(-10)}%`)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        existing = data;
      } else if (cleanPhone) {
        const { data } = await supabaseAdmin
          .from('demo_requests')
          .select('id, full_name, work_email, primary_need')
          .eq('preferred_contact', 'whatsapp')
          .eq('phone', cleanPhone)
          .limit(1)
          .maybeSingle();
        existing = data;
      }

      if (existing?.id) {
        const updates: Record<string, any> = { notes: noteLine };
        const isPlaceholderEmail =
          !existing.work_email ||
          existing.work_email.endsWith('@whatsapp.starxflow.com') ||
          existing.work_email.endsWith('@whatsapp.starxflow.local') ||
          existing.work_email.endsWith('@instagram.starxflow.com');
        if (cleanEmail && isPlaceholderEmail) {
          updates.work_email = cleanEmail;
        }
        if (
          cleanName &&
          cleanName !== 'WhatsApp User' &&
          (!existing.full_name || existing.full_name.endsWith('Support Inquiry'))
        ) {
          updates.full_name = cleanName;
        }
        if (snippet && (!existing.primary_need || existing.primary_need.endsWith('Support Inquiry'))) {
          updates.primary_need = snippet;
        }
        await supabaseAdmin.from('demo_requests').update(updates).eq('id', existing.id);
        return;
      }

      const fallbackEmail =
        cleanEmail ||
        (isInstagram
          ? `${cleanExternalId || 'visitor'}@instagram.starxflow.com`
          : `${digits || 'visitor'}@whatsapp.starxflow.com`);
      await supabaseAdmin.from('demo_requests').insert({
        full_name: cleanName,
        work_email: fallbackEmail,
        phone: cleanPhone || null,
        preferred_contact: isInstagram ? 'email' : 'whatsapp',
        business_name: isInstagram ? 'Instagram Inbound Inquiry' : 'WhatsApp Inbound Inquiry',
        business_type: isInstagram ? 'Instagram DM Support' : 'WhatsApp Support',
        business_size: 'Evaluating',
        primary_need: snippet || `${params.channel} Support Inquiry`,
        status: 'new',
        consent_given: true,
        notes: noteLine,
      });
    } catch (err) {
      console.warn('[AIOrchestrator] Non-fatal demo_requests sync failed:', err);
    }
  }
}

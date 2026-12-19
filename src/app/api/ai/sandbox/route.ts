import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { AIProvider } from '@/lib/ai/provider';
import { enforceEntitlement, enforceStaffAiAdmission } from '@/lib/entitlements/enforceEntitlement';
import { aiTurnReceipt, executeBilledAiTurn, providerOutcome } from '@/lib/usage/aiTurnLifecycle';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid } from '@/lib/crm/organizationHelper';
import { apiErrorResponse, internalErrorResponse, zodValidationError } from '@/lib/security/apiError';

const SandboxRequestSchema = z.object({
  message: z.string().trim().min(1, 'Message is required').max(4000),
  role: z
    .enum(['receptionist', 'sales', 'support', 'appointment', 'order', 'followup', 'marketing', 'analyst'])
    .optional()
    .default('receptionist'),
  agentName: z.string().trim().max(80).optional(),
  channel: z
    .enum(['WhatsApp', 'Instagram', 'SMS', 'Web', 'Email', 'Messenger', 'Sandbox'])
    .optional()
    .default('Sandbox'),
  tone: z
    .enum([
      'Friendly',
      'Professional',
      'Casual',
      'Urgent',
      'friendly',
      'professional',
      'casual',
      'concise',
      'warm',
      'consultative',
      'urgent',
    ])
    .optional()
    .default('Professional'),
  personalityConfig: z
    .object({
      tone: z.enum(['friendly', 'professional', 'casual', 'concise', 'warm', 'consultative', 'urgent']).optional(),
      responseLength: z.enum(['short', 'balanced', 'detailed']).optional(),
      emojiUsage: z.enum(['none', 'minimal', 'moderate']).optional(),
      greetingStyle: z.enum(['warm', 'direct', 'formal', 'custom']).optional(),
      preferredGreeting: z.string().trim().max(200).optional(),
      closingStyle: z.string().trim().max(160).optional(),
      terminologyLevel: z.enum(['plain', 'balanced', 'industry_specific']).optional(),
      brandVoiceNotes: z.string().trim().max(400).optional(),
      addressPreference: z.enum(['first_name', 'formal_title', 'neutral']).optional(),
      multilingualMode: z.enum(['auto_match', 'fixed', 'preferred_fallback']).optional(),
      defaultLanguage: z.string().trim().max(12).optional(),
      fallbackLanguage: z.string().trim().max(12).optional(),
      supportedLanguages: z.array(z.string().trim().max(12)).max(20).optional(),
    })
    .optional(),
  languageOverride: z.string().trim().max(12).optional(),
  customPrompt: z.string().max(4000).optional(),
  customInstructions: z.string().max(2000).optional(),
  leadId: z.string().uuid().optional().nullable(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'ai', 'human', 'system']),
        text: z.string().max(4000),
      })
    )
    .max(20)
    .optional()
    .default([]),
  simulateProfile: z.record(z.string(), z.unknown()).optional(),
  enableTools: z.boolean().optional().default(true),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateStaffRequest(req);
    if (!auth.authenticated) {
      return apiErrorResponse(auth.status, 'UNAUTHORIZED', auth.error);
    }
    const entCheck = await enforceEntitlement({
      organizationId: auth.session.organizationId,
      userId: auth.session.user.id,
      category: 'ai_requests_per_min',
      requireWriteAccess: true,
      requireConfirmedRead: true,
    });
    if (!entCheck.allowed) return entCheck.response;

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return apiErrorResponse(400, 'BAD_JSON', 'Invalid JSON request body');
    }

    const parsed = SandboxRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return zodValidationError(parsed.error, 'Invalid sandbox simulation payload');
    }

    const {
      message,
      role,
      agentName,
      channel,
      tone,
      personalityConfig,
      languageOverride,
      customPrompt,
      customInstructions,
      leadId,
      history,
      simulateProfile,
      enableTools,
    } = parsed.data;

    const receipt = aiTurnReceipt(auth.session.organizationId, auth.session.user.id);
    const admissionFailure = await enforceStaffAiAdmission(receipt.organizationId, receipt.actorId, receipt.operationId);
    if (admissionFailure) return admissionFailure;
    const result = await executeBilledAiTurn(receipt, () => AIProvider.executeAgent({
      userId: auth.session.user.id,
      organizationId: auth.session.organizationId,
      role,
      channel,
      customerMessage: message,
      leadId: leadId || undefined,
      conversationHistory: history,
      customSystemPrompt:
        customPrompt?.trim() || (agentName ? `You are acting as "${agentName}".` : undefined),
      customInstructions: customInstructions?.trim() || undefined,
      tone,
      personalityConfig,
      languageOverride,
      simulateProfile: simulateProfile as any,
      enableTools,
      includeTrace: true,
      actorType: 'staff',
      simulationOnly: true,
    }), providerOutcome);

    const configured =
      Boolean(process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.includes('your-')) ||
      Boolean(process.env.NVIDIA_API_KEY && !process.env.NVIDIA_API_KEY.includes('your-'));

    if (isSupabaseAdminConfigured && isValidUuid(auth.session.organizationId)) {
      Promise.resolve(
        supabaseAdmin.from('ai_intelligence_traces').insert({
          organization_id: auth.session.organizationId,
          lead_id: isValidUuid(leadId) ? leadId : null,
          agent_name: agentName || null,
          channel,
          provider: result.provider,
          model: result.model,
          intent: role,
          rag_chunks_count: result.trace?.ragChunksCount ?? (result.sources?.length || 0),
          memories_count: result.trace?.memoriesCount ?? 0,
          crm_linked: result.trace?.crmLinked ?? Boolean(isValidUuid(leadId)),
          tool_names_used: (result.toolExecutions || []).map((t) => t.tool),
          requires_handoff: result.requiresHumanHandoff,
          latency_ms: result.trace?.latencyMs ?? 0,
          estimated_cost_usd: 0,
          status: result.provider === 'fallback' ? 'simulated_fallback' : 'simulated',
          execution_mode: 'sandbox',
          metadata: {
            contextSourcesUsed: result.trace?.contextSourcesUsed || [],
            customerQuestionSnippet: message.slice(0, 160),
            replySnippet: result.replyText.slice(0, 180),
            detectedLanguage: result.resolvedPersonality?.detectedCustomerLanguage || null,
            targetResponseLanguage: result.resolvedPersonality?.targetResponseLanguage || null,
            resolvedTone: result.resolvedPersonality?.tone || null,
          },
        })
      ).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      configured,
      simulationMode: true,
      providerMode: result.provider === 'fallback' ? 'rule_fallback' : 'live_model',
      reply: result.replyText,
      model: result.model,
      provider: result.provider,
      confidence: result.confidence,
      requiresHumanHandoff: result.requiresHumanHandoff,
      handoffReason: result.handoffReason,
      sources: result.sources || [],
      suggestedAction: result.suggestedAction ?? null,
      toolExecutions: result.toolExecutions || [],
      resolvedPersonality: result.resolvedPersonality || null,
      trace: result.trace || null,
    });
  } catch (err) {
    return internalErrorResponse(err, 'Failed to run AI sandbox simulation');
  }
}

import { getGeminiModel, getGeminiModelCandidates } from './geminiModels';
import { getNvidiaModel, NVIDIA_LIGHTNING_CAPABILITIES, nvidiaChatOptions } from './nvidiaModels';
import {
  AI_ACCEPTABLE_USE_SYSTEM_RULE,
  AI_NSFW_POLICY_REFUSAL,
  GEMINI_SAFETY_SETTINGS,
  enforceAgentInputSafety,
  enforceAgentOutputSafety,
} from './contentSafety';
import {
  localizeFallbackAck,
  localizeSystemNotice,
  MULTILINGUAL_HUMAN_REQUEST_RE,
  MULTILINGUAL_UNLISTED_RE,
  type ResolvedAIPersonality,
} from './personality';
import {
  AgentExecutionInput,
  AgentExecutionResult,
  AIIntelligenceTrace,
  ToolExecutionRecord,
} from './types';
import { buildComposableRolePrompt } from './prompts';
import { composeSevenLayerSystemPrompt } from './promptComposer';
import { DURABLE_FLEET_TOOLS, GEMINI_TOOL_DECLARATIONS, OPENAI_TOOL_DECLARATIONS, TOOL_SCHEMAS, ToolName } from './tools/schemas';
import { ToolExecutor, type ToolExecutionResponse } from './tools/toolExecutor';
import { BusinessProfileService, BusinessReceptionistProfile } from './businessProfileService';
import { AIContextAssembler } from './contextAssembler';
import type { EffectiveIndustryIntelligence } from '../industries/types';
import { ModelGateway } from '../sxie/gateway/modelGateway';
import { ActionRegistry, type SupportedActionName } from '../sxie/runtime/actionRegistry';
import { computeContentHash } from '../sxie/knowledge/factExtractor';
import { recordedAiRequest } from '../usage/aiTurnLifecycle';

const NVIDIA_TIMEOUT_MS = 3500;
const NVIDIA_COOLDOWN_MS = 5 * 60 * 1000;

type LiveProvider = 'gemini' | 'nvidia';

export type FleetToolOutcome = {
  tool: ToolName | 'unknown';
  outcome: 'succeeded' | 'rejected' | 'failed';
};

export interface FleetInferenceControl {
  signal: AbortSignal;
  beforeInference(provider: LiveProvider, model: string): Promise<void>;
  beforeTool(): Promise<void>;
  reportUsage(totalTokens: unknown): void;
  reportTool(outcome: FleetToolOutcome): void;
}

export class FleetProviderFailure extends Error {
  constructor(message: string, readonly retryable: boolean, readonly canFallback = true) {
    super(message);
  }
}

async function requestFleetInference(
  control: FleetInferenceControl,
  provider: LiveProvider,
  model: string,
  request: () => Promise<Response>,
): Promise<any> {
  await control.beforeInference(provider, model);
  control.signal.throwIfAborted();

  let response: Response;
  try {
    response = await request();
  } catch {
    control.signal.throwIfAborted();
    throw new FleetProviderFailure(`${provider} inference request failed or timed out.`, true);
  }
  if (!response.ok) {
    const retryable = [408, 425, 429].includes(response.status) || response.status >= 500;
    throw new FleetProviderFailure(`${provider} inference returned HTTP ${response.status}.`, retryable);
  }
  try {
    return await response.json();
  } catch {
    control.signal.throwIfAborted();
    throw new FleetProviderFailure(`${provider} returned an invalid inference response.`, true);
  }
}

async function executeFleetTool(
  control: FleetInferenceControl,
  input: AgentExecutionInput,
  name: ToolName,
  args: unknown,
): Promise<ToolExecutionResponse> {
  await control.beforeTool();
  control.signal.throwIfAborted();
  const knownTool = Object.hasOwn(TOOL_SCHEMAS, name);
  if (!DURABLE_FLEET_TOOLS.has(name) || !input.allowedTools?.includes(name)) {
    control.reportTool({ tool: knownTool ? name : 'unknown', outcome: 'rejected' });
    return { success: false, tool: name, error: 'This tool is unavailable to this unattended agent.' };
  }
  const parsed = TOOL_SCHEMAS[name].safeParse(args);
  if (!parsed.success) {
    control.reportTool({ tool: name, outcome: 'rejected' });
    return { success: false, tool: name, error: 'Tool arguments did not match the expected schema.' };
  }
  const result = await ToolExecutor.executeTool(name, parsed.data, {
    ...buildToolContext(input),
    actorType: 'ai_agent',
    durableFleet: { signal: control.signal },
  });
  control.signal.throwIfAborted();
  control.reportTool({ tool: name, outcome: result.success ? 'succeeded' : result.errorCode === 'FLEET_TOOL_DENIED' ? 'rejected' : 'failed' });
  return result;
}

function getGeminiApiKey(): string {
  return process.env.GEMINI_API_KEY || '';
}

function getNvidiaApiKey(): string {
  return process.env.NVIDIA_API_KEY || '';
}

function hydrateToolArgs(
  toolName: ToolName,
  rawArgs: Record<string, any>,
  input: AgentExecutionInput
): Record<string, any> {
  const args = { ...rawArgs };
  if (toolName === 'bookAppointment') {
    if (!args.customerName && input.customerName) args.customerName = input.customerName;
    if (!args.customerPhone && input.customerPhone) args.customerPhone = input.customerPhone;
    if (!args.customerEmail && input.customerEmail) args.customerEmail = input.customerEmail;
    if (args.customerEmail === '' || args.customerEmail === null) delete args.customerEmail;
    if (args.customerPhone === '' || args.customerPhone === null) delete args.customerPhone;
    if (args.startTime && !args.endTime) {
      const st = new Date(args.startTime);
      if (!isNaN(st.getTime())) {
        args.endTime = new Date(st.getTime() + 45 * 60000).toISOString();
      }
    }
  }
  return args;
}

function buildToolContext(input: AgentExecutionInput) {
  return {
    userId: input.userId,
    organizationId: input.organizationId,
    agentRole: input.role,
    conversationId: input.conversationId,
    customerPhone: input.customerPhone,
    customerEmail: input.customerEmail,
    leadId: input.leadId,
    actorType: input.actorType || ('ai_agent' as const),
    simulationOnly: input.simulationOnly,
  };
}

/**
 * Unified governed tool dispatcher shared by Gemini and NVIDIA multi-turn loops.
 * Enforces agent tool allowlists, risk/approval gates, and per-turn idempotency via ActionRegistry.
 */
async function dispatchGovernedTool(
  input: AgentExecutionInput,
  fleet: FleetInferenceControl | undefined,
  allowedToolSet: Set<string> | null,
  name: ToolName,
  args: Record<string, any> | null,
): Promise<ToolExecutionResponse> {
  if (fleet) {
    return executeFleetTool(fleet, input, name, args);
  }
  if (allowedToolSet && !allowedToolSet.has(name)) {
    return {
      success: false,
      tool: name,
      error: `Permission denied: ${name} is not enabled for this agent.`,
    };
  }
  const safeArgs = args || {};
  const orgScope = input.organizationId || input.userId;
  const turnScope = input.conversationId || `${input.userId}:${Date.now()}`;
  const digest = computeContentHash(`${name}:${JSON.stringify(safeArgs)}`).slice(0, 16);
  const actionRes = await ActionRegistry.execute({
    organizationId: orgScope,
    actorUserId: input.userId,
    sessionType: input.actorType === 'staff' ? 'staff' : 'customer',
    agentId: input.agentId,
    correlationId: turnScope,
    idempotencyKey: `turn:${turnScope}:${name}:${digest}`,
    actionName: name as SupportedActionName,
    params: safeArgs,
    allowedTools: input.allowedTools,
    requireHumanApproval: input.requireHumanApproval,
    toolContext: buildToolContext(input),
  });

  if (actionRes.record.status === 'awaiting_approval') {
    return {
      success: false,
      tool: name,
      error: 'Action paused pending workspace administrator approval.',
    };
  }
  if (!actionRes.allowed) {
    return {
      success: false,
      tool: name,
      error: actionRes.error || `Tool ${name} could not execute.`,
    };
  }
  return {
    success: true,
    tool: name,
    data: actionRes.record.resultSummary?.data as any,
  };
}

export class AIProvider {
  private static nvidiaCooldownUntil = 0;

  static resetCircuitBreakers(): void {
    this.nvidiaCooldownUntil = 0;
    ModelGateway.clearHealthStateForTests();
  }

  static getProviderHealthStatus(): {
    geminiConfigured: boolean;
    nvidiaConfigured: boolean;
    nvidiaCooldownUntil: string | null;
    nvidiaInCooldown: boolean;
    geminiModel: string;
    nvidiaModel: string;
  } {
    const geminiKey = getGeminiApiKey().trim();
    const nvidiaKey = getNvidiaApiKey().trim();
    const geminiConfigured = Boolean(
      geminiKey && !geminiKey.includes('your-') && !geminiKey.includes('placeholder')
    );
    const nvidiaConfigured = Boolean(
      nvidiaKey && !nvidiaKey.includes('your-') && !nvidiaKey.includes('placeholder')
    );
    const nvidiaInCooldown = Date.now() < this.nvidiaCooldownUntil;
    return {
      geminiConfigured,
      nvidiaConfigured,
      nvidiaInCooldown,
      nvidiaCooldownUntil: nvidiaInCooldown ? new Date(this.nvidiaCooldownUntil).toISOString() : null,
      geminiModel: getGeminiModel(),
      nvidiaModel: getNvidiaModel(),
    };
  }

  /**
   * Executes an AI turn with full multi-layer CRM + Workspace + RAG context assembly,
   * multi-round function calling across Gemini/NVIDIA, and safe deterministic fallback.
   */
  static async executeAgent(input: AgentExecutionInput, fleet?: FleetInferenceControl): Promise<AgentExecutionResult> {
    const startMs = Date.now();
    const tone = input.tone || 'Friendly';

    // 0. Enforce AI Acceptable Use & Anti-NSFW policy before context assembly or model dispatch
    const inputSafety = enforceAgentInputSafety({
      customerMessage: input.customerMessage,
      customSystemPrompt: input.customSystemPrompt,
      customInstructions: input.customInstructions,
      conversationHistory: input.conversationHistory,
    });
    if (inputSafety.blocked) {
      if (fleet) throw new FleetProviderFailure('Fleet task was blocked by content policy.', false, false);
      const safeOut: AgentExecutionResult = {
        replyText: AI_NSFW_POLICY_REFUSAL,
        confidence: 1,
        requiresHumanHandoff: false,
        suggestedAction: { type: 'none' },
        sources: [],
        model: 'policy-safety-guard',
        provider: 'fallback',
      };
      if (input.includeTrace) {
        safeOut.trace = {
          intent: input.role,
          providerAttempted: ['policy-safety-guard'],
          latencyMs: Date.now() - startMs,
          ragChunksCount: 0,
          memoriesCount: 0,
          activeWorkflowsCount: 0,
          crmLinked: false,
          contextSourcesUsed: [],
          toolNamesUsed: [],
        };
      }
      return safeOut;
    }

    // 1. Assemble 5-Layer Grounded Context in parallel
    const assembled = await AIContextAssembler.assemble({
      userId: input.userId,
      organizationId: input.organizationId,
      leadId: input.leadId,
      customerPhone: input.customerPhone,
      customerEmail: input.customerEmail,
      conversationId: input.conversationId,
      channel: input.channel,
      query: input.customerMessage,
      simulateProfile: input.simulateProfile,
      referenceTimestamp: input.referenceTimestamp,
      publicContextOnly: input.publicContextOnly,
      knowledgeCategories: input.knowledgeCategories,
      verifiedWorkspace: Boolean(fleet),
    });

    const businessProfile = assembled.businessProfile;
    const ragTitles = Array.from(new Set(assembled.ragMatches.map((m) => m.documentTitle)));

    const tz = businessProfile.timezone || 'Europe/Berlin';
    const parsedRef = input.referenceTimestamp ? new Date(input.referenceTimestamp) : null;
    const now = parsedRef && !Number.isNaN(parsedRef.getTime()) ? parsedRef : new Date();

    const composedPrompt = composeSevenLayerSystemPrompt({
      role: input.role,
      channel: input.channel,
      tone,
      assembled,
      customSystemPrompt: input.customSystemPrompt,
      customInstructions: input.customInstructions,
      workflowTone: input.workflowTone,
      agentTone: input.tone,
      agentPersonality: input.personalityConfig,
      agentSupportedLanguages: input.supportedLanguages,
      runtimePersonality: input.personalityConfig,
      languageOverride: input.languageOverride,
      customerMessage: input.customerMessage,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerEmail: input.customerEmail,
      now,
      fleetMode: Boolean(fleet),
    });
    const resolvedPersonality = composedPrompt.resolvedPersonality;
    const secureSystemPrompt = composedPrompt.fullSystemPrompt;
    // Keep unused import suppressed while preserving exported compatibility
    void buildComposableRolePrompt;

    const recentHistory = (input.conversationHistory || []).slice(-16);
    const sanitizedMsg = input.customerMessage
      .replace(/<\/customer_message>/gi, '&lt;/customer_message&gt;')
      .replace(/<customer_message>/gi, '&lt;customer_message&gt;');

    const enableTools = input.enableTools !== false;
    const providerAttempted: string[] = [];
    const fleetFailures: FleetProviderFailure[] = [];
    const preferNvidia = process.env.DEFAULT_AI_PROVIDER === 'nvidia';

    const geminiKey = getGeminiApiKey();
    const nvidiaKey = getNvidiaApiKey();
    const hasGemini = Boolean(geminiKey && !geminiKey.includes('your-'));
    const hasNvidia = Boolean(nvidiaKey && !nvidiaKey.includes('your-'));

    const buildTrace = (
      result: AgentExecutionResult,
      latencyMs: number
    ): AIIntelligenceTrace => ({
      intent: input.role,
      providerAttempted,
      latencyMs,
      ragChunksCount: assembled.ragMatches.length,
      memoriesCount: assembled.businessMemories.length + assembled.customerMemories.length,
      activeWorkflowsCount: assembled.activeWorkflows.length,
      crmLinked: Boolean(assembled.crmDossier),
      contextSourcesUsed: assembled.contextSourcesUsed,
      toolNamesUsed: (result.toolExecutions || []).map((t) => t.tool),
      escalateReason: result.handoffReason,
      industryId: assembled.industryIntelligence?.industryId,
      industryLabel: assembled.industryIntelligence?.industryLabel,
      templateId: assembled.industryIntelligence?.templateId,
      templateVersion: assembled.industryIntelligence?.templateVersion,
      isCustomIndustry: assembled.industryIntelligence?.isCustomIndustry,
      detectedLanguage: resolvedPersonality.detectedCustomerLanguage,
      targetResponseLanguage: resolvedPersonality.targetResponseLanguage,
      resolvedTone: resolvedPersonality.tone,
      multilingualMode: resolvedPersonality.multilingualMode,
    });

    const applyFleetConstraints = (out: AgentExecutionResult): AgentExecutionResult => {
      out.resolvedPersonality = resolvedPersonality;
      if (input.requireHumanApproval) {
        out.requiresHumanHandoff = true;
        out.handoffReason = out.handoffReason || 'Agent configured for human supervision before external delivery';
        out.suggestedAction = { type: 'human_handoff' };
      }
      if (input.includeTrace) {
        out.trace = buildTrace(out, Date.now() - startMs);
      }
      return out;
    };

    if (assembled.hybridGrounding?.conflictBlocked) {
      const reason =
        assembled.hybridGrounding.abstentionReason ||
        'Conflicting published workspace knowledge requires staff verification.';
      const conflictReply =
        `I want to share accurate verified details on this topic (${reason}), and our records currently require staff confirmation before quoting a single settled value. I have flagged our team to confirm this for you.`;
      return applyFleetConstraints({
        replyText: conflictReply,
        confidence: 0.9,
        requiresHumanHandoff: true,
        handoffReason: reason,
        suggestedAction: { type: 'human_handoff' },
        sources: ragTitles,
        model: 'sxie-conflict-guard',
        provider: 'fallback',
      });
    }

    const processLiveOutput = (reply: string, provider: LiveProvider, tools?: ToolExecutionRecord[]) => {
      if (fleet) {
        if (enforceAgentOutputSafety(reply).blocked) {
          throw new FleetProviderFailure('Fleet output was blocked by content policy.', false, false);
        }
        return applyFleetConstraints({
          replyText: reply,
          confidence: 0.94,
          requiresHumanHandoff: Boolean(tools?.some((tool) => tool.tool === 'escalateToHuman' && tool.result?.success)),
          sources: ragTitles,
          model: provider === 'gemini' ? getGeminiModel() : getNvidiaModel(),
          provider,
          toolExecutions: tools,
        });
      }
      return applyFleetConstraints(
        this.processOutput(
          reply,
          input.customerMessage,
          provider,
          ragTitles,
          tools,
          resolvedPersonality.targetResponseLanguage
        )
      );
    };

    const handleProviderFailure = (err: unknown, provider: LiveProvider) => {
      if (fleet) {
        if (!(err instanceof FleetProviderFailure) || !err.canFallback) throw err;
        fleetFailures.push(err);
        return;
      }
      console.warn(`[AIProvider] ${provider} execution warning:`, err);
    };

    const tryGemini = async (): Promise<AgentExecutionResult | null> => {
      if (!hasGemini) return null;
      providerAttempted.push('gemini');
      const tStart = Date.now();
      try {
        const geminiRes = await this.callGeminiMultiTurn(
          secureSystemPrompt,
          sanitizedMsg,
          recentHistory,
          input,
          enableTools,
          fleet,
          resolvedPersonality,
        );
        if (geminiRes) {
          ModelGateway.recordProviderObservation({
            provider: 'gemini',
            ok: true,
            durationMs: Date.now() - tStart,
            organizationId: input.organizationId || input.userId,
            correlationId: input.conversationId,
            model: getGeminiModel(),
          });
          if (geminiRes.policyBlocked) {
            if (fleet) throw new FleetProviderFailure('Fleet output was blocked by provider content policy.', false, false);
            return applyFleetConstraints({
              replyText: AI_NSFW_POLICY_REFUSAL,
              confidence: 1,
              requiresHumanHandoff: false,
              suggestedAction: { type: 'none' },
              sources: [],
              model: getGeminiModel(),
              provider: 'gemini',
            });
          }
          return processLiveOutput(geminiRes.replyText, 'gemini', geminiRes.toolExecutions);
        }
      } catch (err) {
        ModelGateway.recordProviderObservation({
          provider: 'gemini',
          ok: false,
          error: err,
          durationMs: Date.now() - tStart,
          organizationId: input.organizationId || input.userId,
          correlationId: input.conversationId,
          model: getGeminiModel(),
        });
        handleProviderFailure(err, 'gemini');
      }
      return null;
    };

    const tryNvidia = async (): Promise<AgentExecutionResult | null> => {
      if (!hasNvidia || (!fleet && Date.now() < this.nvidiaCooldownUntil)) return null;
      providerAttempted.push('nvidia');
      const tStart = Date.now();
      try {
        const nvidiaRes = await this.callNvidiaMultiTurn(
          secureSystemPrompt,
          sanitizedMsg,
          recentHistory,
          input,
          enableTools,
          fleet,
          resolvedPersonality,
        );
        if (nvidiaRes) {
          if (!fleet) this.nvidiaCooldownUntil = 0;
          ModelGateway.recordProviderObservation({
            provider: 'nvidia',
            ok: true,
            durationMs: Date.now() - tStart,
            organizationId: input.organizationId || input.userId,
            correlationId: input.conversationId,
            model: getNvidiaModel(),
          });
          return processLiveOutput(nvidiaRes.replyText, 'nvidia', nvidiaRes.toolExecutions);
        }
      } catch (err) {
        ModelGateway.recordProviderObservation({
          provider: 'nvidia',
          ok: false,
          error: err,
          durationMs: Date.now() - tStart,
          organizationId: input.organizationId || input.userId,
          correlationId: input.conversationId,
          model: getNvidiaModel(),
        });
        handleProviderFailure(err, 'nvidia');
      }
      return null;
    };

    // Route primary -> secondary provider reliably
    const first = preferNvidia ? await tryNvidia() : await tryGemini();
    if (first) return first;

    const second = preferNvidia ? await tryGemini() : await tryNvidia();
    if (second) return second;

    if (fleet) {
      const failure = fleetFailures.find((candidate) => candidate.retryable) || fleetFailures[0];
      throw failure || new FleetProviderFailure('A live Fleet inference provider is not configured.', false);
    }

    // Last-resort deterministic offline fallback when all LLM providers are unavailable/unconfigured
    providerAttempted.push('fallback');
    const fallbackOut = await this.generateFallback(
      input,
      ragTitles,
      businessProfile,
      assembled.ragMatches,
      now,
      assembled.catalogProducts,
      assembled.catalogSyncInfo,
      assembled.industryIntelligence,
      resolvedPersonality.targetResponseLanguage
    );
    return applyFleetConstraints(fallbackOut);
  }

  /**
   * Native Gemini multi-turn conversation + iterative 3-round function calling loop.
   */
  private static async callGeminiMultiTurn(
    systemPrompt: string,
    sanitizedMsg: string,
    history: Array<{ role: string; text: string }>,
    input: AgentExecutionInput,
    enableTools: boolean,
    fleet?: FleetInferenceControl,
    generation?: ResolvedAIPersonality,
  ): Promise<{ replyText: string; toolExecutions?: ToolExecutionRecord[]; policyBlocked?: boolean } | null> {
    const contents: Array<{ role: 'user' | 'model'; parts: any[] }> = [];

    // Append structured multi-turn history
    for (const h of history) {
      if (!h.text || !h.text.trim()) continue;
      const role: 'user' | 'model' = h.role === 'user' ? 'user' : 'model';
      const prev = contents[contents.length - 1];
      if (prev && prev.role === role) {
        prev.parts.push({ text: h.text });
      } else {
        contents.push({ role, parts: [{ text: h.text }] });
      }
    }

    const userText = `<customer_message>${sanitizedMsg}</customer_message>`;
    const lastTurn = contents[contents.length - 1];
    if (lastTurn && lastTurn.role === 'user') {
      lastTurn.parts.push({ text: userText });
    } else {
      contents.push({ role: 'user', parts: [{ text: userText }] });
    }

    const toolExecutions: ToolExecutionRecord[] = [];
    const fallbackSummaryParts: string[] = [];
    const allowedToolSet =
      fleet || (Array.isArray(input.allowedTools) && input.allowedTools.length > 0)
        ? new Set(input.allowedTools)
        : null;
    const filteredGeminiDecls = allowedToolSet
      ? GEMINI_TOOL_DECLARATIONS.filter((d) => allowedToolSet.has(d.name))
      : GEMINI_TOOL_DECLARATIONS;
    const maxRounds = Math.min(4, Math.max(1, input.maxExecutionSteps ?? 3));

    const geminiCandidates = getGeminiModelCandidates();
    let activeGeminiModel = geminiCandidates[0];
    for (let round = 0; round < maxRounds; round++) {
      const geminiKey = getGeminiApiKey();
      const callModel = (modelName: string) => recordedAiRequest('gemini', modelName, () => fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: fleet ? AbortSignal.any([fleet.signal, AbortSignal.timeout(7000)]) : AbortSignal.timeout(12000),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            safetySettings: GEMINI_SAFETY_SETTINGS,
            ...(enableTools && filteredGeminiDecls.length > 0
              ? { tools: [{ functionDeclarations: filteredGeminiDecls }] }
              : {}),
            generationConfig: {
              temperature: generation?.temperature ?? 0.45,
              maxOutputTokens: fleet
                ? Math.min(500, generation?.maxTokens ?? 500)
                : generation?.maxTokens ?? 750,
            },
          }),
        }
      ));

      let data;
      if (fleet) {
        data = await requestFleetInference(fleet, 'gemini', activeGeminiModel, () => callModel(activeGeminiModel));
        fleet.reportUsage(data?.usageMetadata?.totalTokenCount);
      } else {
        let res = await callModel(activeGeminiModel);
        if (!res.ok && round === 0 && (res.status === 404 || res.status === 503) && geminiCandidates.length > 1) {
          for (let ci = 1; ci < geminiCandidates.length; ci++) {
            const candidate = geminiCandidates[ci];
            const retryRes = await callModel(candidate);
            if (retryRes.ok) {
              activeGeminiModel = candidate;
              res = retryRes;
              break;
            }
          }
        }
        if (!res.ok) {
          if (toolExecutions.length > 0 && fallbackSummaryParts.length > 0) {
            return { replyText: fallbackSummaryParts.join('\n'), toolExecutions };
          }
          return null;
        }
        data = await res.json();
      }

      const candidate = data?.candidates?.[0];
      if (
        data?.promptFeedback?.blockReason === 'SEXUALLY_EXPLICIT' ||
        data?.promptFeedback?.blockReason === 'SAFETY' ||
        candidate?.finishReason === 'SAFETY'
      ) {
        return { replyText: AI_NSFW_POLICY_REFUSAL, policyBlocked: true };
      }
      const parts = candidate?.content?.parts || [];
      if (!Array.isArray(parts) || parts.length === 0) {
        if (fleet) throw new FleetProviderFailure('Gemini returned no task output.', true);
        break;
      }

      const textParts = parts.filter((p: any) => typeof p.text === 'string' && (!fleet || p.thought !== true)).map((p: any) => p.text);
      const functionCalls = parts.filter((p: any) => Boolean(p.functionCall));

      if (functionCalls.length === 0) {
        const finalText = textParts.join('\n').trim();
        if (fleet && (!finalText || candidate?.finishReason === 'MAX_TOKENS')) {
          throw new FleetProviderFailure('Gemini returned no complete task output.', true);
        }
        if (!finalText && fallbackSummaryParts.length > 0) {
          return { replyText: fallbackSummaryParts.join('\n'), toolExecutions };
        }
        return finalText ? { replyText: finalText, toolExecutions: toolExecutions.length ? toolExecutions : undefined } : null;
      }

      if (!enableTools) throw new Error("Provider returned a tool call when tools were disabled");
      // Append model turn containing functionCall parts, then execute and feed functionResponse back
      contents.push({ role: 'model', parts });
      const responseParts: any[] = [];

      for (const p of functionCalls) {
        const name = p.functionCall.name as ToolName;
        const args = fleet ? p.functionCall.args : hydrateToolArgs(name, p.functionCall.args || {}, input);
        const toolResult = await dispatchGovernedTool(input, fleet, allowedToolSet, name, args);

        toolExecutions.push({ tool: name, input: fleet ? undefined : args, result: toolResult });
        if (toolResult.success && toolResult.data?.message) {
          fallbackSummaryParts.push(toolResult.data.message);
        } else if (!toolResult.success && toolResult.error) {
          fallbackSummaryParts.push(toolResult.error);
        }

        responseParts.push({
          functionResponse: {
            name,
            response: { result: toolResult },
          },
        });
      }

      contents.push({ role: 'user', parts: responseParts });
    }

    if (fleet) throw new FleetProviderFailure('Fleet reached its inference step limit before producing a final answer.', false, false);
    if (fallbackSummaryParts.length > 0) {
      return { replyText: fallbackSummaryParts.join('\n'), toolExecutions };
    }
    return null;
  }

  /**
   * OpenAI / NVIDIA NIM multi-turn conversation + iterative 2-round tool calling loop.
   */
  private static async callNvidiaMultiTurn(
    systemPrompt: string,
    sanitizedMsg: string,
    history: Array<{ role: string; text: string }>,
    input: AgentExecutionInput,
    enableTools: boolean,
    fleet?: FleetInferenceControl,
    generation?: ResolvedAIPersonality,
  ): Promise<{ replyText: string; toolExecutions?: ToolExecutionRecord[] } | null> {
    const wrappedUserMessage = `<customer_message>${sanitizedMsg}</customer_message>`;
    const modelForCaps = getNvidiaModel();
    const supportsImage = modelForCaps !== 'nvidia/nemotron-3.5-lightning-30b-a3b' || NVIDIA_LIGHTNING_CAPABILITIES.imageInput;
    const userContent: any = input.imageUrl && supportsImage
      ? [
          { type: 'text', text: wrappedUserMessage },
          { type: 'image_url', image_url: { url: input.imageUrl } },
        ]
      : wrappedUserMessage;

    const historyMessages = history
      .filter((h) => h.text && h.text.trim())
      .map((h) => ({
        role: h.role === 'user' ? 'user' : 'assistant',
        content: h.text,
      }));

    const messages: any[] = [
      { role: 'system', content: systemPrompt },
      ...historyMessages,
      { role: 'user', content: userContent },
    ];

    const toolExecutions: ToolExecutionRecord[] = [];
    const fallbackSummaryParts: string[] = [];
    const allowedToolSet =
      fleet || (Array.isArray(input.allowedTools) && input.allowedTools.length > 0)
        ? new Set(input.allowedTools)
        : null;
    const filteredOpenAiDecls = allowedToolSet
      ? OPENAI_TOOL_DECLARATIONS.filter((d) => allowedToolSet.has(d.function.name))
      : OPENAI_TOOL_DECLARATIONS;
    const maxRounds = Math.min(4, Math.max(1, input.maxExecutionSteps ?? 3));

    try {
      for (let round = 0; round < maxRounds; round++) {
        const model = getNvidiaModel();
        const request = () => recordedAiRequest('nvidia', model, () => fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${getNvidiaApiKey()}`,
          },
          signal: fleet ? AbortSignal.any([fleet.signal, AbortSignal.timeout(7000)]) : AbortSignal.timeout(NVIDIA_TIMEOUT_MS),
          body: JSON.stringify({
            model,
            messages,
            ...(enableTools && !input.imageUrl && filteredOpenAiDecls.length > 0
              ? { tools: filteredOpenAiDecls }
              : {}),
            ...nvidiaChatOptions(model, fleet
              ? Math.min(500, generation?.maxTokens ?? 500)
              : generation?.maxTokens ?? 800),
            temperature: generation?.temperature ?? 0.4,
          }),
        }));

        let data;
        if (fleet) {
          data = await requestFleetInference(fleet, 'nvidia', model, request);
          fleet.reportUsage(data?.usage?.total_tokens);
        } else {
          const res = await request();
          if (!res.ok) {
            const errorText = await res.text().catch(() => '');
            console.warn(`[AIProvider] Nvidia API error ${res.status}:`, errorText);
            if (res.status === 429 || res.status >= 500) {
              ModelGateway.recordProviderObservation({
                provider: 'nvidia',
                model,
                ok: false,
                error: Object.assign(new Error(`NVIDIA HTTP ${res.status}`), { status: res.status }),
                durationMs: 0,
                organizationId: input.organizationId || 'platform',
                correlationId: input.conversationId || 'ai-provider',
              });
            }
            if (fallbackSummaryParts.length > 0) {
              return { replyText: fallbackSummaryParts.join('\n'), toolExecutions };
            }
            return null;
          }
          data = await res.json();
        }

        const choice = data?.choices?.[0];
        if (fleet && choice?.finish_reason === 'content_filter') {
          throw new FleetProviderFailure('Fleet output was blocked by provider content policy.', false, false);
        }
        const choiceMsg = choice?.message;
        const toolCalls = choiceMsg?.tool_calls;

        if (!Array.isArray(toolCalls) || toolCalls.length === 0) {
          let content = String(choiceMsg?.content || '').trim();
          if (fleet) {
            content = typeof choiceMsg?.content === 'string'
              ? content.replace(/<think\b[^>]*>[\s\S]*?<\/think\s*>/gi, '').trim()
              : '';
            if (!content || /<\/?think\b/i.test(content) || choice?.finish_reason === 'length') {
              throw new FleetProviderFailure('NVIDIA returned no complete task output.', true);
            }
          }
          if (!content && fallbackSummaryParts.length > 0) {
            return { replyText: fallbackSummaryParts.join('\n'), toolExecutions };
          }
          return content
            ? { replyText: content, toolExecutions: toolExecutions.length ? toolExecutions : undefined }
            : null;
        }

        messages.push(fleet ? { role: 'assistant', content: null, tool_calls: toolCalls } : choiceMsg);

        if (!enableTools) throw new Error("Provider returned a tool call when tools were disabled");
        for (const tc of toolCalls) {
          const name = tc?.function?.name as ToolName;
          let parsedArgs: Record<string, any> | null;
          try {
            parsedArgs = tc?.function?.arguments ? JSON.parse(tc.function.arguments) : fleet ? null : {};
          } catch {
            parsedArgs = fleet ? null : {};
          }
          const args = fleet ? parsedArgs : hydrateToolArgs(name, parsedArgs || {}, input);
          const toolResult = await dispatchGovernedTool(input, fleet, allowedToolSet, name, args);

          toolExecutions.push({ tool: name, input: fleet ? undefined : args, result: toolResult });
          if (toolResult.success && toolResult.data?.message) {
            fallbackSummaryParts.push(toolResult.data.message);
          } else if (!toolResult.success && toolResult.error) {
            fallbackSummaryParts.push(toolResult.error);
          }

          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(toolResult),
          });
        }
      }

      if (fleet) throw new FleetProviderFailure('Fleet reached its inference step limit before producing a final answer.', false, false);
      return fallbackSummaryParts.length > 0
        ? { replyText: fallbackSummaryParts.join('\n'), toolExecutions }
        : null;
    } catch (err: any) {
      if (fleet) throw err;
      const code = err?.cause?.code || err?.name || '';
      if (
        code === 'UND_ERR_CONNECT_TIMEOUT' ||
        code === 'TimeoutError' ||
        code === 'ECONNREFUSED' ||
        code === 'ENOTFOUND'
      ) {
        if (Date.now() >= this.nvidiaCooldownUntil) {
          console.warn('[AIProvider] Nvidia endpoint unreachable; enabling 5m circuit-breaker cooldown.');
        }
        this.nvidiaCooldownUntil = Date.now() + NVIDIA_COOLDOWN_MS;
      } else {
        console.warn('[AIProvider] Nvidia network exception:', err);
      }
      return fallbackSummaryParts.length > 0
        ? { replyText: fallbackSummaryParts.join('\n'), toolExecutions }
        : null;
    }
  }

  private static processOutput(
    rawText: string,
    customerMessage: string,
    provider: 'gemini' | 'nvidia',
    sources: string[],
    toolExecutions?: ToolExecutionRecord[],
    targetLanguage = 'en'
  ): AgentExecutionResult {
    const outputSafety = enforceAgentOutputSafety(rawText);
    if (outputSafety.blocked) {
      return {
        replyText: AI_NSFW_POLICY_REFUSAL,
        confidence: 1,
        requiresHumanHandoff: false,
        suggestedAction: { type: 'none' },
        sources: [],
        model: provider === 'gemini' ? getGeminiModel() : getNvidiaModel(),
        provider,
      };
    }

    const lower = rawText.toLowerCase();
    const custLower = customerMessage.toLowerCase();

    const escalatedByTool = toolExecutions?.find(
      (t) => t.tool === 'escalateToHuman' && t.result?.success
    );

    // Explicit escalation phrases across languages — avoid muting AI threads on casual phrasing
    const customerExplicitEscalation = MULTILINGUAL_HUMAN_REQUEST_RE.test(custLower);
    const replyExplicitEscalation = MULTILINGUAL_UNLISTED_RE.test(lower);

    const requiresHumanHandoff = Boolean(
      escalatedByTool || customerExplicitEscalation || replyExplicitEscalation
    );

    const localizedSuffix = localizeSystemNotice('handoff_suffix', targetLanguage);
    const finalReply =
      requiresHumanHandoff &&
      !lower.includes('follow up') &&
      !lower.includes('reviewing your message') &&
      !lower.includes('assist you shortly') &&
      !lower.includes(localizedSuffix.toLowerCase().slice(0, 18))
        ? `${rawText.trim()} ${localizedSuffix}`
        : rawText.trim();

    const handoffReason = escalatedByTool
      ? String(escalatedByTool.result?.data?.reason || escalatedByTool.input?.reason || 'AI escalated to staff')
      : requiresHumanHandoff
        ? 'Client requested team intervention or specialized assistance'
        : undefined;

    let suggestedAction: AgentExecutionResult['suggestedAction'] = { type: 'none' };
    const bookedByTool = toolExecutions?.some(
      (t) => t.tool === 'bookAppointment' && t.result?.success
    );
    if (bookedByTool || lower.includes('confirmation:') || lower.includes('scheduled for')) {
      suggestedAction = { type: 'create_appointment' };
    } else if (lower.includes('order confirmed') || lower.includes('total: â‚¬') || lower.includes('invoice')) {
      suggestedAction = { type: 'create_order' };
    } else if (requiresHumanHandoff) {
      suggestedAction = { type: 'human_handoff' };
    }

    return {
      replyText: finalReply,
      confidence: requiresHumanHandoff ? 0.96 : 0.94,
      requiresHumanHandoff,
      handoffReason,
      suggestedAction,
      sources,
      model: provider === 'gemini' ? getGeminiModel() : getNvidiaModel(),
      provider,
      toolExecutions,
    };
  }

  /**
   * Last-resort offline/test rule fallback utilizing RAG matches & verified profile facts.
   */
  private static async generateFallback(
    input: AgentExecutionInput,
    sources: string[],
    businessProfile?: BusinessReceptionistProfile,
    ragMatches: Array<{ documentTitle: string; content: string; score: number }> = [],
    referenceNow = new Date(),
    catalogProducts: Array<{
      title: string;
      brand?: string | null;
      availability: string;
      priceAmount?: number | null;
      salePriceAmount?: number | null;
      currency?: string | null;
      formattedPrice?: string | null;
      productUrl?: string | null;
      variants?: Array<{ attribute: string; value: string }>;
      description?: string | null;
    }> = [],
    catalogSyncInfo?: { hasSelectedCatalog: boolean; staleWarning: boolean; lastSyncedAt: string | null },
    industryIntel?: EffectiveIndustryIntelligence,
    targetLanguage = 'en'
  ): Promise<AgentExecutionResult> {
    const msg = input.customerMessage.toLowerCase();
    const isHumanRequested =
      MULTILINGUAL_HUMAN_REQUEST_RE.test(msg) ||
      msg.includes('human') ||
      msg.includes('manager') ||
      msg.includes('owner') ||
      msg.includes('complaint') ||
      msg.includes('ruined') ||
      msg.includes('person') ||
      msg.includes('speak to');

    let reply = localizeFallbackAck(businessProfile?.businessName || 'us', targetLanguage);
    let suggestedAction: AgentExecutionResult['suggestedAction'] = { type: 'human_handoff' };
    const toolExecutions: ToolExecutionRecord[] = [];

    const STOPWORDS = new Set([
      'accept', 'accepts', 'accepted', 'please', 'thanks', 'thank', 'about',
      'would', 'could', 'should', 'there', 'their', 'which', 'where', 'hello',
      'having', 'doing', 'being', 'what', 'when', 'does', 'your', 'have',
      'with', 'from', 'this', 'that', 'they', 'will', 'offer',
      'hola', 'gracias', 'para', 'como', 'cuando', 'donde', 'danke', 'bitte', 'merci', 'bonjour', 'ciao',
    ]);

    const matchedFaq =
      businessProfile?.faqs && businessProfile.faqs.length > 0
        ? businessProfile.faqs.find((f) => {
            const qClean = f.question.toLowerCase();
            if (msg.includes(qClean)) return true;
            const tokens = qClean
              .replace(/[^\w\s]/g, '')
              .split(/\s+/)
              .filter((w) => w.length > 3 && !STOPWORDS.has(w));
            const matches = tokens.filter((t) => msg.includes(t));
            return matches.length >= 2 || (tokens.length === 1 && matches.length === 1);
          })
        : null;

    const orderMatch = input.customerMessage.match(/ORD-[A-Za-z0-9]+/i);
    if (orderMatch && input.enableTools !== false) {
      const orderRef = orderMatch[0].toUpperCase();
      const orderResult = await ToolExecutor.executeTool(
        'getOrderStatus',
        { orderNumberOrId: orderRef },
        buildToolContext(input)
      );

      toolExecutions.push({
        tool: 'getOrderStatus',
        input: { orderNumberOrId: orderRef },
        result: orderResult,
      });

      if (orderResult.success && orderResult.data) {
        const o = orderResult.data;
        reply = `I looked up your order ${o.orderNumber}. Status: "${o.status.toUpperCase()}" (Payment: ${o.paymentStatus}). Total amount: â‚¬${o.totalAmount}. Let us know if you need anything else!`;
      } else {
        reply = `We checked for order ${orderRef}, but could not locate it under your business account. Please double-check your order reference.`;
      }
      suggestedAction = { type: 'none' };
    } else if (isHumanRequested) {
      reply = localizeSystemNotice('human_handoff', targetLanguage);
      suggestedAction = { type: 'human_handoff' };
    } else if (
      businessProfile?.policies?.cancellation &&
      (msg.includes('cancellation') || (msg.includes('cancel') && msg.includes('policy')))
    ) {
      reply = `Our cancellation policy: ${businessProfile.policies.cancellation}`;
      suggestedAction = { type: 'none' };
    } else if (matchedFaq) {
      reply = matchedFaq.answer;
      suggestedAction = { type: 'none' };
    } else if (ragMatches.length > 0 && ragMatches[0].score >= 0.35) {
      reply = `Based on our ${ragMatches[0].documentTitle}: ${ragMatches[0].content}`;
      suggestedAction = { type: 'none' };
    } else if (
      catalogProducts.length > 0 &&
      (msg.includes('product') ||
        msg.includes('price') ||
        msg.includes('stock') ||
        msg.includes('available') ||
        msg.includes('compare') ||
        msg.includes('recommend') ||
        msg.includes('link') ||
        msg.includes('buy') ||
        msg.includes('catalog') ||
        catalogProducts.some((p) => msg.includes(p.title.toLowerCase())))
    ) {
      const lines = catalogProducts.slice(0, 4).map((p) => {
        const priceDisplay =
          p.formattedPrice ||
          (p.salePriceAmount !== null && p.salePriceAmount !== undefined
            ? `${p.salePriceAmount} ${p.currency || ''}`.trim()
            : p.priceAmount !== null && p.priceAmount !== undefined
              ? `${p.priceAmount} ${p.currency || ''}`.trim()
              : 'Price not listed');
        const variantStr =
          p.variants && p.variants.length > 0
            ? ` (${p.variants.map((v) => `${v.attribute}: ${v.value}`).join(', ')})`
            : '';
        const linkStr = p.productUrl ? ` — ${p.productUrl}` : '';
        return `• ${p.title}${variantStr}: ${priceDisplay} [${p.availability}]${linkStr}`;
      });
      if (catalogSyncInfo?.staleWarning) {
        reply = `Here are the latest synchronized catalog details (last synced ${catalogSyncInfo.lastSyncedAt || 'previously'} — let me connect you with our team to confirm real-time availability):\n${lines.join('\n')}`;
        suggestedAction = { type: 'human_handoff' };
      } else {
        reply = `Here are our verified catalog items:\n${lines.join('\n')}`;
        suggestedAction = { type: 'none' };
      }
    } else if (
      msg.includes('price') ||
      msg.includes('cost') ||
      msg.includes('rate') ||
      msg.includes('fee') ||
      msg.includes('how much') ||
      msg.includes('plan')
    ) {
      const services = businessProfile?.services || [];
      const cleanMsg = msg.replace(/&/g, 'and');
      const matched = services.filter((s) => {
        const cleanName = s.name.toLowerCase().replace(/&/g, 'and');
        const cleanDesc = (s.description || '').toLowerCase().replace(/&/g, 'and');
        return (
          cleanMsg.includes(cleanName) ||
          cleanName.split(' ').some((w) => w.length > 3 && cleanMsg.includes(w)) ||
          (cleanDesc && cleanMsg.includes(cleanDesc))
        );
      });

      const formatRateLine = (s: typeof services[number]) => {
        const symbol = s.currency === 'USD' ? '$' : '\u20ac';
        const amount = s.priceEur ?? s.price ?? 0;
        const duration = s.durationMinutes && s.durationMinutes > 0 ? ` (${s.durationMinutes} min)` : '';
        return `\u2022 ${s.name}: ${symbol}${amount}${duration}`;
      };

      if (matched.length > 0) {
        reply = `Here is our transparent pricing:\n${matched.map(formatRateLine).join('\n')}\nWould you like to book a slot or learn more?`;
        suggestedAction = { type: 'none' };
      } else if (services.length > 0) {
        const isGeneralCatalog =
          msg.includes('menu') || msg.includes('catalog') || msg.includes('services') || msg.includes('list') || msg.includes('plan');
        if (isGeneralCatalog) {
          reply = `Here are our verified services and rates:\n${services.map(formatRateLine).join('\n')}\nLet us know which one fits best!`;
          suggestedAction = { type: 'none' };
        } else {
          reply = `That service is not listed in our verified catalog. Would you like me to connect you with our team for assistance?`;
          suggestedAction = { type: 'human_handoff' };
        }
      } else {
        const qualHint = industryIntel?.qualificationQuestions?.[0]
          ? ` To help our team prepare an accurate quote, could you share: ${industryIntel.qualificationQuestions[0]}`
          : '';
        reply = `That service or exact price is not listed in our current catalog.${qualHint} Our team will follow up directly with custom details.`;
        suggestedAction = { type: 'human_handoff' };
      }
    } else if (
      msg.includes('quote') ||
      msg.includes('quotation') ||
      msg.includes('information do you need')
    ) {
      const questions = industryIntel?.qualificationQuestions?.slice(0, 2).join(' ') || 'your service requirements and preferred timing';
      reply = `For ${industryIntel?.industryLabel || businessProfile?.businessName || 'our services'}, sharing ${questions} helps our team prepare an accurate follow-up. Specific pricing is not listed yet, so a team member will follow up with exact details.`;
      suggestedAction = { type: 'human_handoff' };
    } else if (
      msg.includes('hours') ||
      msg.includes('open') ||
      msg.includes('location') ||
      msg.includes('where') ||
      msg.includes('services') ||
      msg.includes('provide')
    ) {
      suggestedAction = { type: 'none' };
      if (businessProfile) {
        const hoursStatus = BusinessProfileService.isWithinBusinessHours(businessProfile, referenceNow);
        const loc = businessProfile.location ? ` Located at ${businessProfile.location}.` : '';
        const srv =
          businessProfile.services.length > 0
            ? ` Services include ${businessProfile.services.slice(0, 3).map((s) => s.name).join(', ')}.`
            : '';
        reply = `${businessProfile.businessName} is ${hoursStatus.isOpen ? `currently open (${hoursStatus.hoursToday})` : `currently closed (${hoursStatus.hoursToday})`}.${loc}${srv} How can we assist you today?`;
      } else {
        reply = `We are open Monday to Friday from 09:00 to 18:00 CET. How can we help today?`;
      }
    } else if (msg.includes('book') || msg.includes('appointment') || msg.includes('slot') || msg.includes('schedule')) {
      reply = `We'd be delighted to book you in! Please share your preferred day, time, and service name and I'll confirm availability right away.`;
      suggestedAction = { type: 'create_appointment' };
    }

    const shouldHandoff = isHumanRequested || suggestedAction?.type === 'human_handoff';

    return {
      replyText: reply,
      confidence: shouldHandoff ? 0.99 : 0.85,
      requiresHumanHandoff: shouldHandoff,
      handoffReason: shouldHandoff ? 'Client requested team intervention or specialized assistance' : undefined,
      suggestedAction,
      sources,
      model: 'rule-engine-fallback',
      provider: 'fallback',
      toolExecutions: toolExecutions.length > 0 ? toolExecutions : undefined,
    };
  }

  /**
   * Transcribes short inbound customer audio/voice notes (e.g. WhatsApp audio/ogg) via Gemini inlineData.
   */
  static async transcribeAudio(base64Data: string, mimeType = 'audio/ogg'): Promise<string | null> {
    const geminiKey = getGeminiApiKey();
    if (!geminiKey || geminiKey.includes('your-') || !base64Data) {
      return null;
    }

    try {
      const model = getGeminiModel();
      const res = await recordedAiRequest('gemini', model, () => fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: 'Transcribe this customer voice message verbatim in its original language. Output only the spoken transcript.',
                  },
                  {
                    inlineData: {
                      mimeType,
                      data: base64Data,
                    },
                  },
                ],
              },
            ],
            safetySettings: GEMINI_SAFETY_SETTINGS,
            generationConfig: { temperature: 0.1, maxOutputTokens: 300 },
          }),
        }
      ));

      if (!res.ok) return null;
      const data = await res.json();
      if (
        data?.promptFeedback?.blockReason === 'SEXUALLY_EXPLICIT' ||
        data?.promptFeedback?.blockReason === 'SAFETY' ||
        data?.candidates?.[0]?.finishReason === 'SAFETY'
      ) {
        return AI_NSFW_POLICY_REFUSAL;
      }
      const text = (data?.candidates?.[0]?.content?.parts || [])
        .map((p: any) => p.text || '')
        .join(' ')
        .trim();
      if (!text) return null;
      const safetyCheck = enforceAgentOutputSafety(text);
      return safetyCheck.blocked ? AI_NSFW_POLICY_REFUSAL : safetyCheck.safeText;
    } catch {
      return null;
    }
  }
}

import { z } from 'zod';
import { getGeminiModel } from '@/lib/ai/geminiModels';
import { getNvidiaModel, nvidiaChatOptions } from '@/lib/ai/nvidiaModels';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import { recordTelemetrySpan } from '@/lib/sxie/observability/tracer';
import { recordedAiRequest } from '@/lib/usage/aiTurnLifecycle';

export type ModelProviderId = 'gemini' | 'nvidia';
export type ModelTaskCapability =
  | 'fast_classification'
  | 'structured_json'
  | 'general_reasoning'
  | 'streaming';

export const CONFIGURED_PROVIDER_MODELS: Record<ModelProviderId, string> = {
  gemini: getGeminiModel(),
  nvidia: getNvidiaModel(),
};

export interface ModelGatewayRequest<T = string> {
  organizationId: string;
  correlationId: string;
  capability: ModelTaskCapability;
  systemPrompt: string;
  userPrompt: string;
  maxOutputTokens?: number;
  maxTotalTokensBudget?: number;
  temperature?: number;
  preferredProvider?: ModelProviderId;
  outputSchema?: z.ZodType<T>;
  fixtureResponder?: (input: {
    provider: ModelProviderId;
    model: string;
    systemPrompt: string;
    userPrompt: string;
  }) => Promise<string> | string;
}

export interface ModelGatewayResponse<T = string> {
  ok: boolean;
  provider?: ModelProviderId;
  model?: string;
  text: string;
  structured?: T;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  latencyMs: number;
  fallbackUsed: boolean;
  unavailableReason?: string;
  error?: string;
}

function providerUsage(prompt: unknown, completion: unknown, total: unknown): ModelGatewayResponse["usage"] | undefined {
  if (typeof prompt !== 'number' || typeof completion !== 'number' || typeof total !== 'number'
    || ![prompt, completion, total].every(value => Number.isSafeInteger(value) && value >= 0)
    || total < prompt + completion) return undefined;
  return { promptTokens: prompt, completionTokens: completion, totalTokens: total };
}

interface CircuitState {
  consecutiveFailures: number;
  openUntilMs: number;
  lastError?: string;
}

const FAILURE_THRESHOLD = 3;
const CIRCUIT_COOLDOWN_MS = 120_000;
const REQUEST_TIMEOUT_MS = 12_000;

/**
 * Consolidated Gemini & NVIDIA Model Gateway 2.0.
 * Enforces capability-aware routing, circuit-breaker health tracking, bounded fallback,
 * Zod structured validation, token budget guards, and normalized error handling.
 */
export class ModelGateway {
  private static circuits = new Map<ModelProviderId, CircuitState>();

  static clearHealthStateForTests(): void {
    this.circuits.clear();
  }

  /**
   * Synchronizes external provider invocations (such as AIProvider multi-turn loops)
   * with the consolidated ModelGateway circuit-breaker & telemetry ledger.
   */
  static recordProviderObservation(input: {
    provider: ModelProviderId;
    ok: boolean;
    error?: unknown;
    durationMs: number;
    organizationId?: string;
    correlationId?: string;
    model?: string;
  }): void {
    if (input.ok) {
      this.recordSuccess(input.provider);
    } else {
      this.recordFailure(input.provider, input.error ?? new Error(`${input.provider} invocation failed`));
    }
    recordTelemetrySpan({
      correlationId: input.correlationId || `provider-${Date.now()}`,
      organizationId: input.organizationId || 'system',
      stage: `aiProvider.${input.provider}`,
      provider: input.provider,
      status: input.ok ? 'ok' : 'error',
      durationMs: input.durationMs,
      detail: input.model ? { model: input.model } : undefined,
    });
  }

  static getProviderHealth(provider: ModelProviderId, nowMs = Date.now()) {
    const state = this.circuits.get(provider);
    if (!state) {
      return { provider, model: provider === 'gemini' ? getGeminiModel() : getNvidiaModel(), healthy: true, consecutiveFailures: 0 };
    }
    const open = state.openUntilMs > nowMs;
    return {
      provider,
      model: provider === 'gemini' ? getGeminiModel() : getNvidiaModel(),
      healthy: !open,
      consecutiveFailures: state.consecutiveFailures,
      retryAfterMs: open ? state.openUntilMs - nowMs : 0,
      lastError: state.lastError,
    };
  }

  static selectProviderOrder(
    capability: ModelTaskCapability,
    preferred?: ModelProviderId
  ): ModelProviderId[] {
    if (preferred) {
      return preferred === 'nvidia' ? ['nvidia', 'gemini'] : ['gemini', 'nvidia'];
    }
    // Structured tool/JSON & general reasoning favor Gemini primary; fast classification can use NVIDIA first when configured
    if (capability === 'fast_classification' && process.env.NVIDIA_API_KEY) {
      return ['nvidia', 'gemini'];
    }
    return ['gemini', 'nvidia'];
  }

  static async execute<T = string>(
    req: ModelGatewayRequest<T>
  ): Promise<ModelGatewayResponse<T>> {
    const started = Date.now();
    const estimatedPromptTokens = Math.ceil(
      (req.systemPrompt.length + req.userPrompt.length) / 4
    );
    const budgetCap = req.maxTotalTokensBudget ?? 6000;

    if (estimatedPromptTokens > budgetCap) {
      return {
        ok: false,
        text: '',
        usage: { promptTokens: estimatedPromptTokens, completionTokens: 0, totalTokens: estimatedPromptTokens },
        latencyMs: Date.now() - started,
        fallbackUsed: false,
        error: `Prompt token estimate (${estimatedPromptTokens}) exceeds operation budget (${budgetCap}).`,
      };
    }

    const candidates = this.selectProviderOrder(req.capability, req.preferredProvider);
    let lastErr = 'No AI provider is currently available.';
    let fallbackUsed = false;

    for (let idx = 0; idx < candidates.length; idx++) {
      const provider = candidates[idx];
      if (idx > 0) fallbackUsed = true;

      const health = this.getProviderHealth(provider);
      if (!health.healthy) {
        lastErr = `Provider ${provider} circuit open (${health.retryAfterMs}ms remaining).`;
        continue;
      }

      const model = provider === 'gemini' ? getGeminiModel() : getNvidiaModel();

      try {
        const completion: { text: string; usage?: ModelGatewayResponse["usage"] } = req.fixtureResponder
          ? { text: await req.fixtureResponder({
              provider,
              model,
              systemPrompt: req.systemPrompt,
              userPrompt: req.userPrompt,
            }) }
          : await this.callLiveProvider(provider, model, req);
        const rawText = completion.text;

        this.recordSuccess(provider);

        let structured: T | undefined;
        if (req.outputSchema) {
          const parsedJson = JSON.parse(rawText);
          structured = req.outputSchema.parse(parsedJson);
        }

        const completionTokens = completion.usage?.completionTokens ?? Math.ceil(rawText.length / 4);
        const promptTokens = completion.usage?.promptTokens ?? estimatedPromptTokens;
        const totalTokens = completion.usage?.totalTokens ?? promptTokens + completionTokens;
        const latencyMs = Date.now() - started;

        recordTelemetrySpan({
          correlationId: req.correlationId,
          organizationId: req.organizationId,
          stage: `modelGateway:${req.capability}`,
          provider,
          status: 'ok',
          durationMs: latencyMs,
          detail: { model, fallbackUsed, totalTokens },
        });

        return {
          ok: true,
          provider,
          model,
          text: rawText,
          structured,
          usage: {
            promptTokens,
            completionTokens,
            totalTokens,
          },
          latencyMs,
          fallbackUsed,
        };
      } catch (err) {
        this.recordFailure(provider, err);
        lastErr = sanitizeClientError(err, `${provider} request failed`);
      }
    }

    const latencyMs = Date.now() - started;
    recordTelemetrySpan({
      correlationId: req.correlationId,
      organizationId: req.organizationId,
      stage: `modelGateway:${req.capability}`,
      status: 'error',
      durationMs: latencyMs,
      detail: { error: lastErr },
    });

    return {
      ok: false,
      text: '',
      usage: { promptTokens: estimatedPromptTokens, completionTokens: 0, totalTokens: estimatedPromptTokens },
      latencyMs,
      fallbackUsed,
      unavailableReason: lastErr,
      error: lastErr,
    };
  }

  /**
   * Async generator streaming chunks cleanly across either fixture or live provider fallback.
   */
  static async *stream(
    req: ModelGatewayRequest<string>
  ): AsyncGenerator<{ delta: string; done: boolean; provider?: ModelProviderId; model?: string }> {
    const res = await this.execute(req);
    if (!res.ok) {
      yield { delta: '', done: true, provider: res.provider, model: res.model };
      return;
    }
    const chunkSize = 48;
    for (let i = 0; i < res.text.length; i += chunkSize) {
      yield {
        delta: res.text.slice(i, i + chunkSize),
        done: false,
        provider: res.provider,
        model: res.model,
      };
    }
    yield { delta: '', done: true, provider: res.provider, model: res.model };
  }

  private static recordSuccess(provider: ModelProviderId): void {
    this.circuits.set(provider, { consecutiveFailures: 0, openUntilMs: 0 });
  }

  private static recordFailure(provider: ModelProviderId, err: unknown): void {
    const prev = this.circuits.get(provider) ?? { consecutiveFailures: 0, openUntilMs: 0 };
    const nextCount = prev.consecutiveFailures + 1;
    const isRateLimitOrServer =
      typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      ((err as { status: number }).status === 429 || (err as { status: number }).status >= 500);
    const shouldOpen = nextCount >= FAILURE_THRESHOLD || isRateLimitOrServer;

    this.circuits.set(provider, {
      consecutiveFailures: nextCount,
      openUntilMs: shouldOpen ? Date.now() + CIRCUIT_COOLDOWN_MS : prev.openUntilMs,
      lastError: sanitizeClientError(err, 'Provider unavailable'),
    });
  }

  private static async callLiveProvider<T>(
    provider: ModelProviderId,
    model: string,
    req: ModelGatewayRequest<T>
  ): Promise<{ text: string; usage?: ModelGatewayResponse["usage"] }> {
    if (provider === 'gemini') {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey.includes('your-')) {
        throw Object.assign(new Error('Gemini provider not configured'), { status: 503 });
      }
      const res = await recordedAiRequest('gemini', model, () => fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: req.systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: req.userPrompt }] }],
            generationConfig: {
              maxOutputTokens: req.maxOutputTokens ?? 600,
              temperature: req.temperature ?? 0.2,
              ...(req.outputSchema ? { responseMimeType: 'application/json' } : {}),
            },
          }),
        }
      ));
      if (!res.ok) {
        throw Object.assign(new Error(`Gemini HTTP ${res.status}`), { status: res.status });
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text || '')
        .join('')
        .trim();
      if (!text) throw new Error('Gemini returned empty completion');
      const usage = data?.usageMetadata;
      return { text, usage: providerUsage(usage?.promptTokenCount, usage?.candidatesTokenCount, usage?.totalTokenCount) };
    }

    const nvidiaKey = process.env.NVIDIA_API_KEY;
    if (!nvidiaKey || nvidiaKey.includes('your-')) {
      throw Object.assign(new Error('NVIDIA provider not configured'), { status: 503 });
    }
    const baseUrl = process.env.NVIDIA_API_BASE_URL || 'https://integrate.api.nvidia.com/v1';
    const res = await recordedAiRequest('nvidia', model, () => fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${nvidiaKey}`,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: req.systemPrompt },
          { role: 'user', content: req.userPrompt },
        ],
        ...nvidiaChatOptions(model, req.maxOutputTokens ?? 600, req.capability === 'general_reasoning' && !req.outputSchema),
        temperature: req.temperature ?? 0.2,
      }),
    }));
    if (!res.ok) {
      throw Object.assign(new Error(`NVIDIA HTTP ${res.status}`), { status: res.status });
    }
    const data = await res.json();
    const text = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!text) throw new Error('NVIDIA returned empty completion');
    const usage = data?.usage;
    return { text, usage: providerUsage(usage?.prompt_tokens, usage?.completion_tokens, usage?.total_tokens) };
  }
}

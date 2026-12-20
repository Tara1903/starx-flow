import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';
import { CONFIGURED_PROVIDER_MODELS, ModelGateway, type ModelProviderId } from '@/lib/sxie/gateway/modelGateway';
import { DEFAULT_NVIDIA_MODEL, INACTIVE_NVIDIA_MODEL, NVIDIA_LIGHTNING_CAPABILITIES } from '@/lib/ai/nvidiaModels';
import { getGeminiModel } from '@/lib/ai/geminiModels';
import { resolveActivePrompt } from '@/lib/command/promptRegistry';
import { resolvePlatformConfig } from '@/lib/command/configResolver';

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'ai.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const usageRes = await supabaseAdmin
    .from('ai_usage_logs')
    .select('id, model, provider, input_tokens, output_tokens, total_tokens, created_at')
    .order('created_at', { ascending: false })
    .limit(50);

  const configuredProviders = {
    nvidia: Boolean(process.env.NVIDIA_API_KEY?.trim() && !process.env.NVIDIA_API_KEY?.includes('your-')),
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim() && !process.env.GEMINI_API_KEY?.includes('your-')),
  };

  return commandOk(
    {
      activeModels: CONFIGURED_PROVIDER_MODELS,
      nvidiaDefault: DEFAULT_NVIDIA_MODEL,
      nvidiaInactive: INACTIVE_NVIDIA_MODEL,
      nvidiaCapabilities: NVIDIA_LIGHTNING_CAPABILITIES,
      geminiDefault: getGeminiModel(),
      configuredProviders,
      billingPolicy: 'flat_1_credit_per_turn',
      recentUsage: usageRes.error ? [] : usageRes.data || [],
      usageUnavailable: Boolean(usageRes.error),
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}

/**
 * Non-billed internal AI evaluation endpoint (supports genuine SSE streaming via ADR-015).
 */
export async function POST(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'ai.execute');
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim().slice(0, 1500) : '';
  const preferredProvider: ModelProviderId | undefined =
    body?.provider === 'gemini' ? 'gemini' : body?.provider === 'nvidia' ? 'nvidia' : undefined;
  const streamMode = body?.stream === true;

  if (!prompt) {
    return commandError(400, 'PROMPT_REQUIRED', 'Provide a prompt string to evaluate.', actor.correlationId);
  }

  await recordCommandAudit({
    actorUserId: actor.userId,
    actorType: 'human',
    actorRoles: actor.roles,
    action: 'ai.internal_eval.invoked',
    targetType: 'model_gateway',
    targetId: preferredProvider || 'auto',
    outcome: 'allowed',
    after: { streamMode, promptChars: prompt.length, nonBilled: true },
    correlationId: actor.correlationId,
  });

  const [resolvedDiagPrompt, resolvedMaxTokens] = await Promise.all([
    resolveActivePrompt('ai.diagnostics.eval', {
      environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'local',
    }),
    resolvePlatformConfig<number>('ai.diagnostics.max_output_tokens', 256),
  ]);
  const maxOutputTokens = Math.min(512, Math.max(64, Number(resolvedMaxTokens.value) || 256));

  if (streamMode) {
    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of ModelGateway.stream({
            organizationId: 'platform_command_eval',
            correlationId: actor.correlationId,
            capability: 'streaming',
            systemPrompt: resolvedDiagPrompt.text,
            userPrompt: prompt,
            maxOutputTokens,
            temperature: 0.2,
            preferredProvider,
            signal: req.signal,
          })) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
            if (chunk.done) break;
          }
        } catch (err) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ delta: '', done: true, error: err instanceof Error ? err.message : 'stream_error' })}\n\n`
            )
          );
        } finally {
          controller.close();
        }
      },
    });

    return new Response(readable, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-StarX-Billing-Lane': 'internal_non_billed',
      },
    });
  }

  const res = await ModelGateway.execute({
    organizationId: 'platform_command_eval',
    correlationId: actor.correlationId,
    capability: 'general_reasoning',
    systemPrompt: resolvedDiagPrompt.text,
    userPrompt: prompt,
    maxOutputTokens: 256,
    temperature: 0.2,
    preferredProvider,
  });

  return commandOk(
    {
      ok: res.ok,
      provider: res.provider,
      model: res.model,
      text: res.text,
      usage: res.usage,
      latencyMs: res.latencyMs,
      fallbackUsed: res.fallbackUsed,
      nonBilled: true,
      error: res.error,
    },
    { correlationId: actor.correlationId }
  );
}

import assert from 'node:assert/strict';
import { z } from 'zod';

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'placeholder-local';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NVIDIA_API_KEY = 'fixture-nvidia';
process.env.GEMINI_API_KEY = 'fixture-gemini';
delete process.env.NVIDIA_MODEL;
delete process.env.NVIDIA_API_BASE_URL;

const { DEFAULT_NVIDIA_MODEL, INACTIVE_NVIDIA_MODEL, getNvidiaModel, nvidiaChatOptions } = await import('../src/lib/ai/nvidiaModels');
const { ModelGateway } = await import('../src/lib/sxie/gateway/modelGateway');
assert.equal(getNvidiaModel(), 'nvidia/nemotron-3.5-lightning-30b-a3b');
process.env.NVIDIA_MODEL = INACTIVE_NVIDIA_MODEL;
assert.equal(getNvidiaModel(), 'nvidia/nemotron-3.5-bolt-e4b');
delete process.env.NVIDIA_MODEL;
assert.deepEqual(nvidiaChatOptions(DEFAULT_NVIDIA_MODEL, 128), {
  max_tokens: 128, stream: false, reasoning_budget: 32, chat_template_kwargs: { enable_thinking: false },
});
assert.deepEqual(nvidiaChatOptions(DEFAULT_NVIDIA_MODEL, 256, true), {
  max_tokens: 256, stream: false, reasoning_budget: 64, chat_template_kwargs: { enable_thinking: true },
});
const originalFetch = globalThis.fetch;
const requests: Array<{ provider: string; body: Record<string, any> }> = [];
let failNvidia = false;
let content = '{"price":25,"currency":"USD"}';
try {
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const body = JSON.parse(String(init?.body));
    if (url.hostname === 'integrate.api.nvidia.com') {
      assert.equal(url.pathname, '/v1/chat/completions');
      assert.equal(body.model, DEFAULT_NVIDIA_MODEL);
      assert.equal(body.chat_template_kwargs.enable_thinking, false);
      assert.ok(body.reasoning_budget <= 32);
      requests.push({ provider: 'nvidia', body });
      if (failNvidia) return Response.json({ error: 'fixture upstream failure' }, { status: 502 });
      if (body.stream === true) {
        const sse =
          `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n` +
          `data: ${JSON.stringify({ usage: { prompt_tokens: 46, completion_tokens: 18, total_tokens: 64 } })}\n\n` +
          `data: [DONE]\n\n`;
        return new Response(sse, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
        });
      }
      assert.equal(body.stream, false);
      return Response.json({
        choices: [{ message: { content }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 46, completion_tokens: 18, total_tokens: 64 },
      });
    }
    if (url.hostname === 'generativelanguage.googleapis.com') {
      requests.push({ provider: 'gemini', body });
      return Response.json({ candidates: [{ content: { parts: [{ text: content }] } }],
        usageMetadata: { promptTokenCount: 19, candidatesTokenCount: 7, totalTokenCount: 26 },
      });
    }
    throw new Error('Unexpected network origin in fixture');
  };
  const base = { organizationId: 'fixture-org', correlationId: 'lightning-test', systemPrompt: 'Use verified pricing.', userPrompt: 'Follow-up price?', maxOutputTokens: 128, preferredProvider: 'nvidia' as const };
  const response = await ModelGateway.execute({ ...base, capability: 'structured_json', outputSchema: z.object({ price: z.number(), currency: z.string() }) });
  assert.equal(response.ok, true);
  assert.equal(response.model, DEFAULT_NVIDIA_MODEL);
  assert.deepEqual(response.structured, { price: 25, currency: 'USD' });
  assert.deepEqual(response.usage, { promptTokens: 46, completionTokens: 18, totalTokens: 64 });
  assert.equal(ModelGateway.getProviderHealth('nvidia').model, DEFAULT_NVIDIA_MODEL);
  content = 'Verified follow-up price is $25.';
  const chunks: string[] = [];
  for await (const chunk of ModelGateway.stream({ ...base, capability: 'streaming' })) {
    assert.equal(chunk.model, DEFAULT_NVIDIA_MODEL);
    chunks.push(chunk.delta);
  }
  assert.equal(chunks.join(''), content);
  failNvidia = true;
  const fallback = await ModelGateway.execute({ ...base, capability: 'fast_classification' });
  assert.equal(fallback.provider, 'gemini');
  assert.equal(fallback.fallbackUsed, true);
  assert.deepEqual(fallback.usage, { promptTokens: 19, completionTokens: 7, totalTokens: 26 });
  assert.deepEqual(requests.map(r => r.provider), ['nvidia', 'nvidia', 'nvidia', 'gemini']);
  console.log('PASS: Lightning default and inactive Bolt option, bounded reasoning, JSON validation, reported usage, live SSE streaming adapter, and Gemini fallback.');
} finally {
  globalThis.fetch = originalFetch;
  ModelGateway.clearHealthStateForTests();
}

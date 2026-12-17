import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { AIOrchestrator } from '../src/lib/ai/orchestrator';
import { isSupabaseAdminConfigured } from '../src/lib/supabaseAdmin';

assert.equal(isSupabaseAdminConfigured, false, 'Use the isolated environment fixture.');
assert.equal(process.env.GEMINI_API_KEY, undefined, 'The simulator requires an empty provider environment.');
assert.equal(process.env.NVIDIA_API_KEY, undefined, 'The simulator requires an empty provider environment.');

const mockResponse = 'Please tell me which service you are interested in.';
const controlledDelayMs = 15;
const originalFetch = globalThis.fetch;
let providerCalls = 0;
let simulatedProviderTime = 0;
let fixtureReads = 0;
const unexpected = new Set<string>();
process.env.GEMINI_API_KEY = 'synthetic-local-only';
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (url.hostname === 'generativelanguage.googleapis.com' && url.pathname.endsWith(':generateContent')) {
    assert.equal(url.searchParams.get('key'), 'synthetic-local-only');
    assert.equal(init?.method, 'POST');
    const request = JSON.parse(String(init.body));
    assert.ok(Array.isArray(request.contents));
    assert.equal(request.tools, undefined);
    providerCalls += 1;
    const start = performance.now();
    await delay(controlledDelayMs);
    simulatedProviderTime += performance.now() - start;
    return Response.json({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: mockResponse }] } }],
      usageMetadata: { totalTokenCount: 80 },
    });
  }
  if (url.hostname === '127.0.0.1' && url.port === '9' && (!init?.method || init.method === 'GET')) {
    fixtureReads += 1;
    return Response.json([]);
  }
  unexpected.add(url.hostname);
  throw new Error('Fixture blocked all non-simulated requests.');
};

try {
  for (const mode of ['typescript', 'rust', 'shadow']) {
    process.env.SXIE_NATIVE_MODE = mode;
    AIOrchestrator.clearInMemory();
    providerCalls = 0;
    simulatedProviderTime = 0;
    fixtureReads = 0;
    const times: number[] = [];
    const cpuStart = process.cpuUsage();
    for (let index = 0; index < 32; index += 1) {
      const start = performance.now();
      const result = await AIOrchestrator.handleInboundMessage({
        userId: 'fixture-workflow-owner',
        organizationId: 'fixture-workflow',
        channel: 'Web',
        senderName: 'Synthetic customer',
        messageText: 'Could you tell me more about the services you offer?',
        metadata: { sessionId: mode + '-fixture-' + index, requireExplicitConsent: true },
      });
      assert.equal(result.aiResponse.provider, 'gemini');
      assert.equal(result.aiResponse.replyText, mockResponse);
      if (index >= 2) times.push(performance.now() - start);
    }
    assert.equal(providerCalls, 32);
    const cpu = process.cpuUsage(cpuStart);
    times.sort((a, b) => a - b);
    const percentile = (p: number) => Number(times[Math.ceil(times.length * p) - 1].toFixed(3));
    console.log(JSON.stringify({
      workflow: 'inbound Web customer message with simulated generation', mode,
      p50Ms: percentile(.5), p95Ms: percentile(.95), p99Ms: percentile(.99),
      samples: times.length, simulatedProviderCalls: providerCalls, simulatedDelayMs: controlledDelayMs,
      meanSimulatedProviderMs: simulatedProviderTime / providerCalls,
      fixtureReads,
      cpuMicrosPerTurn: (cpu.user + cpu.system) / providerCalls,
      blockedDomains: [...unexpected].sort(),
    }));
  }
} finally {
  globalThis.fetch = originalFetch;
  delete process.env.GEMINI_API_KEY;
}

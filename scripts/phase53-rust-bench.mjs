// Phase 5.3 M04: Fair bounded benchmark comparing TypeScript vs Rust (napi-rs) engines
// using exact golden-fixture shapes and measuring cold-load, JSON round-trip overhead,
// median/p95 latency, RSS delta, parity, and DB IO avoidance.
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import { isDeepStrictEqual } from 'node:util';
import { WAVE1_PARITY_FIXTURES as fixtures, GOLDEN_BUSINESS_FIXTURE as business } from '../tests/fixtures/sxie-golden-fixtures.ts';
import { computeContentHash, extractStructuredFacts, isSensitiveInternalContent, normalizeSlug } from '../src/lib/sxie/knowledge/factExtractor.ts';
import { buildBudgetedContext } from '../src/lib/sxie/context/contextAssembler2.ts';
import { CognitiveEngine } from '../src/lib/sxie/cognitive/cognitiveEngine.ts';
import { DecisionEngine } from '../src/lib/sxie/runtime/decisionEngine.ts';
import { PredictiveEngine } from '../src/lib/sxie/intelligence/predictiveEngine.ts';

const winBinding = process.env.SXIE_NATIVE_BINDING
  || 'C:/Users/taras/AppData/Local/StarX-SXIE-v3/starx-sxie-phase1.win32-x64-msvc.node';
const require = createRequire(import.meta.url);

const coldStart = performance.now();
const addon = require(winBinding);
const coldLoadMs = +(performance.now() - coldStart).toFixed(3);

function percentile(sorted, p) {
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

function bench(name, iterations, tsFn, rustEngine, rustInput, checkParity = true) {
  const payload = JSON.stringify(rustInput);
  const tsSample = tsFn();
  const rsRaw = addon.evaluate(rustEngine, payload);
  const rsSample = JSON.parse(rsRaw);
  const parity = checkParity
    ? isDeepStrictEqual(rsSample, JSON.parse(JSON.stringify(tsSample)))
    : null;

  const tsTimes = [];
  const memBeforeTs = process.memoryUsage().rss;
  for (let i = 0; i < iterations; i++) {
    const t0 = performance.now();
    tsFn();
    tsTimes.push(performance.now() - t0);
  }
  const rssDeltaTsKB = +((process.memoryUsage().rss - memBeforeTs) / 1024).toFixed(1);
  tsTimes.sort((a, b) => a - b);

  const rsTimes = [];
  const memBeforeRs = process.memoryUsage().rss;
  for (let i = 0; i < iterations; i++) {
    const t0 = performance.now();
    JSON.parse(addon.evaluate(rustEngine, JSON.stringify(rustInput)));
    rsTimes.push(performance.now() - t0);
  }
  const rssDeltaRsKB = +((process.memoryUsage().rss - memBeforeRs) / 1024).toFixed(1);
  rsTimes.sort((a, b) => a - b);

  const serTimes = [];
  for (let i = 0; i < iterations; i++) {
    const t0 = performance.now();
    JSON.parse(JSON.stringify(rustInput));
    serTimes.push(performance.now() - t0);
  }
  serTimes.sort((a, b) => a - b);

  const tsP50 = +percentile(tsTimes, 0.5).toFixed(4);
  const tsP95 = +percentile(tsTimes, 0.95).toFixed(4);
  const rsP50 = +percentile(rsTimes, 0.5).toFixed(4);
  const rsP95 = +percentile(rsTimes, 0.95).toFixed(4);
  const serP50 = +percentile(serTimes, 0.5).toFixed(4);

  return {
    engine: rustEngine,
    workload: name,
    iterations,
    payloadBytes: Buffer.byteLength(payload),
    outputBytes: Buffer.byteLength(rsRaw),
    parity,
    tsP50Ms: tsP50,
    tsP95Ms: tsP95,
    rustP50Ms: rsP50,
    rustP95Ms: rsP95,
    jsonRoundTripP50Ms: serP50,
    speedupP50: +(tsP50 / Math.max(rsP50, 0.0001)).toFixed(2),
    rssDeltaTsKB,
    rssDeltaRsKB,
    dbOpsAvoided: rustEngine === 'knowledge-guards'
      ? 'Enables unchanged-doc skip (0 doc/chunk writes, 0 embeddings) — same SHA-256 available via node:crypto with zero addon cold load'
      : 'Compute-only (0 direct DB ops)',
    decision: rsP50 < tsP50 * 0.8 ? 'rust_faster_cpu_candidate' : 'keep_typescript_default',
  };
}

const referenceDate = new Date(fixtures.cognitiveAndDecision.referenceDateIso);
const profile = {
  organizationId: business.organizationId,
  businessName: business.businessName,
  businessType: business.businessType,
  timezone: 'UTC',
  openingHours: { thursday: { open: '09:00', close: '18:00', closed: false } },
  services: [],
  faqs: [],
  policies: { cancellation: '24 hours', refunds: '', booking_rules: '' },
  supportedLanguages: ['en'],
  isConfigured: true,
  isActive: true,
  updatedAt: referenceDate.toISOString(),
};

const largeDoc = fixtures.factExtraction.normal.text.repeat(12);
const largeFactInput = { text: largeDoc, title: fixtures.factExtraction.normal.title };

const contextInput = {
  ...fixtures.contextAssembly.normal,
  maxTokens: 1500,
  trustedRules: ['Only use scope-verified evidence.', 'Escalate conflicting policy.'],
  verifiedBusinessFacts: 'Opening hours and service conditions. '.repeat(24),
  recentMessages: Array.from({ length: 24 }, (_, i) => ({
    role: i % 2 ? 'user' : 'assistant',
    content: (`Appointment inquiry ${i} pricing and availability. `).repeat(4),
  })),
};

const cognitiveInput = {
  message: 'Can I reschedule my teeth cleaning appointment for tomorrow at 10am and ask about refund policy?',
  role: 'receptionist',
  profile,
  hybridRetrieval: fixtures.contextAssembly.normal.hybridRetrieval,
  referenceDate,
};
const assessment = CognitiveEngine.assessRequest(cognitiveInput);
const decisionInput = {
  assessment,
  humanTakeoverActive: false,
  strictGroundingRequired: true,
  allowedTools: ['checkCalendarAvailability', 'bookAppointment', 'createOrder'],
};
const forecastInput = {
  metric: 'booking_demand',
  dailySeries: Array.from({ length: 98 }, (_, i) => (i % 11 === 3 ? -1 : (i * 19) % 37)),
  minimumRequiredSamples: 5,
};
const utilizationInput = fixtures.predictive.utilizationNormal;

const results = [
  bench(
    'knowledge-guards (large doc ~4KB hash/slug/sensitive)',
    400,
    () => ({
      slug: normalizeSlug(largeFactInput.title),
      contentHash: computeContentHash(largeFactInput.text),
      sensitive: isSensitiveInternalContent(largeFactInput.text, largeFactInput.title),
    }),
    'knowledge-guards',
    largeFactInput,
    true
  ),
  bench(
    'facts (large doc ~4KB structured fact extraction)',
    200,
    () => extractStructuredFacts(largeFactInput.text, largeFactInput.title),
    'facts',
    largeFactInput,
    true
  ),
  bench(
    'context (24 messages budgeted compression)',
    300,
    () => buildBudgetedContext(contextInput),
    'context',
    contextInput,
    true
  ),
  bench(
    'cognitive (request assessment)',
    300,
    () => CognitiveEngine.assessRequest(cognitiveInput),
    'cognitive',
    cognitiveInput,
    true
  ),
  bench(
    'decision (policy evaluation)',
    300,
    () => DecisionEngine.decide(decisionInput),
    'decision',
    decisionInput,
    true
  ),
  bench(
    'forecast (98-day demand series)',
    300,
    () => PredictiveEngine.forecastTimeSeries(forecastInput),
    'forecast',
    forecastInput,
    true
  ),
  bench(
    'utilization (slot capacity forecast)',
    400,
    () => PredictiveEngine.forecastUtilization(utilizationInput),
    'utilization',
    utilizationInput,
    true
  ),
];

console.log(JSON.stringify({
  binding: winBinding,
  node: process.version,
  platform: `${process.platform}-${process.arch}`,
  coldLoadMs,
  results,
}, null, 2));

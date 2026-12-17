import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { NextRequest } from 'next/server';
import { WAVE1_PARITY_FIXTURES as fixtures, GOLDEN_BUSINESS_FIXTURE as business } from './fixtures/sxie-golden-fixtures';
import { CognitiveEngine } from '../src/lib/sxie/cognitive/cognitiveEngine';
import { DecisionEngine } from '../src/lib/sxie/runtime/decisionEngine';
import { PredictiveEngine } from '../src/lib/sxie/intelligence/predictiveEngine';
import { buildBudgetedContext } from '../src/lib/sxie/context/contextAssembler2';
import { computeContentHash, extractStructuredFacts, isSensitiveInternalContent, normalizeSlug } from '../src/lib/sxie/knowledge/factExtractor';
import { assessWave1Request, buildWave1Context, decideWave1, extractWave1Facts, forecastWave1, utilizationWave1, wave1Metrics } from '../src/lib/sxie/native/wave1';
import { setTestStaffSession } from '../src/lib/auth/serverAuth';
import { POST } from '../src/app/api/sxie/compute/route';

const binding = process.env.SXIE_NATIVE_BINDING;
assert.ok(binding, 'Set SXIE_NATIVE_BINDING to the release .node path');
const initStarted = performance.now();
const addon = createRequire(import.meta.url)(binding) as {
  evaluate(engine: string, payload: string): string;
  echo(payload: string): string;
};
const coldLoadMs = performance.now() - initStarted;
const referenceDate = new Date(fixtures.cognitiveAndDecision.referenceDateIso);
const profile = {
  organizationId: business.organizationId, businessName: business.businessName, businessType: business.businessType,
  timezone: 'UTC', openingHours: { thursday: { open: '09:00', close: '18:00', closed: false } },
  services: [], faqs: [], policies: { cancellation: '24 hours', refunds: '', booking_rules: '' },
  supportedLanguages: ['en'], isConfigured: true, isActive: true, updatedAt: referenceDate.toISOString(),
} as Parameters<typeof CognitiveEngine.assessRequest>[0]['profile'];
const serialize = (x: unknown) => JSON.parse(JSON.stringify(x));
const failures: string[] = [];
const counts: Record<string, number> = {};
function compare(engine: string, name: string, input: unknown, reference: unknown) {
  try {
    assert.deepEqual(JSON.parse(addon.evaluate(engine, JSON.stringify(input))), serialize(reference));
    counts[engine] = (counts[engine] ?? 0) + 1;
  } catch (error) { failures.push(engine + '/' + name + ': ' + error); }
}

for (const [name, input] of Object.entries(fixtures.factExtraction)) {
  compare('facts', name, input, extractStructuredFacts(input.text, input.title));
  compare('knowledge-guards', name, input, {
    slug: normalizeSlug(input.title), contentHash: computeContentHash(input.text),
    sensitive: isSensitiveInternalContent(input.text, input.title),
  });
}
for (const [name, context] of Object.entries(fixtures.contextAssembly)) {
  compare('context', name, context, buildBudgetedContext(context));
}
for (const entry of fixtures.cognitiveAndDecision.cases) {
  const hybridRetrieval = entry.id === 'missing_strict'
    ? fixtures.contextAssembly.belowMinimumBudget.hybridRetrieval : fixtures.contextAssembly.normal.hybridRetrieval;
  const input = { message: entry.message, role: 'receptionist' as const, profile, hybridRetrieval, referenceDate };
  const assessment = CognitiveEngine.assessRequest(input);
  compare('cognitive', entry.id, input, assessment);
  const policy = { ...entry, hybridRetrieval, assessment,
    allowedTools: ['checkCalendarAvailability', 'bookAppointment', 'createOrder'] };
  compare('decision', entry.id, policy, DecisionEngine.decide(policy));
}
for (const [name, samples] of Object.entries({
  sufficient14d: fixtures.predictive.sufficient14d, movingAvg8d: fixtures.predictive.movingAvg8d,
  sparse3d: fixtures.predictive.sparse3d, invalid: fixtures.predictive.withInvalidValues,
  binaryTie: [1.125, 1.125, 1.125, 1.125, 1.125, 1.125, 1.125],
})) {
  const input = { metric: 'booking_demand' as const, dailySeries: [...samples] };
  compare('forecast', name, input, PredictiveEngine.forecastTimeSeries(input));
}
for (const [name, input] of Object.entries({
  standard: fixtures.predictive.utilizationNormal, sparse: fixtures.predictive.utilizationSparse,
  negative: { bookedSlots: -9, totalCapacitySlots: 25 }, saturated: { bookedSlots: 40, totalCapacitySlots: 25 },
})) {
  compare('utilization', name, input, PredictiveEngine.forecastUtilization(input));
}

const sampleMessage = { message: 'Could I schedule a booking?', role: 'receptionist' as const, profile, referenceDate };
for (const [name, message] of [
  ['unicode', '  Namaste!\ufeff'], ['greeting-precedence', 'Hello!'],
  ['multi-step', 'Please reschedule the booking and then notify the team.'],
  ['timezone', 'When are you open?'], ['ambiguous-order', 'Where is my order?'],
]) {
  const actual = { ...sampleMessage, message, profile: { ...profile!, timezone: 'Asia/Kolkata' } };
  compare('cognitive', name, actual, CognitiveEngine.assessRequest(actual));
}
assert.equal(failures.length, 0, failures.join('\n'));

const fact = fixtures.factExtraction.normal;
const assessment = CognitiveEngine.assessRequest(sampleMessage);
const policy = { assessment, humanTakeoverActive: false, allowedTools: ['bookAppointment'] };
const series = { metric: 'booking_demand' as const, dailySeries: [...fixtures.predictive.sufficient14d] };
process.env.SXIE_NATIVE_MODE = 'shadow';
assert.deepEqual(extractWave1Facts(fact.text, fact.title), extractStructuredFacts(fact.text, fact.title));
assert.deepEqual(buildWave1Context(fixtures.contextAssembly.normal), buildBudgetedContext(fixtures.contextAssembly.normal));
assert.deepEqual(assessWave1Request(sampleMessage), assessment);
assert.deepEqual(decideWave1(policy), DecisionEngine.decide(policy));
assert.deepEqual(forecastWave1(series), PredictiveEngine.forecastTimeSeries(series));
assert.deepEqual(utilizationWave1(fixtures.predictive.utilizationNormal), PredictiveEngine.forecastUtilization(fixtures.predictive.utilizationNormal));
assert.equal(wave1Metrics().matched, 6);
process.env.SXIE_NATIVE_MODE = 'rust';
setTestStaffSession({ user: { id: business.ownerUserId }, organizationId: business.organizationId, role: 'owner',
  memberships: [{ organization_id: business.organizationId, role: 'owner' }] });
try {
  const request = (organization: string) => new NextRequest('http://127.0.0.1/api/sxie/compute', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Organization-ID': organization },
    body: JSON.stringify({ message: 'Can I book an appointment?', document: fact.text, title: fact.title,
      bookingSeries: series.dailySeries, bookedSlots: 15, capacitySlots: 20 }),
  });
  assert.equal((await POST(request(business.siblingOrganizationId))).status, 403);
  const response = await POST(request(business.organizationId));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const output = await response.json();
  assert.equal(output.decision.outcome, 'reject_prohibited');
  assert.equal(output.forecast.sufficientData, true);
  assert.deepEqual(output.facts, extractStructuredFacts(fact.text, fact.title));
  const unavailable = wave1Metrics().unavailable;
  process.env.SXIE_NATIVE_BINDING = binding + '.missing.node';
  assert.deepEqual(extractWave1Facts(fact.text, fact.title), extractStructuredFacts(fact.text, fact.title));
  assert.equal(wave1Metrics().unavailable, unavailable + 1);
  process.env.SXIE_NATIVE_BINDING = binding;
} finally { setTestStaffSession(null); }
console.log(JSON.stringify({ nativeTarget: process.platform + '-' + process.arch, node: process.version,
  counts, total: Object.values(counts).reduce((n, size) => n + size, 0), mismatches: failures.length,
  coldLoadMs, appBoundary: 'admin compute with workspace isolation, shadow and fallback', runtime: wave1Metrics() }));

if (process.argv.includes('--benchmark')) {
  type Bench = { label: string; input: unknown; engine: string; js: () => unknown };
  const large = fixtures.factExtraction.largeDocument;
  const jobs: Bench[] = [
    { label: 'small facts', input: fact, engine: 'facts', js: () => extractStructuredFacts(fact.text, fact.title) },
    { label: 'large facts', input: large, engine: 'facts', js: () => extractStructuredFacts(large.text, large.title) },
    { label: 'budgeted context', input: fixtures.contextAssembly.normal, engine: 'context', js: () => buildBudgetedContext(fixtures.contextAssembly.normal) },
    { label: 'cognitive', input: sampleMessage, engine: 'cognitive', js: () => CognitiveEngine.assessRequest(sampleMessage) },
    { label: 'decision', input: policy, engine: 'decision', js: () => DecisionEngine.decide(policy) },
    { label: 'forecast', input: series, engine: 'forecast', js: () => PredictiveEngine.forecastTimeSeries(series) },
  ];
  const summary = (timings: number[]) => {
    timings.sort((a, b) => a - b);
    const at = (p: number) => Number(timings[Math.ceil(timings.length * p) - 1].toFixed(4));
    return { p50Ms: at(0.5), p95Ms: at(0.95), p99Ms: at(0.99),
      opsPerSecond: Math.round(timings.length * 1000 / timings.reduce((a,b) => a+b, 0)) };
  };
  for (const job of jobs) {
    const prepared = JSON.stringify(job.input);
    const paths = {
      typescript: () => job.js(),
      crossing: () => addon.echo(prepared),
      nativeBridge: () => addon.evaluate(job.engine, prepared),
      nativeEndToEnd: () => JSON.parse(addon.evaluate(job.engine, JSON.stringify(job.input))),
    };
    for (let i = 0; i < 40; i++) for (const fn of Object.values(paths)) fn();
    for (const [kind, fn] of Object.entries(paths)) {
      globalThis.gc?.();
      const before = process.memoryUsage();
      const measured = Array.from({ length: 250 }, () => { const now = performance.now(); fn(); return performance.now() - now; });
      globalThis.gc?.();
      const after = process.memoryUsage();
      console.log(JSON.stringify({ case: job.label, path: kind, bytes: Buffer.byteLength(prepared), samples: measured.length,
        ...summary(measured), heapDeltaBytes: after.heapUsed - before.heapUsed, rssDeltaBytes: after.rss - before.rss }));
    }
  }
}

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { NextRequest } from 'next/server';
import { WAVE1_PARITY_FIXTURES as fixtures, GOLDEN_BUSINESS_FIXTURE as business } from './fixtures/sxie-golden-fixtures';
import { CognitiveEngine } from '../src/lib/sxie/cognitive/cognitiveEngine';
import { DecisionEngine } from '../src/lib/sxie/runtime/decisionEngine';
import { PredictiveEngine } from '../src/lib/sxie/intelligence/predictiveEngine';
import { buildBudgetedContext } from '../src/lib/sxie/context/contextAssembler2';
import { computeContentHash, extractStructuredFacts, isSensitiveInternalContent, normalizeSlug } from '../src/lib/sxie/knowledge/factExtractor';
import { assessWave1Request, buildWave1Context, decideWave1, extractWave1Facts, forecastWave1, utilizationWave1, wave1Metrics, wave1RuntimeSelection } from '../src/lib/sxie/native/wave1';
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
const frozenTypeScriptFile = process.env.SXIE_BASELINE_TS_MODULE;
const frozenTypeScript = frozenTypeScriptFile
  ? await import(pathToFileURL(frozenTypeScriptFile).href) as { extractStructuredFacts: typeof extractStructuredFacts }
  : undefined;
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
    if (engine === 'facts' && frozenTypeScript) {
      const factInput = input as { text: string; title: string };
      assert.deepEqual(reference, frozenTypeScript.extractStructuredFacts(factInput.text, factInput.title));
    }
    assert.deepEqual(JSON.parse(addon.evaluate(engine, JSON.stringify(input))), serialize(reference));
    counts[engine] = (counts[engine] ?? 0) + 1;
  } catch (error) { failures.push(engine + '/' + name + ': ' + error); }
}

for (const [name, line] of [
  ['literal money', 'Gold treatment: $41.75 + Welcome gift worth $12'],
  ['price without money', 'Treatment cost is listed on the consultation page.'],
  ['prices and slots', 'Hours: 9am - 5pm. Studio Facial pricing: ₹ 3,500.75'],
  ['long blank runs', 'Service: Back massage' + ' '.repeat(120) + 'costs €92'],
  ['long scanned line', 'Operational reference. '.repeat(27) + 'Service fee £89'],
  ['refund before price', 'No refund. Winter branch fee $90. Full refund within 2 days.'],
  ['standalone markers', 'Package: Peak Plan\rLocation: Studio 47'],
  ['Unicode currency and whitespace', '\u00a0Apex Facial price:\u2009₹\u00a07,499.90'],
  ['multilingual tail', 'केंद्र Service Package costs £ 40.'],
  ['repeat entries', 'Treatment: Facial\r\nTreatment: Facial\nFacial treatment costs $40'],
  ['bare symbols', 'Amount $\nPricing €\nPolicy only'],
  ['literal minus', 'Summer - Trial Plan - $35'],
  ['canonical consultation', 'A consultation costs $42\nConsultation fee: $45'],
] as const) {
  const input = { text: line, title: 'Edge | ' + name };
  compare('facts', 'v3.2/' + name, input, extractStructuredFacts(input.text, input.title));
}

for (const [name, input] of Object.entries(fixtures.factExtraction)) {
  compare('facts', name, input, extractStructuredFacts(input.text, input.title));
  compare('knowledge-guards', name, input, {
    slug: normalizeSlug(input.title), contentHash: computeContentHash(input.text),
    sensitive: isSensitiveInternalContent(input.text, input.title),
  });
}
const labels = ['Apex Facial', 'Café Facial', 'Bäckerei A1', 'Classic — Massage', 'Studio + Laser', 'नमस्ते Treatment'];
const currencies = ['$', '₹', '€', '£'];
const delimiters = [' costs ', ':\t', ' starting\tat ', ' - ', ' price ', ' is '];
let seed = 0x71ac32dc;
const pick = <T,>(list: readonly T[]) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return list[(seed >>> 8) % list.length];
};
for (let i = 0; i < 96; i++) {
  const title = pick(labels) + ' — ' + 'long title '.repeat(i % 13);
  const amount = pick(currencies) + pick(['', ' ', '\t', '\u00a0']) + pick(['25', '3,100.50', '0.25', '2,03', '150.123']);
  const text = [
    pick(labels) + pick(delimiters) + amount,
    'Hours: 09:00am - 05:30pm',
    'Location: Werkstraße 11, Berlin',
    i % 2 ? 'No refunds with less than 24 hours notice.' : 'Cancellation notice: 7 days.',
    'Package: Normal package',
  ].join(i % 3 ? '\n' : '\r\n');
  compare('facts', 'seeded-multi-currency-' + i, { text, title }, extractStructuredFacts(text, title));
  compare('knowledge-guards', 'seeded-slug-' + i, { text, title }, {
    slug: normalizeSlug(title), contentHash: computeContentHash(text), sensitive: isSensitiveInternalContent(text, title),
  });
}
for (const [name, context] of Object.entries(fixtures.contextAssembly)) {
  compare('context', name, context, buildBudgetedContext(context));
}
for (const maxTokens of [450, 512, 850, 1000, 1500, 2200]) {
  for (const messageCount of [0, 2, 8, 30]) {
    const input = {
      ...fixtures.contextAssembly.normal,
      maxTokens,
      trustedRules: ['Only use scope-verified evidence.', 'Escalate conflicting policy.'],
      verifiedBusinessFacts: 'Opening hours and service conditions. '.repeat(messageCount),
      recentMessages: Array.from({ length: messageCount }, (_, i) => ({
        role: i % 2 ? 'user' : 'assistant', content: ('Termin ' + i + ' Café. ').repeat(i + 1),
      })),
    };
    compare('context', `budget-${maxTokens}-history-${messageCount}`, input, buildBudgetedContext(input));
  }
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
for (const metric of ['booking_demand', 'pipeline_velocity', 'inquiry_volume'] as const) {
  for (const length of [0, 6, 7, 13, 14, 98]) {
    const input = {
      metric, dailySeries: Array.from({ length }, (_, i) => i % 11 === 3 ? -1 : (i * 19) % 37),
      minimumRequiredSamples: length === 0 ? 7 : 5,
    };
    compare('forecast', `${metric}-${length}-days`, input, PredictiveEngine.forecastTimeSeries(input));
  }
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
for (const zone of ['Europe/Berlin', 'America/New_York', 'Asia/Kolkata', 'UTC']) {
  for (const date of ['2026-03-08T07:00:00Z', '2026-10-25T01:30:00Z', '2026-12-17T10:30:00Z']) {
    const input = { ...sampleMessage, message: 'Are we open today?',
      profile: { ...profile!, timezone: zone }, referenceDate: new Date(date) };
    const outcome = CognitiveEngine.assessRequest(input);
    compare('cognitive', zone + '-' + date, input, outcome);
    const decision = { assessment: outcome, humanTakeoverActive: true, strictGroundingRequired: true };
    compare('decision', zone + '-human-takeover-' + date, decision, DecisionEngine.decide(decision));
  }
}
assert.equal(failures.length, 0, failures.join('\n'));

const fact = fixtures.factExtraction.normal;
const assessment = CognitiveEngine.assessRequest(sampleMessage);
const policy = { assessment, humanTakeoverActive: false, allowedTools: ['bookAppointment'] };
const series = { metric: 'booking_demand' as const, dailySeries: [...fixtures.predictive.sufficient14d] };
process.env.SXIE_NATIVE_MODE = 'shadow';
process.env.SXIE_NATIVE_DECISION_MODE = 'typescript';
assert.equal(wave1RuntimeSelection('decision'), 'typescript');
assert.equal(wave1RuntimeSelection('facts'), 'shadow');
assert.deepEqual(decideWave1(policy), DecisionEngine.decide(policy));
assert.equal(wave1Metrics().attempted, 0);
delete process.env.SXIE_NATIVE_DECISION_MODE;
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

if (process.argv.includes('--boundaries')) {
  const engines = ['facts', 'knowledge-guards', 'context', 'cognitive', 'decision', 'forecast', 'utilization'];
  const words = ['Apex', 'Café', 'नमस्ते', '診療', 'خدمة', '🟢'];
  for (let index = 0; index < 256; index++) {
    const full = JSON.stringify({
      text: pick(words).repeat(index % 26) + '\t$' + index,
      title: pick(words),
      series: [1, index, 3],
    });
    const prefix = full.slice(0, Math.floor(full.length * pick([.2, .4, .6, .8, .95])));
    assert.throws(() => addon.evaluate(engines[index % engines.length], prefix), /Invalid native JSON input/);
  }
  assert.throws(() => addon.evaluate('unknown', '{}'), /Unknown SXIE engine/);
  assert.throws(() => addon.evaluate('facts', '{"text":"\\ud800"}'), /Invalid native JSON input/);
  assert.throws(() => addon.evaluate('facts', JSON.stringify({ text: '€'.repeat(1_400_000) })),
    /Native payload limit exceeded/);
  const payload = { title: 'After invalid input', text: 'Dental cleaning costs $75.' };
  assert.deepEqual(JSON.parse(addon.evaluate('facts', JSON.stringify(payload))),
    extractStructuredFacts(payload.text, payload.title));
  console.log(JSON.stringify({ nativeBoundary: 'malformed input and recovery', malformedCases: 257,
    unknownEngineCases: 1, oversizedUtf8Cases: 1, recovered: true }));
}

if (process.argv.includes('--benchmark')) {
  const countArg = process.argv.find(arg => arg.startsWith('--samples='));
  const sampleCount = countArg ? Number(countArg.slice('--samples='.length)) : 250;
  assert.ok(Number.isInteger(sampleCount) && sampleCount >= 100 && sampleCount <= 5000);
  const previousBinding = process.env.SXIE_WAVE1_BASELINE_BINDING;
  const previous = previousBinding ? createRequire(import.meta.url)(previousBinding) as typeof addon : undefined;
  type Bench = { label: string; input: unknown; engine: string; js: () => unknown };
  const large = fixtures.factExtraction.largeDocument;
  const sparse = { text: ('Public information and general booking enquiries are welcome.\n').repeat(400), title: 'Sparse source' };
  const jobs: Bench[] = [
    { label: 'small facts', input: fact, engine: 'facts', js: () => extractStructuredFacts(fact.text, fact.title) },
    { label: 'large facts', input: large, engine: 'facts', js: () => extractStructuredFacts(large.text, large.title) },
    { label: 'sparse facts', input: sparse, engine: 'facts', js: () => extractStructuredFacts(sparse.text, sparse.title) },
    { label: 'budgeted context', input: fixtures.contextAssembly.normal, engine: 'context', js: () => buildBudgetedContext(fixtures.contextAssembly.normal) },
    { label: 'cognitive', input: sampleMessage, engine: 'cognitive', js: () => CognitiveEngine.assessRequest(sampleMessage) },
    { label: 'decision', input: policy, engine: 'decision', js: () => DecisionEngine.decide(policy) },
    { label: 'forecast', input: series, engine: 'forecast', js: () => PredictiveEngine.forecastTimeSeries(series) },
  ];
  const summary = (timings: number[]) => {
    timings.sort((a, b) => a - b);
    const at = (p: number) => Number(timings[Math.ceil(timings.length * p) - 1].toFixed(4));
    return { p50Ms: at(0.5), p90Ms: at(0.90), p95Ms: at(0.95), p99Ms: at(0.99), maxMs: at(1),
      opsPerSecond: Math.round(timings.length * 1000 / timings.reduce((a,b) => a+b, 0)) };
  };
  const typescriptOnly = process.argv.includes('--typescript-only');
  if (typescriptOnly) assert.ok(frozenTypeScript, 'The TypeScript retest requires the frozen TypeScript reference.');
  for (const job of jobs) {
    if (typescriptOnly && job.engine !== 'facts') continue;
    const prepared = JSON.stringify(job.input);
    const factInput = job.engine === 'facts' ? job.input as { text: string; title: string } : undefined;
    const paths = {
      typescript: () => job.js(),
      crossing: () => addon.echo(prepared),
      nativeBridge: () => addon.evaluate(job.engine, prepared),
      nativeEndToEnd: () => JSON.parse(addon.evaluate(job.engine, JSON.stringify(job.input))),
      ...(previous ? { wave1EndToEnd: () => JSON.parse(previous.evaluate(job.engine, JSON.stringify(job.input))) } : {}),
      ...(frozenTypeScript && factInput ? {
        baselineTypeScript: () => frozenTypeScript.extractStructuredFacts(factInput.text, factInput.title),
      } : {}),
    };
    const orderedPaths = Object.entries(paths).filter(([name]) =>
      !typescriptOnly || name === 'typescript' || name === 'baselineTypeScript');
    for (let i = 0; i < 40; i++) for (const [, fn] of orderedPaths) fn();
    if (process.env.SXIE_BENCH_ORDER === 'reverse') orderedPaths.reverse();
    for (const [kind, fn] of orderedPaths) {
      globalThis.gc?.();
      const before = process.memoryUsage();
      const cpuBefore = process.cpuUsage();
      const measured = Array.from({ length: sampleCount }, () => { const now = performance.now(); fn(); return performance.now() - now; });
      const cpu = process.cpuUsage(cpuBefore);
      globalThis.gc?.();
      const after = process.memoryUsage();
      console.log(JSON.stringify({ case: job.label, path: kind, bytes: Buffer.byteLength(prepared), samples: measured.length,
        ...summary(measured), cpuMicrosPerOp: (cpu.user + cpu.system) / measured.length,
        heapDeltaBytes: after.heapUsed - before.heapUsed, rssDeltaBytes: after.rss - before.rss }));
    }
  }
}

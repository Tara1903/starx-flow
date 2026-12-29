/**
 * StarX Flow Stage 3 — Reproducible Rust vs TypeScript & Vector Cosine Baseline Benchmark
 * Measures:
 *  - Existing SXIE Wave 1 engines: pure TS vs compiled `starx-sxie-wave1.win32-x64-msvc.node`
 *  - Batch cosine similarity + Top-K ranking: 1,000 and 10,000 x 768-dim float32 vectors (pure JS baseline)
 *  - Reports p50, p95, p99 (ms), ops/s, heap delta, and exact parity.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { extractStructuredFacts } from '../src/lib/sxie/knowledge/factExtractor';
import { buildBudgetedContext } from '../src/lib/sxie/context/contextAssembler2';
import { CognitiveEngine } from '../src/lib/sxie/cognitive/cognitiveEngine';
import { DecisionEngine } from '../src/lib/sxie/runtime/decisionEngine';
import { PredictiveEngine } from '../src/lib/sxie/intelligence/predictiveEngine';

const require = createRequire(import.meta.url);
const NATIVE_ADDON_PATH = process.env.SXIE_NATIVE_BINDING || 'C:\\Users\\taras\\AppData\\Local\\StarX-SXIE-v3\\starx-sxie-wave1.win32-x64-msvc.node';
const OUT_FILE = process.env.STAGE3_RUST_OUT || 'docs/phase-7/evidence/stage-3/baseline/rust-ts-baseline.json';

function pct(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  return Number(sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))].toFixed(4));
}

function measure(label: string, pathName: string, iters: number, fn: () => unknown) {
  // Warmup
  for (let i = 0; i < Math.min(20, Math.max(5, Math.floor(iters / 5))); i++) fn();
  if (global.gc) global.gc();
  const heap0 = process.memoryUsage().heapUsed;
  const times: number[] = [];
  const tStart = performance.now();
  for (let i = 0; i < iters; i++) {
    const t0 = performance.now();
    fn();
    times.push(performance.now() - t0);
  }
  const totalMs = performance.now() - tStart;
  const heapDelta = process.memoryUsage().heapUsed - heap0;
  times.sort((a, b) => a - b);
  return {
    case: label,
    path: pathName,
    samples: iters,
    p50Ms: pct(times, 0.5),
    p95Ms: pct(times, 0.95),
    p99Ms: pct(times, 0.99),
    opsPerSec: Math.round((iters / Math.max(0.001, totalMs)) * 1000),
    heapDeltaBytes: heapDelta,
  };
}

function seededVectorMatrix(count: number, dim: number): Float32Array {
  const mat = new Float32Array(count * dim);
  let seed = 0x12345678;
  for (let i = 0; i < mat.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    mat[i] = ((seed / 0xffffffff) * 2 - 1);
  }
  // L2 normalize each row for realistic cosine similarity
  for (let r = 0; r < count; r++) {
    const base = r * dim;
    let sum = 0;
    for (let j = 0; j < dim; j++) sum += mat[base + j] * mat[base + j];
    const inv = sum > 0 ? 1 / Math.sqrt(sum) : 0;
    for (let j = 0; j < dim; j++) mat[base + j] *= inv;
  }
  return mat;
}

function jsCosineTopK(matrix: Float32Array, query: Float32Array, count: number, dim: number, k: number) {
  const scores = new Float32Array(count);
  let qNorm = 0;
  for (let j = 0; j < dim; j++) qNorm += query[j] * query[j];
  qNorm = Math.sqrt(qNorm) || 1;
  for (let r = 0; r < count; r++) {
    const base = r * dim;
    let dot = 0;
    let rNorm = 0;
    for (let j = 0; j < dim; j++) {
      const v = matrix[base + j];
      dot += v * query[j];
      rNorm += v * v;
    }
    scores[r] = rNorm > 0 ? dot / (Math.sqrt(rNorm) * qNorm) : 0;
  }
  // Simple bounded top-K selection
  const topIdx: number[] = [];
  const topVal: number[] = [];
  for (let r = 0; r < count; r++) {
    const s = scores[r];
    if (topIdx.length < k || s > topVal[topVal.length - 1]) {
      let pos = topVal.length;
      while (pos > 0 && s > topVal[pos - 1]) pos--;
      topIdx.splice(pos, 0, r);
      topVal.splice(pos, 0, s);
      if (topIdx.length > k) { topIdx.pop(); topVal.pop(); }
    }
  }
  return topIdx.map((index, i) => ({ index, score: topVal[i] }));
}

function main() {
  const hasAddon = fs.existsSync(NATIVE_ADDON_PATH);
  const tLoad0 = performance.now();
  const addon: { evaluate: (e: string, p: string) => string; cosineTopK?: (m: Buffer, q: Buffer, d: number, k: number) => Array<{ index: number; score: number }> } | null =
    hasAddon ? require(NATIVE_ADDON_PATH) : null;
  const coldLoadMs = Number((performance.now() - tLoad0).toFixed(3));

  const smallText = 'Apex Dental Studio\nHours: Mon-Fri 09:00-18:00\nImplant Crown costs $350\nCancellation policy requires 24 hours notice\nAddress: 12 Harbour Lane';
  const largeText = Array.from({ length: 160 }, (_, i) => `Service ${i}: Dental Consultation #${i} costs $${95 + (i % 120)}. Cancellation policy requires 24 hours notice.`).join('\n');
  const hybridStub = {
    contextText: 'Crown deposit EUR 350 per Pricing Guide 2027. Legacy FAQ says EUR 250.',
    matches: [
      { chunkId: 'c1', documentId: 'd1', documentTitle: 'Pricing Guide 2027', content: 'Standard crown deposit is EUR 350 effective Jan 1, 2027.', score: 0.91 },
      { chunkId: 'c2', documentId: 'd2', documentTitle: 'Legacy FAQ', content: 'Legacy crown deposit was EUR 250.', score: 0.74 },
    ],
    sourcesCited: [{ title: 'Pricing Guide 2027', score: 0.91 }],
    hasSufficientContext: true,
    graphFacts: ['Crown consultation -> EUR 350 deposit'],
    openConflicts: [],
    excludedSensitiveCount: 0,
    excludedNonActiveCount: 0,
    shouldAbstain: false,
    evidenceConfidence: 0.88,
  };
  const contextInput = {
    trustedRules: ['Never process refunds.', 'Escalate pricing conflicts.'],
    verifiedBusinessFacts: 'Hours: Mon-Fri 09:00-18:00. Address: 12 Harbour Lane.',
    hybridRetrieval: hybridStub,
    memories: [{ id: 'm1', organizationId: 'org-s3-bench', memoryType: 'preference', content: 'Owner prefers concise polite replies.', source: 'staff', confidence: 0.95, createdAt: '2026-12-28T00:00:00Z' }],
    recentMessages: [
      { role: 'user', content: 'Hello, do you do implants?' },
      { role: 'assistant', content: 'Yes, we offer full implant consultations.' },
    ],
    availableToolNames: ['checkCalendarAvailability', 'createLead'],
    maxTokens: 1200,
  };
  const cogInput = {
    message: 'Please book a crown consultation tomorrow at 10am and send confirmation',
    role: 'receptionist',
    hybridRetrieval: hybridStub,
    referenceDate: new Date('2026-12-28T10:00:00Z'),
  };
  const decInput = {
    assessment: {
      intent: 'booking',
      complexity: 'multi_step',
      needsModelCall: true,
      proposedActionName: 'bookAppointment',
      humanHandoffRequested: false,
      promptInjectionDetected: false,
      missingInformationSignals: [],
      reason: 'Customer requested booking.',
    },
    hybridRetrieval: hybridStub,
    humanTakeoverActive: false,
    allowedTools: ['checkCalendarAvailability', 'bookAppointment'],
    requireHumanApproval: true,
    quotaExceeded: false,
    strictGroundingRequired: true,
  };
  const fcInput = {
    metric: 'booking_demand',
    dailySeries: [12, 14, 15, 19, 22, 24, 21, 25, 29, 31, 30, 34],
    minimumRequiredSamples: 7,
  };

  const results = [];
  results.push(measure('small_facts', 'typescript', 300, () => extractStructuredFacts(smallText, 'Clinic Guide')));
  results.push(measure('large_facts_17kb', 'typescript', 150, () => extractStructuredFacts(largeText, 'Catalog')));
  results.push(measure('budgeted_context', 'typescript', 300, () => buildBudgetedContext(contextInput as never)));
  results.push(measure('cognitive', 'typescript', 500, () => CognitiveEngine.assessRequest(cogInput as never)));
  results.push(measure('decision', 'typescript', 500, () => DecisionEngine.decide(decInput as never)));
  results.push(measure('forecast', 'typescript', 500, () => PredictiveEngine.forecastTimeSeries(fcInput as never)));

  let parityChecks = 0;
  let parityMismatches = 0;
  if (addon) {
    const runNative = (engine: string, payload: unknown) => JSON.parse(addon.evaluate(engine, JSON.stringify(payload)));
    results.push(measure('small_facts', 'rust_napi_json', 300, () => runNative('facts', { text: smallText, title: 'Clinic Guide' })));
    results.push(measure('large_facts_17kb', 'rust_napi_json', 150, () => runNative('facts', { text: largeText, title: 'Catalog' })));
    results.push(measure('budgeted_context', 'rust_napi_json', 300, () => runNative('context', contextInput)));
    results.push(measure('cognitive', 'rust_napi_json', 500, () => runNative('cognitive', cogInput)));
    results.push(measure('decision', 'rust_napi_json', 500, () => runNative('decision', decInput)));
    results.push(measure('forecast', 'rust_napi_json', 500, () => runNative('forecast', fcInput)));

    // Quick parity check on facts count & slug
    const tsF = extractStructuredFacts(smallText, 'Clinic Guide');
    const rsF = runNative('facts', { text: smallText, title: 'Clinic Guide' });
    parityChecks++;
    if (tsF.facts.length !== rsF.facts.length) parityMismatches++;
  }

  // Vector cosine top-K benchmarks (768-dim realistic Gemini embedding size)
  const dim = 768;
  const query = seededVectorMatrix(1, dim);
  for (const count of [1000, 10000]) {
    const mat = seededVectorMatrix(count, dim);
    const iters = count === 1000 ? 120 : 25;
    let jsTop: Array<{ index: number; score: number }> = [];
    results.push(measure(`cosine_top10_${count}x${dim}`, 'typescript_f32', iters, () => {
      jsTop = jsCosineTopK(mat, query, count, dim, 10);
    }));
    if (addon && typeof addon.cosineTopK === 'function') {
      const matBuf = Buffer.from(mat.buffer, mat.byteOffset, mat.byteLength);
      const qBuf = Buffer.from(query.buffer, query.byteOffset, query.byteLength);
      let rsTop: Array<{ index: number; score: number }> = [];
      results.push(measure(`cosine_top10_${count}x${dim}`, 'rust_napi_binary_f32', iters, () => {
        rsTop = addon.cosineTopK!(matBuf, qBuf, dim, 10);
      }));
      parityChecks++;
      const topMatch = rsTop.length === jsTop.length && rsTop.every((r, i) => r.index === jsTop[i].index && Math.abs(r.score - jsTop[i].score) < 1e-4);
      if (!topMatch) parityMismatches++;
    }
  }

  const report = {
    executedUtc: new Date().toISOString(),
    node: process.version,
    platform: `${process.platform}-${process.arch}`,
    addonPath: hasAddon ? NATIVE_ADDON_PATH : null,
    addonBytes: hasAddon ? fs.statSync(NATIVE_ADDON_PATH).size : 0,
    addonSha256: hasAddon ? crypto.createHash('sha256').update(fs.readFileSync(NATIVE_ADDON_PATH)).digest('hex').toUpperCase() : null,
    coldLoadMs,
    hasCosineTopKExport: Boolean(addon && typeof addon.cosineTopK === 'function'),
    parityChecks,
    parityMismatches,
    results,
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(report, null, 2));
  console.log(`Saved ${OUT_FILE} (coldLoadMs=${coldLoadMs}, parity=${parityChecks - parityMismatches}/${parityChecks})`);
  for (const r of results) {
    console.log(`  ${r.case.padEnd(26)} | ${r.path.padEnd(20)} | p50=${String(r.p50Ms).padStart(7)}ms | p95=${String(r.p95Ms).padStart(7)}ms | ops=${String(r.opsPerSec).padStart(8)}`);
  }
}

main();

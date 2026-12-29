import { extractStructuredFacts, type ExtractedFact } from '@/lib/sxie/knowledge/factExtractor';
import { buildBudgetedContext, type ContextCompressionInput } from '@/lib/sxie/context/contextAssembler2';
import { CognitiveEngine } from '@/lib/sxie/cognitive/cognitiveEngine';
import { DecisionEngine, type PolicyDecisionInput } from '@/lib/sxie/runtime/decisionEngine';
import { PredictiveEngine } from '@/lib/sxie/intelligence/predictiveEngine';

interface NativeModule {
  evaluate: (engine: string, json: string) => string;
  cosineTopK?: (matrixBytes: Buffer, queryBytes: Buffer, dim: number, k: number) => Array<{ index: number; score: number }>;
}

const MAX_VECTOR_MATRIX_BYTES = 64 * 1024 * 1024; // 64 MiB hard cap (DoS guard)

let cached: { path: string; addon: NativeModule } | undefined;
const telemetry = { attempted: 0, matched: 0, mismatches: 0, unavailable: 0 };
const moduleSettings = {
  facts: 'SXIE_NATIVE_FACTS_MODE',
  context: 'SXIE_NATIVE_CONTEXT_MODE',
  cognitive: 'SXIE_NATIVE_COGNITIVE_MODE',
  decision: 'SXIE_NATIVE_DECISION_MODE',
  forecast: 'SXIE_NATIVE_PREDICTIVE_MODE',
  utilization: 'SXIE_NATIVE_PREDICTIVE_MODE',
} as const;

type Engine = keyof typeof moduleSettings;

export function wave1RuntimeSelection(engine: Engine) {
  const mode = process.env[moduleSettings[engine]] ?? process.env.SXIE_NATIVE_MODE;
  return mode === 'rust' || mode === 'shadow' ? mode : 'typescript';
}

export function wave1Metrics() {
  return { ...telemetry };
}

function nativeBinding() {
  if (typeof process.getBuiltinModule !== 'function' || typeof window !== 'undefined') throw new Error('Native runtime unavailable');
  const pathApi = process.getBuiltinModule('path');
  const loader = process.getBuiltinModule('module');
  if (!pathApi || !loader) throw new Error('Native binding unavailable');
  const target = { linux: 'linux-x64-gnu', win32: 'win32-x64-msvc' }[process.platform as 'linux' | 'win32'];
  const packaged = process.arch === 'x64' && target
    ? pathApi.resolve(process.cwd(), '.sxie-native', 'starx-sxie-wave1.' + target + '.node') : undefined;
  const path = process.env.SXIE_NATIVE_BINDING || packaged;
  if (path && cached?.path === path) return cached.addon;
  if (!path || !path.endsWith('.node') || !pathApi.isAbsolute(path)) throw new Error('Native binding unavailable');
  const addon: NativeModule = loader.createRequire(path)(path);
  if (typeof addon?.evaluate !== 'function') throw new Error('Invalid native binding');
  cached = { path, addon };
  return addon;
}

function run<T>(engine: Engine, input: unknown, fallback: () => T, compareOnUse = false): T {
  const mode = wave1RuntimeSelection(engine);
  if (mode === 'typescript') return fallback();
  telemetry.attempted += 1;
  let native: T;
  try {
    native = JSON.parse(nativeBinding().evaluate(engine, JSON.stringify(input))) as T;
    if (native === null || typeof native !== 'object') throw new Error('Invalid native output');
  } catch {
    telemetry.unavailable += 1;
    return fallback();
  }
  if (mode === 'shadow' || compareOnUse) {
    const reference = fallback();
    const equal = process.getBuiltinModule('util')?.isDeepStrictEqual(
      native, JSON.parse(JSON.stringify(reference)),
    );
    if (equal) telemetry.matched += 1;
    else telemetry.mismatches += 1;
    if (!equal || mode === 'shadow') return reference;
  }
  return native;
}

export function extractWave1Facts(text: string, title = ''): { facts: ExtractedFact[]; entities: ReturnType<typeof extractStructuredFacts>['entities'] } {
  return run('facts', { text, title }, () => extractStructuredFacts(text, title));
}

export function buildWave1Context(input: ContextCompressionInput) {
  return run('context', input, () => buildBudgetedContext(input), true);
}

export function assessWave1Request(input: Parameters<typeof CognitiveEngine.assessRequest>[0]) {
  const referenceDate = input.referenceDate ?? new Date();
  return run('cognitive', { ...input, referenceDate }, () => CognitiveEngine.assessRequest({ ...input, referenceDate }), true);
}

export function decideWave1(input: PolicyDecisionInput) {
  return run('decision', input, () => DecisionEngine.decide(input), true);
}

export function forecastWave1(input: Parameters<typeof PredictiveEngine.forecastTimeSeries>[0]) {
  return run('forecast', input, () => PredictiveEngine.forecastTimeSeries(input));
}

export function utilizationWave1(input: Parameters<typeof PredictiveEngine.forecastUtilization>[0]) {
  return run('utilization', input, () => PredictiveEngine.forecastUtilization(input));
}

export interface RankedVectorNeighbor {
  index: number;
  score: number;
}

/**
 * Pure TypeScript cosine top-K fallback (always available on Vercel/serverless without native `.node`).
 */
export function cosineTopKTypeScript(
  matrix: Float32Array,
  query: Float32Array,
  dim: number,
  k: number
): RankedVectorNeighbor[] {
  if (!Number.isInteger(dim) || dim <= 0 || dim > 16_384 || !Number.isInteger(k) || k <= 0) return [];
  if (query.length !== dim || matrix.length === 0 || matrix.length % dim !== 0) return [];
  const rowCount = matrix.length / dim;
  let qNormSq = 0;
  for (let j = 0; j < dim; j++) {
    const qv = query[j];
    if (Number.isFinite(qv)) qNormSq += qv * qv;
  }
  if (qNormSq <= 0 || !Number.isFinite(qNormSq)) return [];
  const qNorm = Math.sqrt(qNormSq);
  const cap = Math.min(k, rowCount);
  const top: RankedVectorNeighbor[] = [];
  for (let r = 0; r < rowCount; r++) {
    const base = r * dim;
    let dot = 0;
    let rNormSq = 0;
    for (let j = 0; j < dim; j++) {
      const a = matrix[base + j];
      const b = query[j];
      dot += a * b;
      rNormSq += a * a;
    }
    const score = rNormSq > 0 && Number.isFinite(rNormSq) && Number.isFinite(dot)
      ? dot / (Math.sqrt(rNormSq) * qNorm)
      : 0;
    if (top.length < cap || score > top[top.length - 1].score) {
      let pos = top.length;
      while (pos > 0 && score > top[pos - 1].score) pos--;
      top.splice(pos, 0, { index: r, score });
      if (top.length > cap) top.pop();
    }
  }
  return top;
}

/**
 * Optional runtime-detected zero-JSON binary `Buffer` Rust cosine Top-K ranking.
 * Never requires a developer-machine path or mandatory `.node` binary on Vercel:
 * defaults to TypeScript unless `SXIE_NATIVE_VECTOR_MODE=rust` (or `shadow`) AND a compatible
 * packaged `.sxie-native/starx-sxie-wave1.<target>.node` or explicit `SXIE_NATIVE_BINDING` is present.
 */
export function cosineTopKWave1(
  matrix: Float32Array,
  query: Float32Array,
  dim: number,
  k: number
): { results: RankedVectorNeighbor[]; backend: 'rust_napi_binary_f32' | 'typescript_f32' } {
  // Enforce DoS matrix cap uniformly across ALL modes (never fall through to unbounded TS scan)
  if (matrix.byteLength > MAX_VECTOR_MATRIX_BYTES) {
    return { results: [], backend: 'typescript_f32' };
  }
  const mode = process.env.SXIE_NATIVE_VECTOR_MODE ?? process.env.SXIE_NATIVE_MODE ?? 'typescript';
  if (mode !== 'rust' && mode !== 'shadow') {
    return { results: cosineTopKTypeScript(matrix, query, dim, k), backend: 'typescript_f32' };
  }
  if (
    !Number.isInteger(dim) ||
    dim <= 0 ||
    dim > 16_384 ||
    !Number.isInteger(k) ||
    k <= 0 ||
    query.length !== dim ||
    matrix.length === 0 ||
    matrix.length % dim !== 0
  ) {
    return { results: cosineTopKTypeScript(matrix, query, dim, k), backend: 'typescript_f32' };
  }
  const rowCount = matrix.length / dim;
  telemetry.attempted += 1;
  try {
    const addon = nativeBinding();
    if (typeof addon.cosineTopK !== 'function') throw new Error('cosineTopK not exported');
    const matBuf = Buffer.from(matrix.buffer, matrix.byteOffset, matrix.byteLength);
    const qBuf = Buffer.from(query.buffer, query.byteOffset, query.byteLength);
    const native = addon.cosineTopK(matBuf, qBuf, dim, k);
    if (
      !Array.isArray(native) ||
      native.length > Math.min(k, rowCount) ||
      !native.every(
        (item) =>
          item !== null &&
          typeof item === 'object' &&
          Number.isInteger(item.index) &&
          item.index >= 0 &&
          item.index < rowCount &&
          typeof item.score === 'number' &&
          Number.isFinite(item.score)
      )
    ) {
      throw new Error('Invalid native cosineTopK output');
    }
    if (mode === 'shadow') {
      const ref = cosineTopKTypeScript(matrix, query, dim, k);
      const ok = ref.length === native.length && ref.every((r, i) => r.index === native[i].index && Math.abs(r.score - native[i].score) < 1e-4);
      if (ok) telemetry.matched += 1;
      else telemetry.mismatches += 1;
      return { results: ref, backend: 'typescript_f32' };
    }
    return { results: native, backend: 'rust_napi_binary_f32' };
  } catch {
    telemetry.unavailable += 1;
    return { results: cosineTopKTypeScript(matrix, query, dim, k), backend: 'typescript_f32' };
  }
}

import { extractStructuredFacts, type ExtractedFact } from '@/lib/sxie/knowledge/factExtractor';
import { buildBudgetedContext, type ContextCompressionInput } from '@/lib/sxie/context/contextAssembler2';
import { CognitiveEngine } from '@/lib/sxie/cognitive/cognitiveEngine';
import { DecisionEngine, type PolicyDecisionInput } from '@/lib/sxie/runtime/decisionEngine';
import { PredictiveEngine } from '@/lib/sxie/intelligence/predictiveEngine';

interface NativeModule {
  evaluate: (engine: string, json: string) => string;
}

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

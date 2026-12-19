import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { isSupabaseAdminConfigured, supabaseAdmin } from '../supabaseAdmin';

export interface AiTurnReceipt {
  operationId: string;
  organizationId: string;
  actorId: string;
}

export type AiTurnOutcome = 'completed' | 'fallback' | 'failed' | 'cancelled' | 'awaiting_approval' | 'uncertain';
const activeTurn = new AsyncLocalStorage<AiTurnReceipt>();

export function aiTurnReceipt(organizationId: string, actorId: string): AiTurnReceipt {
  return { operationId: randomUUID(), organizationId, actorId };
}

function receiptArgs(receipt: AiTurnReceipt) {
  return { p_operation_id: receipt.operationId, p_organization_id: receipt.organizationId, p_actor_id: receipt.actorId };
}

/** Existing workers may supply a receipt already started atomically with their lease. */
export function withStartedAiTurn<T>(receipt: AiTurnReceipt | null, execute: () => Promise<T>): Promise<T> {
  return receipt && isSupabaseAdminConfigured ? activeTurn.run(receipt, execute) : execute();
}

/** One reservation spans the entire operation, including fallback and tool rounds. */
export async function executeBilledAiTurn<T>(
  receipt: AiTurnReceipt | null,
  execute: () => Promise<T>,
  classify: (result: NoInfer<T>) => AiTurnOutcome,
  alreadyStarted = false,
): Promise<T> {
  if (!receipt || !isSupabaseAdminConfigured) return execute();
  const args = receiptArgs(receipt);
  if (!alreadyStarted) {
    const { data, error } = await supabaseAdmin.rpc('begin_billed_ai_execution', args);
    if (error || data !== 'started') throw new Error('AI execution admission could not be verified.');
  }
  let outcome: AiTurnOutcome = 'failed';
  try {
    const result = await activeTurn.run(receipt, execute);
    outcome = classify(result);
    return result;
  } finally {
    try {
      const settlement = await supabaseAdmin.rpc('settle_billed_ai_turn', { ...args, p_outcome: outcome });
      if (settlement.error || !['settled','duplicate'].includes(settlement.data)) {
        console.warn('[AI accounting] Settlement acknowledgement unavailable; durable reconciliation required.');
      }
    } catch {
      // The durable admission remains charged and recoverable. Never re-run an
      // external operation just because its settlement acknowledgement was lost.
      console.warn('[AI accounting] Settlement acknowledgement unavailable; durable reconciliation required.');
    }
  }
}

/** Knowledge storage and lookup already include optional embeddings without an extra wallet debit. */
export async function executeKnowledgeEmbedding<T>(organizationId: string | null | undefined, userId: string,
  purpose: 'index' | 'query', execute: () => Promise<T>, lexicalOnly: () => Promise<T>,
  classify: (result: NoInfer<T>) => AiTurnOutcome): Promise<T> {
  const current = activeTurn.getStore();
  if (current) return !organizationId || current.organizationId === organizationId ? execute() : lexicalOnly();
  if (!isSupabaseAdminConfigured || !organizationId) return lexicalOnly();
  const receipt = aiTurnReceipt(organizationId, userId);
  try {
    const { data, error } = await supabaseAdmin.rpc('admit_knowledge_embedding', { ...receiptArgs(receipt), p_purpose: purpose });
    if (error || data !== 'admitted') return lexicalOnly();
  } catch {
    return lexicalOnly();
  }
  return executeBilledAiTurn(receipt, execute, classify, true);
}

/** Existing bundled operations use the same durable execution and settlement lifecycle. */
export async function executeBundledAiOperation<T>(receipt: AiTurnReceipt,
  resource: 'crm_enrichment' | 'whatsapp_voice_notes', execute: () => Promise<T>,
  classify: (result: NoInfer<T>) => AiTurnOutcome): Promise<T> {
  if (!isSupabaseAdminConfigured) throw new Error('Bundled provider admission unavailable.');
  const { data, error } = await supabaseAdmin.rpc('admit_bundled_ai_operation', {
    ...receiptArgs(receipt), p_resource: resource,
  });
  if (error || data !== 'admitted') throw new Error('Bundled provider admission unavailable or already started.');
  return executeBilledAiTurn(receipt, execute, classify, true);
}

export function providerOutcome(result: { provider: string }): AiTurnOutcome {
  return result.provider === 'gemini' || result.provider === 'nvidia' ? 'completed' : 'fallback';
}

/** Persist dispatch intent before invoking a provider. HTTP receipt is distinct from parsed output. */
export async function recordedAiRequest(provider: 'gemini' | 'nvidia', model: string, request: () => Promise<Response>): Promise<Response> {
  const receipt = activeTurn.getStore();
  if (!receipt) return request();
  const args = { ...receiptArgs(receipt), p_attempt_id: randomUUID() };
  const started = await supabaseAdmin.rpc('begin_billed_ai_attempt', { ...args, p_provider: provider, p_model: model });
  if (started.error || started.data !== true) throw new Error('Provider dispatch admission could not be verified.');
  let state = 'uncertain';
  let httpStatus: number | null = null;
  try {
    const response = await request();
    httpStatus = response.status;
    // Current integrations use bounded, buffered JSON responses. Wait for the
    // response body as well as headers before recording a definitive receipt.
    await response.clone().arrayBuffer();
    state = response.ok ? 'response_received' : response.status >= 500 || response.status === 408 ? 'uncertain' : 'rejected';
    return response;
  } finally {
    try {
      const finish = await supabaseAdmin.rpc('finish_billed_ai_attempt', { ...args, p_state: state, p_http_status: httpStatus });
      if (finish.error || finish.data !== true) console.warn('[AI accounting] Provider receipt acknowledgement unavailable.');
    } catch {
      console.warn('[AI accounting] Provider receipt acknowledgement unavailable.');
    }
  }
}

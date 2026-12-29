/**
 * StarX Autopilot — Cryptographically Bound Approval Engine
 * Binds every approval to: actor, capability, exact SHA-256 input digest,
 * resource scope, plan version, policy version, expiration, and single-use consumption.
 * Enforces anti-self-approval while preserving legitimate single-founder human approval.
 */

import crypto from 'node:crypto';
import type { ExecutiveActionClass } from '@/lib/command/executive';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import type { AutopilotScope, TrustedExecutionContext } from './types';

export function computeCanonicalInputDigest(capabilityId: string, input: Record<string, unknown>): string {
  const sortDeep = (val: unknown): unknown => {
    if (Array.isArray(val)) return val.map(sortDeep);
    if (val && typeof val === 'object') {
      const sorted: Record<string, unknown> = {};
      for (const k of Object.keys(val as Record<string, unknown>).sort()) {
        sorted[k] = sortDeep((val as Record<string, unknown>)[k]);
      }
      return sorted;
    }
    return val;
  };
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ capabilityId, input: sortDeep(input) }))
    .digest('hex');
}

export interface ApprovalBindingCheck {
  approval: {
    status: string;
    capability_id: string;
    resource_scope: string;
    input_digest: string;
    plan_version: number;
    policy_version: number;
    expires_at: string;
    requested_by_user_id: string | null;
    requested_by_actor_type: string;
    reviewed_by_user_id: string | null;
    reviewed_by_actor_type: string | null;
    requires_independent_approver: boolean;
  };
  expectedCapabilityId: string;
  expectedResourceScope: string;
  expectedInputDigest: string;
  expectedPlanVersion: number;
  expectedPolicyVersion: number;
  nowMs?: number;
}

/**
 * Pure deterministic binding verifier (unit-testable with zero DB).
 */
export function verifyApprovalBinding(check: ApprovalBindingCheck): { valid: boolean; code?: string; reason?: string } {
  const { approval } = check;
  const nowMs = check.nowMs ?? Date.now();

  if (approval.status === 'consumed') return { valid: false, code: 'APPROVAL_REUSED', reason: 'Approval has already been consumed.' };
  if (approval.status === 'revoked') return { valid: false, code: 'APPROVAL_REVOKED', reason: 'Approval was revoked.' };
  if (approval.status === 'expired') return { valid: false, code: 'APPROVAL_EXPIRED', reason: 'Approval has expired.' };
  if (approval.status !== 'approved') return { valid: false, code: 'APPROVAL_NOT_APPROVED', reason: `Approval status is "${approval.status}".` };
  if (Date.parse(approval.expires_at) <= nowMs) return { valid: false, code: 'APPROVAL_EXPIRED', reason: 'Approval has expired.' };

  if (approval.reviewed_by_actor_type && approval.reviewed_by_actor_type !== 'human') {
    return { valid: false, code: 'AI_SELF_APPROVAL_BLOCKED', reason: 'AI or automated actors cannot approve actions.' };
  }

  if (
    approval.requires_independent_approver &&
    approval.requested_by_user_id &&
    approval.reviewed_by_user_id === approval.requested_by_user_id
  ) {
    return { valid: false, code: 'INDEPENDENT_APPROVER_REQUIRED', reason: 'This action requires a second independent human approver.' };
  }

  if (approval.capability_id !== check.expectedCapabilityId) {
    return { valid: false, code: 'APPROVAL_CAPABILITY_MISMATCH', reason: 'Approval does not match requested capability.' };
  }
  if (approval.resource_scope !== check.expectedResourceScope) {
    return { valid: false, code: 'APPROVAL_SCOPE_MISMATCH', reason: 'Approval resource scope no longer matches.' };
  }
  if (approval.input_digest !== check.expectedInputDigest) {
    return { valid: false, code: 'APPROVAL_INPUT_CHANGED', reason: 'Inputs changed materially after approval; re-approval required.' };
  }
  if (approval.plan_version !== check.expectedPlanVersion) {
    return { valid: false, code: 'APPROVAL_PLAN_VERSION_CHANGED', reason: 'Plan version changed after approval.' };
  }
  if (approval.policy_version !== check.expectedPolicyVersion) {
    return { valid: false, code: 'APPROVAL_POLICY_VERSION_CHANGED', reason: 'Policy version changed after approval.' };
  }

  return { valid: true };
}

export async function createBoundApprovalRequest(input: {
  domainScope: AutopilotScope;
  organizationId: string | null;
  executionId?: string | null;
  planId?: string | null;
  requestedByUserId: string | null;
  requestedByActorType: string;
  capabilityId: string;
  resourceScope: string;
  params: Record<string, unknown>;
  planVersion?: number;
  policyVersion?: number;
  estimatedCredits?: number;
  estimatedCostCents?: number;
  riskClass: ExecutiveActionClass;
  requiresIndependentApprover?: boolean;
  reason: string;
  expectedEffects?: Record<string, unknown>;
  reversible?: boolean;
  ttlMinutes?: number;
}): Promise<{ id: string; inputDigest: string; expiresAt: string }> {
  const inputDigest = computeCanonicalInputDigest(input.capabilityId, input.params);
  const expiresAt = new Date(Date.now() + (input.ttlMinutes ?? 24 * 60) * 60_000).toISOString();

  if (!isSupabaseAdminConfigured) {
    return { id: crypto.randomUUID(), inputDigest, expiresAt };
  }

  const { data, error } = await supabaseAdmin
    .from('autopilot_approvals')
    .insert({
      domain_scope: input.domainScope,
      organization_id: input.organizationId,
      execution_id: input.executionId ?? null,
      plan_id: input.planId ?? null,
      requested_by_user_id: input.requestedByUserId,
      requested_by_actor_type: input.requestedByActorType,
      capability_id: input.capabilityId,
      resource_scope: input.resourceScope,
      input_digest: inputDigest,
      plan_version: input.planVersion ?? 1,
      policy_version: input.policyVersion ?? 1,
      estimated_credits: input.estimatedCredits ?? 0,
      estimated_cost_cents: input.estimatedCostCents ?? 0,
      risk_class: input.riskClass,
      requires_independent_approver: Boolean(input.requiresIndependentApprover),
      reason: input.reason.slice(0, 500),
      expected_effects_json: input.expectedEffects ?? {},
      reversible: Boolean(input.reversible),
      status: 'pending',
      expires_at: expiresAt,
    })
    .select('id')
    .single();

  if (error || !data) throw new Error('Could not persist bound approval request.');
  return { id: data.id, inputDigest, expiresAt };
}

export async function verifyAndConsumeApproval(input: {
  approvalId: string;
  ctx: TrustedExecutionContext;
  capabilityId: string;
  resourceScope: string;
  params: Record<string, unknown>;
  planVersion?: number;
  policyVersion?: number;
}): Promise<{ ok: boolean; code?: string; reason?: string }> {
  if (!isSupabaseAdminConfigured) {
    return { ok: false, code: 'APPROVAL_STORE_UNAVAILABLE', reason: 'Approval store unavailable.' };
  }

  const { data: row, error } = await supabaseAdmin
    .from('autopilot_approvals')
    .select('*')
    .eq('id', input.approvalId)
    .eq('domain_scope', input.ctx.domainScope)
    .maybeSingle();

  if (error || !row) return { ok: false, code: 'APPROVAL_NOT_FOUND', reason: 'Approval record not found.' };
  if (isProhibitedApprovalRisk(row.risk_class)) {
    return { ok: false, code: 'PROHIBITED_CLASS_D', reason: 'Class D prohibited actions can never be approved or executed.' };
  }
  if (input.ctx.domainScope === 'workspace' && row.organization_id !== input.ctx.organizationId) {
    return { ok: false, code: 'APPROVAL_TENANT_MISMATCH', reason: 'Approval belongs to another workspace.' };
  }

  const check = verifyApprovalBinding({
    approval: row,
    expectedCapabilityId: input.capabilityId,
    expectedResourceScope: input.resourceScope,
    expectedInputDigest: computeCanonicalInputDigest(input.capabilityId, input.params),
    expectedPlanVersion: input.planVersion ?? 1,
    expectedPolicyVersion: input.policyVersion ?? 1,
  });

  if (!check.valid) return { ok: false, code: check.code, reason: check.reason };

  // Atomic single-use consumption with expiry guard (prevents replay & expiry race)
  const nowIso = new Date().toISOString();
  const { data: consumed, error: updErr } = await supabaseAdmin
    .from('autopilot_approvals')
    .update({ status: 'consumed', consumed_at: nowIso })
    .eq('id', input.approvalId)
    .eq('status', 'approved')
    .gt('expires_at', nowIso)
    .select('id')
    .maybeSingle();

  if (updErr || !consumed) {
    return { ok: false, code: 'APPROVAL_REUSED', reason: 'Approval was already consumed or expired concurrently.' };
  }
  return { ok: true };
}

export type ClassCStepUpMethod = 'reauth_otp' | 'password_reauth' | 'biometric_session' | 'hardware_key';

export interface ServerVerifiedStepUpProof {
  source: 'command_step_up_grant' | 'supabase_reauth_otp' | 'verified_mfa_session';
  proofId: string;
  verifiedAtMs: number;
}

export interface ClassCStepUpReceipt {
  payloadB64: string;
  signatureHex: string;
  jti?: string;
  expiresAtIso?: string;
}

const STEP_UP_MAX_TTL_MS = 5 * 60 * 1000;
const consumedStepUpJtis = new Map<string, number>();

export function resetConsumedStepUpJtisForTest(): void {
  if (process.env.NODE_ENV !== 'production') {
    consumedStepUpJtis.clear();
  }
}

function pruneConsumedStepUpJtis(nowMs: number): void {
  if (consumedStepUpJtis.size < 512) return;
  for (const [jti, exp] of consumedStepUpJtis) {
    if (exp <= nowMs) consumedStepUpJtis.delete(jti);
  }
}

function getStepUpSigningSecret(): string {
  const configured = process.env.APPROVAL_STEP_UP_SECRET?.trim();
  if (configured && configured.length >= 24) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('APPROVAL_STEP_UP_SECRET must be configured in production for Class C step-up approvals.');
  }
  return 'dev-only-class-c-step-up-signing-key-v1';
}

/**
 * Mints a short-lived (<=5m), single-use HMAC-SHA256 Class C step-up receipt ONLY
 * after genuine server-side verification (`serverVerifiedProof`).
 * Bound strictly to actor, sessionHash, organization, approvalId, riskClass, and SHA-256 inputDigest.
 */
export function issueClassCStepUpReceipt(input: {
  userId: string;
  sessionHash: string;
  organizationId: string;
  approvalId: string;
  riskClass: string;
  inputDigest: string;
  method: ClassCStepUpMethod;
  serverVerifiedProof: ServerVerifiedStepUpProof;
  nowMs?: number;
  ttlMs?: number;
}): ClassCStepUpReceipt {
  const nowMs = input.nowMs ?? Date.now();
  if (
    !input.serverVerifiedProof?.proofId?.trim() ||
    !Number.isFinite(input.serverVerifiedProof.verifiedAtMs) ||
    nowMs - input.serverVerifiedProof.verifiedAtMs > STEP_UP_MAX_TTL_MS ||
    input.serverVerifiedProof.verifiedAtMs > nowMs + 5_000
  ) {
    throw new Error('Fresh server-verified step-up proof is required before issuing a Class C receipt.');
  }
  if (!input.sessionHash || input.sessionHash.length < 16) {
    throw new Error('Authenticated session hash is required to bind a Class C step-up receipt.');
  }
  if (isProhibitedApprovalRisk(input.riskClass)) {
    throw new Error('Class D prohibited risk cannot receive a step-up approval receipt.');
  }
  const ttlMs = Math.min(Math.max(input.ttlMs ?? STEP_UP_MAX_TTL_MS, 10_000), STEP_UP_MAX_TTL_MS);
  const jti = crypto.randomUUID();
  const payload = {
    v: 2,
    uid: input.userId,
    sid: input.sessionHash,
    org: input.organizationId,
    aid: input.approvalId,
    rc: input.riskClass,
    dig: input.inputDigest,
    mtd: input.method,
    prf: input.serverVerifiedProof.source,
    pid: input.serverVerifiedProof.proofId.trim().slice(0, 128),
    iat: nowMs,
    exp: nowMs + ttlMs,
    jti,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signatureHex = crypto.createHmac('sha256', getStepUpSigningSecret()).update(payloadB64).digest('hex');
  return { payloadB64, signatureHex, jti, expiresAtIso: new Date(nowMs + ttlMs).toISOString() };
}

/**
 * Verifies a server-issued Class C step-up receipt in constant time.
 * Fails closed on missing secret, bad signature, expired window, replay (jti), or mismatched
 * actor/session/org/approval/riskClass/digest.
 */
export function verifyClassCStepUpReceipt(input: {
  receipt: Partial<ClassCStepUpReceipt> | null | undefined;
  expectedUserId: string;
  expectedSessionHash: string | null | undefined;
  expectedOrganizationId: string;
  expectedApprovalId: string;
  expectedRiskClass: string;
  expectedInputDigest: string;
  consume?: boolean;
  nowMs?: number;
}): { valid: boolean; code?: string; reason?: string; method?: ClassCStepUpMethod; jti?: string; expiresAtIso?: string } {
  if (isProhibitedApprovalRisk(input.expectedRiskClass)) {
    return { valid: false, code: 'PROHIBITED_CLASS_D', reason: 'Class D prohibited actions can never be approved.' };
  }
  if (!input.receipt?.payloadB64 || !input.receipt?.signatureHex) {
    return { valid: false, code: 'STEP_UP_REQUIRED', reason: 'Class C high/critical approval requires fresh server-verified step-up authentication.' };
  }
  if (!input.expectedSessionHash || input.expectedSessionHash.length < 16) {
    return { valid: false, code: 'STEP_UP_SESSION_MISSING', reason: 'Session binding is required to verify a Class C step-up receipt.' };
  }
  let secret: string;
  try {
    secret = getStepUpSigningSecret();
  } catch (err) {
    return { valid: false, code: 'STEP_UP_UNCONFIGURED', reason: err instanceof Error ? err.message : 'Step-up secret missing.' };
  }
  const expectedSig = crypto.createHmac('sha256', secret).update(input.receipt.payloadB64).digest('hex');
  const a = Buffer.from(input.receipt.signatureHex, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, code: 'STEP_UP_INVALID_SIGNATURE', reason: 'Step-up receipt signature failed verification.' };
  }
  let decoded: {
    v?: number;
    uid?: string;
    sid?: string;
    org?: string;
    aid?: string;
    rc?: string;
    dig?: string;
    mtd?: ClassCStepUpMethod;
    prf?: string;
    pid?: string;
    iat?: number;
    exp?: number;
    jti?: string;
  };
  try {
    decoded = JSON.parse(Buffer.from(input.receipt.payloadB64, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, code: 'STEP_UP_MALFORMED', reason: 'Malformed step-up receipt payload.' };
  }
  const nowMs = input.nowMs ?? Date.now();
  if (decoded.v !== 2 || !decoded.jti || !decoded.prf || !decoded.pid || typeof decoded.exp !== 'number' || decoded.exp <= nowMs) {
    return { valid: false, code: 'STEP_UP_EXPIRED', reason: 'Step-up verification has expired or is invalid; re-verify to approve.' };
  }
  if (decoded.uid !== input.expectedUserId) {
    return { valid: false, code: 'STEP_UP_ACTOR_MISMATCH', reason: 'Step-up receipt does not match signing operator.' };
  }
  if (decoded.sid !== input.expectedSessionHash) {
    return { valid: false, code: 'STEP_UP_SESSION_MISMATCH', reason: 'Step-up receipt is not bound to the active session.' };
  }
  if (decoded.org !== input.expectedOrganizationId) {
    return { valid: false, code: 'STEP_UP_TENANT_MISMATCH', reason: 'Step-up receipt does not match active workspace.' };
  }
  if (
    decoded.aid !== input.expectedApprovalId ||
    decoded.dig !== input.expectedInputDigest ||
    decoded.rc !== input.expectedRiskClass
  ) {
    return { valid: false, code: 'STEP_UP_BINDING_MISMATCH', reason: 'Step-up receipt is not bound to this approval, risk class, and input digest.' };
  }
  pruneConsumedStepUpJtis(nowMs);
  if (consumedStepUpJtis.has(decoded.jti)) {
    return { valid: false, code: 'STEP_UP_REPLAYED', reason: 'Step-up receipt has already been consumed.' };
  }
  if (input.consume !== false) {
    consumedStepUpJtis.set(decoded.jti, decoded.exp);
  }
  return { valid: true, method: decoded.mtd, jti: decoded.jti, expiresAtIso: new Date(decoded.exp).toISOString() };
}

/**
 * Durable distributed Class C step-up receipt verifier & atomic single-use consumer.
 * Uses PostgreSQL `consume_autopilot_step_up_receipt` RPC so replays fail across
 * multiple processes, restarts, and serverless instances.
 * Fails closed when DB verification is unavailable in production or RPC errors.
 */
export async function verifyAndConsumeDurableClassCStepUp(input: {
  receipt: Partial<ClassCStepUpReceipt> | null | undefined;
  expectedUserId: string;
  expectedSessionHash: string | null | undefined;
  expectedOrganizationId: string;
  expectedApprovalId: string;
  expectedRiskClass: string;
  expectedInputDigest: string;
  nowMs?: number;
}): Promise<{ valid: boolean; code?: string; reason?: string; method?: ClassCStepUpMethod; durable?: boolean }> {
  // 1. Cryptographic & binding check without mutating process-local Set prematurely
  const local = verifyClassCStepUpReceipt({ ...input, consume: false });
  if (!local.valid || !local.jti) return local;

  // 2. Durable atomic consumption in PostgreSQL when configured
  if (!isSupabaseAdminConfigured) {
    if (process.env.NODE_ENV === 'production') {
      return { valid: false, code: 'STEP_UP_STORE_UNAVAILABLE', reason: 'Durable step-up verification ledger is unavailable.' };
    }
    return verifyClassCStepUpReceipt({ ...input, consume: true });
  }

  const { data, error } = await supabaseAdmin.rpc('consume_autopilot_step_up_receipt', {
    p_jti: local.jti,
    p_user_id: input.expectedUserId,
    p_organization_id: input.expectedOrganizationId,
    p_session_hash: input.expectedSessionHash,
    p_approval_id: input.expectedApprovalId,
    p_risk_class: input.expectedRiskClass,
    p_input_digest: input.expectedInputDigest,
  });

  if (error) {
    const rpcMissing = error.code === '42883' || error.code === 'PGRST202';
    if (rpcMissing && process.env.NODE_ENV !== 'production') {
      console.warn('[StarX Step-Up] consume_autopilot_step_up_receipt RPC missing in non-production; using process-local fallback.');
      return { ...verifyClassCStepUpReceipt({ ...input, consume: true }), durable: false };
    }
    return { valid: false, code: 'STEP_UP_STORE_UNAVAILABLE', reason: 'Durable step-up verification RPC failed.' };
  }

  const res = data as { ok?: boolean; code?: string; reason?: string; method?: ClassCStepUpMethod } | null;
  if (!res?.ok) {
    return { valid: false, code: res?.code || 'STEP_UP_REPLAYED', reason: res?.reason || 'Step-up receipt rejected by durable ledger.' };
  }
  return { valid: true, method: res.method ?? local.method, durable: true };
}

/**
 * Persists a newly issued server-verified Class C step-up grant into the durable PG ledger.
 */
export async function persistClassCStepUpGrant(input: {
  jti: string;
  userId: string;
  organizationId: string;
  sessionHash: string;
  approvalId: string;
  riskClass: string;
  inputDigest: string;
  method: ClassCStepUpMethod;
  proofSource: string;
  proofId: string;
  expiresAtIso: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseAdminConfigured) {
    return { ok: false, error: 'Durable step-up store unavailable.' };
  }
  const { error } = await supabaseAdmin.from('autopilot_step_up_grants').insert({
    jti: input.jti,
    user_id: input.userId,
    organization_id: input.organizationId,
    session_hash: input.sessionHash,
    approval_id: input.approvalId,
    risk_class: input.riskClass,
    input_digest: input.inputDigest,
    method: input.method,
    proof_source: input.proofSource,
    proof_id: input.proofId,
    expires_at: input.expiresAtIso,
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export function isProhibitedApprovalRisk(riskClass: string | null | undefined): boolean {
  return String(riskClass || '').toLowerCase() === 'class_d_prohibited';
}

export function isClassCStepUpRequiredForRisk(riskClass: string | null | undefined): boolean {
  const norm = String(riskClass || '').toLowerCase();
  return norm === 'class_c_approval' || norm === 'high' || norm === 'critical' || norm === 'class_d_prohibited';
}

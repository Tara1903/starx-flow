/**
 * StarX Autopilot — Context Minimization & Governed Memory Bridge
 * Reuses canonical GovernedMemoryEngine (sxie_memories).
 * Strictly strips secrets, enforces prompt-injection defense, and respects tenant boundaries.
 */

import { redactAuditValue } from '@/lib/command/audit';
import { GovernedMemoryEngine, detectMaliciousMemoryPayload } from '@/lib/sxie/memory/memoryEngine';
import type { TrustedExecutionContext } from './types';

const SECRET_TEXT_RE =
  /\b(enc:v[12]:[^\s]+|sxf_[a-zA-Z0-9_]{8,}|Bearer\s+[a-zA-Z0-9._-]{16,}|AIza[a-zA-Z0-9_-]{16,}|nvapi-[a-zA-Z0-9_-]{16,}|re_[a-zA-Z0-9_]{16,}|creem_[a-zA-Z0-9_]{12,}|sk_(?:live|test)_[a-zA-Z0-9]{10,}|sk-[a-zA-Z0-9_-]{16,}|gh[pousr]_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9_]{20,}|xox[baprs]-[a-zA-Z0-9-]{10,}|AKIA[0-9A-Z]{16}|eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,})\b/gi;

export function stripSecretsFromText(text: string): string {
  return text.replace(SECRET_TEXT_RE, '[REDACTED_SECRET]');
}

export function screenUntrustedContent(text: string): {
  sanitized: string;
  injectionDetected: boolean;
  secretRedacted: boolean;
} {
  const secretCleaned = stripSecretsFromText(text);
  const secretRedacted = secretCleaned !== text;
  const injectionDetected = detectMaliciousMemoryPayload(secretCleaned);
  return {
    sanitized: injectionDetected
      ? '[UNTRUSTED_CONTENT_FLAGGED: instruction-override pattern neutralized]'
      : secretCleaned,
    injectionDetected,
    secretRedacted,
  };
}

export async function invalidateAutopilotMemory(input: {
  organizationId: string;
  memoryId: string;
}): Promise<{ ok: boolean }> {
  const removed = await GovernedMemoryEngine.invalidateMemory(input.organizationId, input.memoryId);
  return { ok: removed };
}

export function sanitizeAutopilotContext(raw: Record<string, unknown>): Record<string, unknown> {
  return (redactAuditValue(raw) as Record<string, unknown>) || {};
}

export async function buildMinimizedAutopilotContext(input: {
  ctx: TrustedExecutionContext;
  query: string;
  currentRoute?: string;
  resourceType?: string;
  resourceId?: string;
  maxMemories?: number;
}): Promise<{
  scopeSummary: string;
  memories: Array<{ key: string; tier: string; content: string; verified: boolean }>;
  promptInjectionDetected: boolean;
}> {
  const promptInjectionDetected = detectMaliciousMemoryPayload(input.query);
  const cleanMemories: Array<{ key: string; tier: string; content: string; verified: boolean }> = [];

  if (input.ctx.domainScope === 'workspace' && input.ctx.organizationId) {
    const raw = await GovernedMemoryEngine.queryMemories({
      organizationId: input.ctx.organizationId,
      tiers: ['semantic', 'operational', 'pending_task', 'episodic'],
      query: stripSecretsFromText(input.query).slice(0, 200),
      limit: Math.min(8, Math.max(1, input.maxMemories ?? 5)),
    });
    for (const m of raw) {
      cleanMemories.push({
        key: m.memoryKey,
        tier: m.tier,
        content: stripSecretsFromText(m.content).slice(0, 300),
        verified: m.verified,
      });
    }
  }

  return {
    scopeSummary:
      input.ctx.domainScope === 'platform'
        ? `Platform Command scope (${input.ctx.roles.join(', ') || 'admin'}) · route=${input.currentRoute || '/command'}`
        : `Workspace ${input.ctx.organizationId?.slice(0, 8) || 'unknown'} · route=${input.currentRoute || '/dashboard'}`,
    memories: cleanMemories,
    promptInjectionDetected,
  };
}

export async function storeVerifiedOutcomeMemory(input: {
  organizationId: string;
  key: string;
  content: string;
  sourceRef: string;
  retentionDays?: number;
}): Promise<{ stored: boolean; reason?: string }> {
  const safeContent = stripSecretsFromText(input.content);
  if (safeContent.includes('[REDACTED_SECRET]')) {
    return { stored: false, reason: 'secret_content_blocked' };
  }
  return GovernedMemoryEngine.writeMemory({
    organizationId: input.organizationId,
    tier: 'operational',
    memoryKey: input.key,
    content: safeContent,
    sourceRef: input.sourceRef,
    provenanceActor: 'system',
    verified: true,
    retentionDays: input.retentionDays ?? 90,
  });
}

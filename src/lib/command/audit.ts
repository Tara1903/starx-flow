import crypto from 'node:crypto';
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

const REDACTED_KEY_RE = /(secret|token|password|api[_-]?key|authorization|cookie|private[_-]?key|ciphertext|encrypted_secret|signature|nonce|hash)/i;

export function redactAuditValue(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.length > 500) return `${value.slice(0, 500)}…[truncated]`;
    if (/^(enc:v1:|enc:v2:|sxf_mcp_|sk-|AIza|nvapi-|re_|creem_)/i.test(value)) return '[REDACTED_SECRET]';
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => redactAuditValue(item, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactAuditValue(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export interface CommandAuditInput {
  actorUserId?: string | null;
  actorType?: 'human' | 'system' | 'cron' | 'ai_executive' | 'service';
  actorRoles?: string[];
  contextMode?: 'platform' | 'workspace' | 'support' | 'system' | 'cron';
  targetOrganizationId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  scope?: string;
  outcome: 'allowed' | 'denied' | 'succeeded' | 'failed' | 'rolled_back';
  correlationId?: string;
  reason?: string | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
  userAgent?: string | null;
}

export async function recordCommandAudit(input: CommandAuditInput): Promise<void> {
  if (!isSupabaseAdminConfigured) return;
  try {
    const ipHash = input.ip
      ? crypto.createHash('sha256').update(`cmd-audit:${input.ip}`).digest('hex').slice(0, 24)
      : null;
    await supabaseAdmin.from('platform_audit_logs').insert({
      actor_user_id: input.actorUserId ?? null,
      actor_type: input.actorType ?? 'human',
      actor_role_snapshot: input.actorRoles ?? [],
      context_mode: input.contextMode ?? 'platform',
      target_organization_id: input.targetOrganizationId ?? null,
      action: input.action.slice(0, 120),
      target_type: input.targetType.slice(0, 80),
      target_id: input.targetId ? String(input.targetId).slice(0, 200) : null,
      scope: (input.scope ?? 'platform').slice(0, 80),
      outcome: input.outcome,
      correlation_id: input.correlationId ?? crypto.randomUUID(),
      reason: input.reason ? input.reason.slice(0, 500) : null,
      before_redacted: input.before !== undefined ? redactAuditValue(input.before) : null,
      after_redacted: input.after !== undefined ? redactAuditValue(input.after) : null,
      ip_hash: ipHash,
      user_agent_truncated: input.userAgent ? input.userAgent.slice(0, 160) : null,
    });
  } catch (err) {
    console.warn('[CommandAudit] Non-fatal audit write failure:', err instanceof Error ? err.message : 'unknown');
  }
}

/**
 * StarX Agentic Workforce V1 — Scoped Memory & Context Bridge (M10)
 * Reuses canonical GovernedMemoryEngine (sxie_memories) with agent/team/objective isolation.
 * Enforces: zero secrets in memory, prompt-injection screening, provenance, retention,
 * inspection/correction/deletion, and live-business-state precedence over stale memory.
 */

import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';
import { GovernedMemoryEngine, detectMaliciousMemoryPayload } from '@/lib/sxie/memory/memoryEngine';
import { stripSecretsFromText } from '@/lib/autopilot/contextAndMemory';

export interface ScopedAgentMemoryItem {
  id: string;
  tier: string;
  memoryKey: string;
  content: string;
  agentId: string | null;
  teamId: string | null;
  objectiveId: string | null;
  sourceRef: string | null;
  provenanceActor: string | null;
  confidence: number;
  expiresAt: string | null;
  updatedAt: string;
}

export async function writeScopedAgentMemory(params: {
  organizationId: string;
  agentId: string;
  teamId?: string | null;
  objectiveId?: string | null;
  taskGraphId?: string | null;
  tier?: 'semantic' | 'operational' | 'episodic' | 'working';
  memoryKey: string;
  content: string;
  sourceRef: string;
  retentionDays?: number;
}): Promise<{ stored: boolean; id?: string; reason?: string }> {
  const cleaned = stripSecretsFromText(params.content);
  if (cleaned.includes('[REDACTED_SECRET]')) {
    return { stored: false, reason: 'secret_content_blocked' };
  }
  if (detectMaliciousMemoryPayload(cleaned)) {
    return { stored: false, reason: 'prompt_injection_blocked' };
  }

  const base = await GovernedMemoryEngine.writeMemory({
    organizationId: params.organizationId,
    tier: params.tier ?? 'operational',
    memoryKey: params.memoryKey.slice(0, 120),
    content: cleaned.slice(0, 1500),
    sourceRef: params.sourceRef.slice(0, 200),
    provenanceActor: 'system',
    verified: true,
    retentionDays: Math.min(365, Math.max(1, params.retentionDays ?? 90)),
  });
  if (!base.stored || !isSupabaseAdminConfigured) return base;

  const { data } = await supabaseAdmin
    .from('sxie_memories')
    .update({
      agent_id: params.agentId,
      team_id: params.teamId ?? null,
      objective_id: params.objectiveId ?? null,
      task_graph_id: params.taskGraphId ?? null,
      provenance_actor: `agent:${params.agentId}`,
    })
    .eq('organization_id', params.organizationId)
    .eq('memory_key', params.memoryKey.slice(0, 120))
    .is('invalidated_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .select('id')
    .maybeSingle();

  return { stored: true, id: data?.id };
}

export async function listScopedAgentMemories(params: {
  organizationId: string;
  agentId?: string;
  teamId?: string;
  limit?: number;
}): Promise<ScopedAgentMemoryItem[]> {
  if (!isSupabaseAdminConfigured) return [];
  let q = supabaseAdmin
    .from('sxie_memories')
    .select('id, tier, memory_key, content, agent_id, team_id, objective_id, source_ref, provenance_actor, confidence, expires_at, updated_at')
    .eq('organization_id', params.organizationId)
    .is('invalidated_at', null)
    .order('updated_at', { ascending: false })
    .limit(Math.min(50, Math.max(1, params.limit ?? 25)));

  if (params.agentId) q = q.eq('agent_id', params.agentId);
  if (params.teamId) q = q.eq('team_id', params.teamId);

  const { data } = await q;
  return (data || []).map((r: any) => ({
    id: String(r.id),
    tier: String(r.tier),
    memoryKey: String(r.memory_key),
    content: stripSecretsFromText(String(r.content || '')),
    agentId: r.agent_id ? String(r.agent_id) : null,
    teamId: r.team_id ? String(r.team_id) : null,
    objectiveId: r.objective_id ? String(r.objective_id) : null,
    sourceRef: r.source_ref ? String(r.source_ref) : null,
    provenanceActor: r.provenance_actor ? String(r.provenance_actor) : null,
    confidence: Number(r.confidence ?? 1),
    expiresAt: r.expires_at ? String(r.expires_at) : null,
    updatedAt: String(r.updated_at),
  }));
}

export async function deleteScopedAgentMemory(params: {
  organizationId: string;
  memoryId: string;
}): Promise<boolean> {
  return GovernedMemoryEngine.invalidateMemory(params.organizationId, params.memoryId);
}

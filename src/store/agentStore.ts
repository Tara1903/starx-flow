import { create } from 'zustand';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { type Agent, type AgentMemory } from './authStore';
import { crmFetch, resolveClientOrganizationId } from '../lib/crm/crmApi';
import type { AgentExecutionHistoryItem, AgentFleetAnalytics } from '../lib/ai/agentFleetService';
import type { AIPersonalityConfig, AIPersonalityTone } from '../lib/ai/personality';

export type FleetAgent = Agent & {
  tone?: AIPersonalityTone | null;
  personalityConfig?: AIPersonalityConfig;
  supportedLanguages?: string[];
  schedule?: { time: string; timeZone: string; message: string } | null;
  fleetStatus?: string | null;
};

export interface CreateAgentPayload {
  name: string;
  role: string;
  description?: string;
  systemPrompt?: string;
  permissions?: string[];
  knowledgeCategories?: string[];
  allowedHandoffRoles?: string[];
  maxExecutionSteps?: number;
  requireHumanApproval?: boolean;
  tone?: AIPersonalityTone | null;
  personalityConfig?: AIPersonalityConfig;
  supportedLanguages?: string[];
  isActive?: boolean;
}

interface AgentState {
  agents: FleetAgent[];
  agentMemories: AgentMemory[];
  executionHistory: AgentExecutionHistoryItem[];
  fleetAnalytics: AgentFleetAnalytics | null;
  fleetLoading: boolean;
  fleetError: string | null;
  fetchAgents: () => Promise<void>;
  createAgent: (payload: CreateAgentPayload) => Promise<{ ok: boolean; error?: string }>;
  updateAgent: (id: string, updates: Partial<FleetAgent>) => Promise<{ ok: boolean; error?: string }>;
  deleteAgent: (id: string) => Promise<{ ok: boolean; error?: string }>;
  fetchMemories: (leadId?: string) => Promise<void>;
  addMemory: (memory: Omit<AgentMemory, 'id' | 'createdAt'>) => Promise<void>;
  clearMemories: (leadId?: string) => Promise<void>;
  resetAgentStore: () => void;
}

function dbRowToMemory(row: Record<string, unknown>): AgentMemory {
  return {
    id: row.id as string,
    leadId: (row.lead_id as string) || null,
    key: row.key as string,
    value: row.value as string,
    createdAt: row.created_at as string,
  };
}

export const DEFAULT_AGENTS: Agent[] = [];
export const DEFAULT_AGENT_MEMORIES: AgentMemory[] = [];

export const useAgentStore = create<AgentState>((set) => ({
  agents: [],
  agentMemories: [],
  executionHistory: [],
  fleetAnalytics: null,
  fleetLoading: false,
  fleetError: null,

  fetchAgents: async () => {
    set({ fleetLoading: true, fleetError: null });
    const res = await crmFetch<{
      success: boolean;
      agents: FleetAgent[];
      executionHistory: AgentExecutionHistoryItem[];
      analytics: AgentFleetAnalytics;
    }>('/api/agents', { cache: 'no-store' });

    if (!res.ok || !res.data) {
      set({ agents: [], executionHistory: [], fleetAnalytics: null, fleetLoading: false,
        fleetError: res.error || 'Failed to load AI agent fleet' });
      return;
    }

    set({
      agents: Array.isArray(res.data.agents) ? res.data.agents : [],
      executionHistory: Array.isArray(res.data.executionHistory) ? res.data.executionHistory : [],
      fleetAnalytics: res.data.analytics || null,
      fleetLoading: false,
      fleetError: null,
    });
  },

  createAgent: async (payload) => {
    const res = await crmFetch<{ success: boolean; agent: FleetAgent }>('/api/agents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok || !res.data?.agent) {
      return { ok: false, error: res.error || 'Failed to create agent' };
    }
    set((state) => ({
      agents: [...state.agents, res.data!.agent],
    }));
    return { ok: true };
  },

  updateAgent: async (id, updates) => {
    const res = await crmFetch<{ success: boolean; agent: FleetAgent }>(`/api/agents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });

    if (!res.ok || !res.data?.agent) {
      return { ok: false, error: res.error || 'Failed to update agent' };
    }

    set((state) => ({
      agents: state.agents.map((a) => (a.id === id ? res.data!.agent : a)),
    }));
    return { ok: true };
  },

  deleteAgent: async (id) => {
    const res = await crmFetch<{ success: boolean }>(`/api/agents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      return { ok: false, error: res.error || 'Failed to delete agent' };
    }
    set((state) => ({
      agents: state.agents.filter((a) => a.id !== id),
    }));
    return { ok: true };
  },

  fetchMemories: async (leadId) => {
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId || !isSupabaseConfigured) {
      set({ agentMemories: [] });
      return;
    }

    try {
      const orgId = await resolveClientOrganizationId(userId);
      let query = supabase.from('agent_memories').select('*');
      if (orgId && orgId !== userId) {
        query = query.or(`organization_id.eq.${orgId},user_id.eq.${userId}`);
      } else {
        query = query.eq('user_id', userId);
      }
      if (leadId) {
        query = query.eq('lead_id', leadId);
      }

      const { data, error } = await query;
      if (error) {
        console.error('[StarX] Fetch memories error:', error);
        return;
      }

      if (data) {
        set({ agentMemories: data.map(dbRowToMemory) });
      }
    } catch (e) {
      console.error('[StarX] Fetch memories exception:', e);
      set({ agentMemories: [] });
    }
  },

  addMemory: async (memory) => {
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    const tempId = `mem-${Date.now()}`;

    const fresh: AgentMemory = {
      ...memory,
      id: tempId,
      createdAt: new Date().toISOString(),
    };

    set((state) => ({
      agentMemories: [fresh, ...state.agentMemories],
    }));

    if (isSupabaseConfigured && userId) {
      const orgId = await resolveClientOrganizationId(userId);
      const { data, error } = await supabase
        .from('agent_memories')
        .upsert(
          {
            user_id: userId,
            ...(orgId ? { organization_id: orgId } : {}),
            lead_id: memory.leadId,
            key: memory.key,
            value: memory.value,
          },
          { onConflict: 'user_id, lead_id, key' }
        )
        .select()
        .single();

      if (error) {
        console.error('[StarX] Add memory error:', error);
        return;
      }

      if (data) {
        set((state) => ({
          agentMemories: state.agentMemories.map((m) =>
            m.id === tempId ? dbRowToMemory(data) : m
          ),
        }));
      }
    }
  },

  clearMemories: async (leadId) => {
    set((state) => ({
      agentMemories: leadId ? state.agentMemories.filter((m) => m.leadId !== leadId) : [],
    }));

    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (isSupabaseConfigured && userId) {
      const orgId = await resolveClientOrganizationId(userId);
      let query = supabase.from('agent_memories').delete();
      if (orgId && orgId !== userId) {
        query = query.or(`organization_id.eq.${orgId},user_id.eq.${userId}`);
      } else {
        query = query.eq('user_id', userId);
      }
      if (leadId) {
        query = query.eq('lead_id', leadId);
      }
      const { error } = await query;
      if (error) console.error('[StarX] Clear memories error:', error);
    }
  },

  resetAgentStore: () => {
    set({
      agents: [],
      agentMemories: [],
      executionHistory: [],
      fleetAnalytics: null,
      fleetLoading: false,
      fleetError: null,
    });
  },
}));

import { create } from 'zustand';
import { type Agent, type AgentMemory } from './authStore';
import { crmFetch } from '../lib/crm/crmApi';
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
  addMemory: (memory: Omit<AgentMemory, 'id' | 'createdAt'>) => Promise<{ ok: boolean; error?: string }>;
  clearMemories: (leadId?: string) => Promise<{ ok: boolean; error?: string }>;
  resetAgentStore: () => void;
}

function dbRowToMemory(row: Record<string, unknown>): AgentMemory {
  return {
    id: String(row.id),
    leadId: row.lead_id ? String(row.lead_id) : null,
    key: String(row.key),
    value: String(row.value ?? ''),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export const DEFAULT_AGENTS: Agent[] = [];
export const DEFAULT_AGENT_MEMORIES: AgentMemory[] = [];

let storeGeneration = 0;

export const useAgentStore = create<AgentState>((set, get) => ({
  agents: [],
  agentMemories: [],
  executionHistory: [],
  fleetAnalytics: null,
  fleetLoading: false,
  fleetError: null,

  fetchAgents: async () => {
    const gen = storeGeneration;
    set({ fleetLoading: true, fleetError: null });
    const res = await crmFetch<{
      success: boolean;
      agents: FleetAgent[];
      executionHistory: AgentExecutionHistoryItem[];
      analytics: AgentFleetAnalytics;
    }>('/api/agents', { cache: 'no-store' });

    if (gen !== storeGeneration) return;

    if (!res.ok || !res.data) {
      set({
        agents: [],
        executionHistory: [],
        fleetAnalytics: null,
        fleetLoading: false,
        fleetError: res.error || 'Failed to load AI agent fleet',
      });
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
    const gen = storeGeneration;
    const res = await crmFetch<{ success: boolean; agent: FleetAgent }>('/api/agents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok || !res.data?.agent) {
      return { ok: false, error: res.error || 'Failed to create agent' };
    }
    if (gen === storeGeneration) {
      set((state) => ({ agents: [...state.agents, res.data!.agent] }));
    }
    return { ok: true };
  },

  updateAgent: async (id, updates) => {
    const gen = storeGeneration;
    const res = await crmFetch<{ success: boolean; agent: FleetAgent }>(
      `/api/agents/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(updates) }
    );
    if (!res.ok || !res.data?.agent) {
      return { ok: false, error: res.error || 'Failed to update agent' };
    }
    if (gen === storeGeneration) {
      set((state) => ({
        agents: state.agents.map((a) => (a.id === id ? res.data!.agent : a)),
      }));
    }
    return { ok: true };
  },

  deleteAgent: async (id) => {
    const gen = storeGeneration;
    const res = await crmFetch<{ success: boolean }>(`/api/agents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      return { ok: false, error: res.error || 'Failed to delete agent' };
    }
    if (gen === storeGeneration) {
      set((state) => ({
        agents: state.agents.filter((a) => a.id !== id),
      }));
    }
    return { ok: true };
  },

  fetchMemories: async (leadId) => {
    const gen = storeGeneration;
    const qs = leadId ? `?leadId=${encodeURIComponent(leadId)}` : '';
    const res = await crmFetch<{ success: boolean; memories?: Record<string, unknown>[] }>(
      `/api/agents/memories${qs}`,
      { cache: 'no-store' }
    );
    if (gen !== storeGeneration) return;
    if (!res.ok || !Array.isArray(res.data?.memories)) {
      if (res.status === 401 || res.status === 403) {
        set({ agentMemories: [] });
      }
      return;
    }
    set({ agentMemories: res.data.memories.map(dbRowToMemory) });
  },

  addMemory: async (memory) => {
    const gen = storeGeneration;
    const previousMemories = get().agentMemories;
    const tempId = `mem-${Date.now()}`;
    const fresh: AgentMemory = {
      ...memory,
      id: tempId,
      createdAt: new Date().toISOString(),
    };

    set((state) => ({
      agentMemories: [fresh, ...state.agentMemories],
    }));

    const res = await crmFetch<{ success: boolean; memory?: Record<string, unknown> }>(
      '/api/agents/memories',
      {
        method: 'POST',
        body: JSON.stringify({
          leadId: memory.leadId ?? null,
          key: memory.key,
          value: memory.value,
        }),
      }
    );

    if (gen !== storeGeneration) {
      return { ok: res.ok, error: res.ok ? undefined : (res.error ?? undefined) };
    }

    if (!res.ok || !res.data?.memory) {
      set({ agentMemories: previousMemories });
      return { ok: false, error: res.error || 'Failed to save agent memory.' };
    }

    const saved = dbRowToMemory(res.data.memory);
    set((state) => ({
      agentMemories: [
        saved,
        ...state.agentMemories.filter((m) => m.id !== tempId && m.id !== saved.id),
      ],
    }));
    return { ok: true };
  },

  clearMemories: async (leadId) => {
    const gen = storeGeneration;
    const previousMemories = get().agentMemories;
    set((state) => ({
      agentMemories: leadId ? state.agentMemories.filter((m) => m.leadId !== leadId) : [],
    }));

    const qs = leadId ? `?leadId=${encodeURIComponent(leadId)}` : '';
    const res = await crmFetch(`/api/agents/memories${qs}`, { method: 'DELETE' });
    if (gen !== storeGeneration) {
      return { ok: res.ok, error: res.ok ? undefined : (res.error ?? undefined) };
    }
    if (!res.ok) {
      set({ agentMemories: previousMemories });
      return { ok: false, error: res.error || 'Failed to clear agent memories.' };
    }
    return { ok: true };
  },

  resetAgentStore: () => {
    storeGeneration += 1;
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

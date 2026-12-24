import { create } from 'zustand';
import { type BusinessMemory, type BusinessGoal } from './authStore';
import { crmFetch } from '../lib/crm/crmApi';

interface BusinessState {
  businessMemories: BusinessMemory[];
  businessGoals: BusinessGoal[];
  fetchBusinessMemories: () => Promise<void>;
  addBusinessMemory: (memory: Omit<BusinessMemory, 'id'>) => Promise<{ ok: boolean; error?: string }>;
  updateBusinessMemory: (id: string, updates: Partial<BusinessMemory>) => Promise<{ ok: boolean; error?: string }>;
  deleteBusinessMemory: (id: string) => Promise<{ ok: boolean; error?: string }>;
  fetchBusinessGoals: () => Promise<void>;
  addBusinessGoal: (goal: Omit<BusinessGoal, 'id' | 'status'>) => Promise<{ ok: boolean; error?: string }>;
  updateBusinessGoal: (id: string, updates: Partial<BusinessGoal>) => Promise<{ ok: boolean; error?: string }>;
  deleteBusinessGoal: (id: string) => Promise<{ ok: boolean; error?: string }>;
  resetBusinessStore: () => void;
}

function dbRowToBusinessMemory(row: Record<string, unknown>): BusinessMemory {
  return {
    id: String(row.id),
    key: String(row.key),
    value: String(row.value ?? ''),
    category: (row.category as string) || 'general',
  };
}

function dbRowToBusinessGoal(row: Record<string, unknown>): BusinessGoal {
  return {
    id: String(row.id),
    title: String(row.title),
    description: (row.description as string) || '',
    targetValue: Number(row.target_value) || 0,
    currentValue: Number(row.current_value) || 0,
    unit: (row.unit as string) || 'count',
    targetDate: (row.target_date as string) || null,
    status: (row.status as string) || 'active',
  };
}

export const DEFAULT_BUSINESS_MEMORIES: BusinessMemory[] = [];
export const DEFAULT_BUSINESS_GOALS: BusinessGoal[] = [];

let storeGeneration = 0;

export const useBusinessStore = create<BusinessState>((set, get) => ({
  businessMemories: [],
  businessGoals: [],

  fetchBusinessMemories: async () => {
    const gen = storeGeneration;
    const res = await crmFetch<{ success: boolean; memories?: Record<string, unknown>[] }>(
      '/api/business/memories',
      { cache: 'no-store' }
    );
    if (gen !== storeGeneration) return;
    if (!res.ok || !Array.isArray(res.data?.memories)) {
      set({ businessMemories: [] });
      return;
    }
    set({ businessMemories: res.data.memories.map(dbRowToBusinessMemory) });
  },

  addBusinessMemory: async (memory) => {
    const gen = storeGeneration;
    const previous = get().businessMemories;
    const tempId = `bm-${Date.now()}`;
    set({ businessMemories: [...previous, { ...memory, id: tempId }] });

    const res = await crmFetch<{ success: boolean; memory?: Record<string, unknown> }>(
      '/api/business/memories',
      { method: 'POST', body: JSON.stringify(memory) }
    );
    if (gen !== storeGeneration) return { ok: res.ok, error: res.error ?? undefined };
    if (!res.ok || !res.data?.memory) {
      set({ businessMemories: previous });
      return { ok: false, error: res.error || 'Failed to save business memory.' };
    }
    const saved = dbRowToBusinessMemory(res.data.memory);
    set((state) => ({
      businessMemories: state.businessMemories.map((m) => (m.id === tempId ? saved : m)),
    }));
    return { ok: true };
  },

  updateBusinessMemory: async (id, updates) => {
    const gen = storeGeneration;
    const previous = get().businessMemories;
    set({
      businessMemories: previous.map((m) => (m.id === id ? { ...m, ...updates } : m)),
    });

    const res = await crmFetch<{ success: boolean; memory?: Record<string, unknown> }>(
      '/api/business/memories',
      { method: 'PATCH', body: JSON.stringify({ id, ...updates }) }
    );
    if (gen !== storeGeneration) return { ok: res.ok, error: res.error ?? undefined };
    if (!res.ok || !res.data?.memory) {
      set({ businessMemories: previous });
      return { ok: false, error: res.error || 'Failed to update business memory.' };
    }
    return { ok: true };
  },

  deleteBusinessMemory: async (id) => {
    const gen = storeGeneration;
    const previous = get().businessMemories;
    set({ businessMemories: previous.filter((m) => m.id !== id) });

    const res = await crmFetch(`/api/business/memories?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (gen !== storeGeneration) return { ok: res.ok, error: res.error ?? undefined };
    if (!res.ok) {
      set({ businessMemories: previous });
      return { ok: false, error: res.error || 'Failed to delete business memory.' };
    }
    return { ok: true };
  },

  fetchBusinessGoals: async () => {
    const gen = storeGeneration;
    const res = await crmFetch<{ success: boolean; goals?: Record<string, unknown>[] }>(
      '/api/business/goals',
      { cache: 'no-store' }
    );
    if (gen !== storeGeneration) return;
    if (!res.ok || !Array.isArray(res.data?.goals)) {
      set({ businessGoals: [] });
      return;
    }
    set({ businessGoals: res.data.goals.map(dbRowToBusinessGoal) });
  },

  addBusinessGoal: async (goal) => {
    const gen = storeGeneration;
    const previous = get().businessGoals;
    const tempId = `bg-${Date.now()}`;
    set({ businessGoals: [...previous, { ...goal, id: tempId, status: 'active' }] });

    const res = await crmFetch<{ success: boolean; goal?: Record<string, unknown> }>(
      '/api/business/goals',
      { method: 'POST', body: JSON.stringify(goal) }
    );
    if (gen !== storeGeneration) return { ok: res.ok, error: res.error ?? undefined };
    if (!res.ok || !res.data?.goal) {
      set({ businessGoals: previous });
      return { ok: false, error: res.error || 'Failed to create business goal.' };
    }
    const saved = dbRowToBusinessGoal(res.data.goal);
    set((state) => ({
      businessGoals: state.businessGoals.map((g) => (g.id === tempId ? saved : g)),
    }));
    return { ok: true };
  },

  updateBusinessGoal: async (id, updates) => {
    const gen = storeGeneration;
    const previous = get().businessGoals;
    set({
      businessGoals: previous.map((g) => (g.id === id ? { ...g, ...updates } : g)),
    });

    const res = await crmFetch<{ success: boolean; goal?: Record<string, unknown> }>(
      '/api/business/goals',
      { method: 'PATCH', body: JSON.stringify({ id, ...updates }) }
    );
    if (gen !== storeGeneration) return { ok: res.ok, error: res.error ?? undefined };
    if (!res.ok || !res.data?.goal) {
      set({ businessGoals: previous });
      return { ok: false, error: res.error || 'Failed to update business goal.' };
    }
    return { ok: true };
  },

  deleteBusinessGoal: async (id) => {
    const gen = storeGeneration;
    const previous = get().businessGoals;
    set({ businessGoals: previous.filter((g) => g.id !== id) });

    const res = await crmFetch(`/api/business/goals?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (gen !== storeGeneration) return { ok: res.ok, error: res.error ?? undefined };
    if (!res.ok) {
      set({ businessGoals: previous });
      return { ok: false, error: res.error || 'Failed to delete business goal.' };
    }
    return { ok: true };
  },

  resetBusinessStore: () => {
    storeGeneration += 1;
    set({ businessMemories: [], businessGoals: [] });
  },
}));

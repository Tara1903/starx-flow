"use client";

import { create } from 'zustand';
import { crmFetch } from '../lib/crm/crmApi';
import type { AutomationTemplateDefinition } from '../lib/workflows/industryTemplates';

export interface WorkspaceWorkflowRecord {
  id: string;
  userId: string;
  organizationId: string | null;
  name: string;
  description: string;
  trigger: string;
  action: string;
  isActive: boolean;
  channel: string;
  aiTone: string;
  customPrompt: string;
  executionsCount: number;
  successRate: number;
  savedHours: number;
  config: Record<string, any>;
  templateId?: string | null;
  industryId?: string | null;
  editVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowTemplateItem extends AutomationTemplateDefinition {
  isIndustryMatch: boolean;
}

interface WorkflowStoreState {
  workflows: WorkspaceWorkflowRecord[];
  templates: WorkflowTemplateItem[];
  industryLabel: string | null;
  categoryLabel: string | null;
  loading: boolean;
  templatesLoading: boolean;
  error: string | null;
  fetchWorkflows: () => Promise<void>;
  fetchTemplates: () => Promise<void>;
  createWorkflow: (payload: {
    name: string;
    description?: string;
    trigger: string;
    action: string;
    channel: string;
    aiTone?: string;
    customPrompt?: string;
    isActive?: boolean;
    config?: Record<string, any>;
    templateId?: string | null;
    industryId?: string | null;
  }) => Promise<{ ok: boolean; workflow?: WorkspaceWorkflowRecord; error?: string }>;
  updateWorkflow: (
    id: string,
    updates: Partial<{
      name: string;
      description: string;
      trigger: string;
      action: string;
      channel: string;
      aiTone: string;
      customPrompt: string;
      isActive: boolean;
      config: Record<string, any>;
    }>,
    expectedVersion?: number
  ) => Promise<{ ok: boolean; workflow?: WorkspaceWorkflowRecord; error?: string }>;
  deleteWorkflow: (id: string) => Promise<{ ok: boolean; error?: string }>;
  dryRunTemplate: (params: {
    templateId: string;
    variables?: Record<string, string>;
    customPrompt?: string;
    sampleMessage: string;
    simulateOutsideHours?: boolean;
  }) => Promise<{ ok: boolean; dryRun?: any; error?: string }>;
  installTemplateDraft: (params: {
    templateId: string;
    variables?: Record<string, string>;
    customName?: string;
    customPrompt?: string;
    channel?: string;
  }) => Promise<{ ok: boolean; workflow?: WorkspaceWorkflowRecord; error?: string }>;
}

export const useWorkflowStore = create<WorkflowStoreState>((set, get) => ({
  workflows: [],
  templates: [],
  industryLabel: null,
  categoryLabel: null,
  loading: false,
  templatesLoading: false,
  error: null,

  fetchWorkflows: async () => {
    set({ loading: true, error: null });
    const res = await crmFetch<{ success: boolean; workflows?: WorkspaceWorkflowRecord[] }>(
      '/api/workflows',
      { cache: 'no-store' }
    );
    if (!res.ok || !res.data?.success) {
      set({ loading: false, error: res.error || 'Failed to load workspace workflows' });
      return;
    }
    set({
      workflows: Array.isArray(res.data.workflows) ? res.data.workflows : [],
      loading: false,
      error: null,
    });
  },

  fetchTemplates: async () => {
    set({ templatesLoading: true });
    const res = await crmFetch<{
      success: boolean;
      industry?: { industryLabel?: string; categoryLabel?: string };
      templates?: WorkflowTemplateItem[];
    }>('/api/workflows/templates', { cache: 'no-store' });
    if (res.ok && res.data?.success) {
      set({
        templates: Array.isArray(res.data.templates) ? res.data.templates : [],
        industryLabel: res.data.industry?.industryLabel || null,
        categoryLabel: res.data.industry?.categoryLabel || null,
        templatesLoading: false,
      });
    } else {
      set({ templatesLoading: false });
    }
  },

  createWorkflow: async (payload) => {
    const res = await crmFetch<{ success: boolean; workflow?: WorkspaceWorkflowRecord }>(
      '/api/workflows',
      { method: 'POST', body: JSON.stringify(payload) }
    );
    if (!res.ok || !res.data?.workflow) {
      return { ok: false, error: res.error || 'Failed to create workflow' };
    }
    set((s) => ({ workflows: [res.data!.workflow!, ...s.workflows] }));
    return { ok: true, workflow: res.data.workflow };
  },

  updateWorkflow: async (id, updates, expectedVersion) => {
    const revision = expectedVersion ?? get().workflows.find((workflow) => workflow.id === id)?.editVersion;
    if (revision === undefined) {
      return { ok: false, error: 'Reopen the workflow before saving to load its current version.' };
    }
    const res = await crmFetch<{ success: boolean; workflow?: WorkspaceWorkflowRecord }>(
      `/api/workflows/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ ...updates, expectedVersion: revision }) }
    );
    if (!res.ok || !res.data?.workflow) {
      return { ok: false, error: res.error || 'Failed to update workflow' };
    }
    set((s) => ({
      workflows: s.workflows.map((w) => (w.id === id ? res.data!.workflow! : w)),
    }));
    return { ok: true, workflow: res.data.workflow };
  },

  deleteWorkflow: async (id) => {
    const res = await crmFetch<{ success: boolean }>(
      `/api/workflows/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    if (!res.ok) {
      return { ok: false, error: res.error || 'Failed to delete workflow' };
    }
    set((s) => ({ workflows: s.workflows.filter((w) => w.id !== id) }));
    return { ok: true };
  },

  dryRunTemplate: async (params) => {
    const res = await crmFetch<{ success: boolean; dryRun?: any }>('/api/workflows/templates', {
      method: 'POST',
      body: JSON.stringify({ action: 'dry_run', ...params }),
    });
    if (!res.ok || !res.data?.dryRun) {
      return { ok: false, error: res.error || 'Dry run failed' };
    }
    return { ok: true, dryRun: res.data.dryRun };
  },

  installTemplateDraft: async (params) => {
    const res = await crmFetch<{ success: boolean; workflow?: WorkspaceWorkflowRecord }>(
      '/api/workflows/templates',
      {
        method: 'POST',
        body: JSON.stringify({ action: 'install', ...params }),
      }
    );
    if (!res.ok || !res.data?.workflow) {
      return { ok: false, error: res.error || 'Could not install template draft' };
    }
    const existingIds = new Set(get().workflows.map((w) => w.id));
    if (!existingIds.has(res.data.workflow.id)) {
      set((s) => ({ workflows: [res.data!.workflow!, ...s.workflows] }));
    }
    return { ok: true, workflow: res.data.workflow };
  },
}));

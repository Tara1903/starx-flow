import { create } from 'zustand';
import { crmFetch } from '../lib/crm/crmApi';
import type { Task } from '../types/database';

interface TaskState {
  tasks: Task[];
  organizationId: string | null;
  nextPage: number | null;
  isLoading: boolean;
  error: string | null;
  fetchTasks: () => Promise<void>;
  loadMoreTasks: () => Promise<void>;
  createTask: (data: {
    title: string;
    description?: string;
    priority?: Task['priority'];
    dueDate?: string;
    assigneeId?: string | null;
  }) => Promise<{ task: Task | null; error: string | null }>;
  updateTaskStatus: (id: string, status: Task['status']) => Promise<{ error: string | null }>;
  updateTaskAssignee: (id: string, assigneeId: string | null) => Promise<{ error: string | null }>;
  deleteTask: (id: string) => Promise<{ error: string | null }>;
}

export const DEFAULT_TASKS: Task[] = [];

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  organizationId: null,
  nextPage: null,
  isLoading: false,
  error: null,
  fetchTasks: async () => {
    set({ isLoading: true, error: null, tasks: [], nextPage: null });
    const result = await crmFetch<{ tasks: Task[]; organizationId: string; nextPage: number | null }>('/api/tasks', { cache: 'no-store' });
    if (!result.ok || !result.data) {
      set({ isLoading: false, error: result.error || 'Could not load tasks.' });
      return;
    }
    set({
      tasks: result.data.tasks,
      organizationId: result.data.organizationId,
      nextPage: result.data.nextPage,
      isLoading: false,
      error: null,
    });
  },
  loadMoreTasks: async () => {
    const page = get().nextPage;
    if (!page || get().isLoading) return;
    set({ isLoading: true, error: null });
    const result = await crmFetch<{ tasks: Task[]; organizationId: string; nextPage: number | null }>(
      `/api/tasks?page=${page}`, { cache: 'no-store' }
    );
    if (!result.ok || !result.data || result.data.organizationId !== get().organizationId) {
      set({ isLoading: false, error: result.error || 'Could not load more tasks.' });
      return;
    }
    set(state => ({
      tasks: [...state.tasks, ...result.data!.tasks.filter(task => !state.tasks.some(existing => existing.id === task.id))],
      nextPage: result.data!.nextPage,
      isLoading: false,
    }));
  },
  createTask: async (data) => {
    const result = await crmFetch<{ task: Task }>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (!result.ok || !result.data?.task) {
      return { task: null, error: result.error || 'Could not create task.' };
    }
    const task = result.data.task;
    if ((task.organization_id ?? task.user_id) === get().organizationId) {
      set(state => ({ tasks: [task, ...state.tasks] }));
    }
    return { task, error: null };
  },
  updateTaskStatus: async (id, status) => {
    const result = await crmFetch<{ task: Task }>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (!result.ok || !result.data?.task) return { error: result.error || 'Could not update task.' };
    const saved = result.data.task;
    set(state => ({ tasks: state.tasks.map(task => task.id === id ? { ...task, status: saved.status } : task) }));
    return { error: null };
  },
  updateTaskAssignee: async (id, assigneeId) => {
    const result = await crmFetch<{ task: Task }>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ assigneeId }),
    });
    if (!result.ok || !result.data?.task) return { error: result.error || 'Could not assign task.' };
    const saved = result.data.task;
    set(state => ({ tasks: state.tasks.map(task => task.id === id ? { ...task, assignee_id: saved.assignee_id } : task) }));
    return { error: null };
  },
  deleteTask: async (id) => {
    const result = await crmFetch<{ success: boolean }>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!result.ok || !result.data?.success) return { error: result.error || 'Could not delete task.' };
    set(state => ({ tasks: state.tasks.filter(task => task.id !== id) }));
    return { error: null };
  },
}));

'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { crmFetch, type WorkspaceSelection } from '@/lib/crm/crmApi';
import { useAuthStore } from '@/store/authStore';
import {
  type EntitlementSnapshot,
} from '@/components/commercial/useEntitlements';
import { resetAllTenantStores } from './resetTenantStores';

export const WORKSPACE_CHANGED_EVENT = 'starx:workspace-changed';

export interface WorkspaceLocaleSettings {
  timezone: string;
  currency: string;
}

export interface WorkspaceContextValue {
  scope: WorkspaceSelection | null;
  entitlements: EntitlementSnapshot | null;
  loading: boolean;
  switching: boolean;
  creating: boolean;
  error: string;
  workspaceGeneration: number;
  isReadOnly: boolean;
  canManageBilling: boolean;
  locale: WorkspaceLocaleSettings;
  clearError: () => void;
  refreshWorkspace: () => Promise<void>;
  refreshEntitlements: () => Promise<void>;
  switchWorkspace: (organizationId: string) => Promise<{ ok: boolean; error?: string }>;
  createWorkspace: (name: string) => Promise<{ ok: boolean; error?: string }>;
  getAbortSignal: () => AbortSignal | undefined;
  formatWorkspaceDate: (value: string | number | Date, options?: Intl.DateTimeFormatOptions) => string;
  formatWorkspaceCurrency: (amount: number, currencyOverride?: string) => string;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function extractLocale(scope: WorkspaceSelection | null): WorkspaceLocaleSettings {
  const active = scope?.workspaces.find((w) => w.id === scope.organizationId) as
    | { timezone?: string; currency?: string }
    | undefined;
  const tz =
    typeof active?.timezone === 'string' && active.timezone.trim()
      ? active.timezone.trim()
      : 'UTC';
  const cur =
    typeof active?.currency === 'string' && /^[A-Z]{3}$/.test(active.currency.trim())
      ? active.currency.trim()
      : 'USD';
  return { timezone: tz, currency: cur };
}

export function WorkspaceContextProvider({ children }: { children: React.ReactNode }) {
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const authLoading = useAuthStore((s) => s.isLoading);
  const user = useAuthStore((s) => s.user);
  const userId = user?.id;

  const [scope, setScope] = useState<WorkspaceSelection | null>(null);
  const [entitlements, setEntitlements] = useState<EntitlementSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [workspaceGeneration, setWorkspaceGeneration] = useState(0);

  const generationRef = useRef(0);
  const switchGenRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const switchAbortRef = useRef<AbortController | null>(null);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const userIdRef = useRef<string | undefined>(userId);
  userIdRef.current = userId;

  const beginGeneration = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    generationRef.current += 1;
    setWorkspaceGeneration(generationRef.current);
    return { gen: generationRef.current, signal: controller.signal };
  }, []);

  const fetchEntitlementsInternal = useCallback(async (gen: number, signal?: AbortSignal) => {
    try {
      const res = await fetch('/api/entitlements', {
        credentials: 'include',
        cache: 'no-store',
        signal,
      });
      if (gen !== generationRef.current) return;
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (gen !== generationRef.current) return;
        if (json?.entitlements) {
          setEntitlements(json as EntitlementSnapshot);
        }
      }
    } catch {
      // Aborted or offline
    }
  }, []);

  const loadWorkspaceAndEntitlements = useCallback(
    async (opts?: { resetStores?: boolean }): Promise<{ ok: boolean; organizationId: string | null; selectionRequired: boolean }> => {
      const currentUserId = userIdRef.current;
      if (!currentUserId) {
        setScope(null);
        setEntitlements(null);
        setLoading(false);
        return { ok: false, organizationId: null, selectionRequired: false };
      }

      if (opts?.resetStores) {
        resetAllTenantStores({ preserveActiveSection: true });
      }

      const { gen, signal } = beginGeneration();
      setLoading(true);
      setError('');

      const scopeResult = await crmFetch<WorkspaceSelection>('/api/team/workspaces', {
        cache: 'no-store',
        signal,
      });

      if (gen !== generationRef.current || userIdRef.current !== currentUserId) {
        return { ok: false, organizationId: null, selectionRequired: false };
      }

      let resolvedOrgId: string | null = null;
      let selectionRequired = false;
      let ok = false;

      if (scopeResult.ok && scopeResult.data?.userId === currentUserId) {
        ok = true;
        resolvedOrgId = scopeResult.data.organizationId ?? null;
        selectionRequired = Boolean(scopeResult.data.selectionRequired);
        setScope(scopeResult.data);
        if (resolvedOrgId && !selectionRequired) {
          const dashboard = useAuthStore.getState();
          void dashboard.fetchWorkflows(resolvedOrgId);
          void dashboard.fetchChannels(resolvedOrgId);
          void dashboard.fetchLogs(resolvedOrgId);
          void dashboard.fetchChartData(resolvedOrgId);
          await fetchEntitlementsInternal(gen, signal);
        } else {
          resetAllTenantStores({ preserveActiveSection: true });
          setEntitlements(null);
        }
      } else if (!signal.aborted) {
        resetAllTenantStores({ preserveActiveSection: true });
        setScope(null);
        setEntitlements(null);
        setError(scopeResult.error || 'Could not verify your workspace. Try again.');
      }

      if (gen === generationRef.current) {
        setLoading(false);
      }
      return { ok, organizationId: resolvedOrgId, selectionRequired };
    },
    [beginGeneration, fetchEntitlementsInternal]
  );

  useEffect(() => {
    if (authLoading) return;
    if (!isLoggedIn || !userId) {
      generationRef.current += 1;
      switchGenRef.current += 1;
      abortRef.current?.abort();
      switchAbortRef.current?.abort();
      refreshAbortRef.current?.abort();
      setScope(null);
      setEntitlements(null);
      setSwitching(false);
      setCreating(false);
      setError('');
      setLoading(false);
      return;
    }
    void loadWorkspaceAndEntitlements();
    return () => {
      generationRef.current += 1;
      switchGenRef.current += 1;
      abortRef.current?.abort();
      switchAbortRef.current?.abort();
      refreshAbortRef.current?.abort();
    };
  }, [authLoading, isLoggedIn, userId, loadWorkspaceAndEntitlements]);

  useEffect(() => {
    const handler = () => {
      refreshAbortRef.current?.abort();
      const controller = new AbortController();
      refreshAbortRef.current = controller;
      void fetchEntitlementsInternal(generationRef.current, controller.signal);
    };
    window.addEventListener('starx:entitlements-refresh', handler);
    return () => {
      window.removeEventListener('starx:entitlements-refresh', handler);
      refreshAbortRef.current?.abort();
    };
  }, [fetchEntitlementsInternal]);

  const switchWorkspace = useCallback(
    async (organizationId: string) => {
      const expectedUserId = userIdRef.current;
      if (!expectedUserId || !organizationId) {
        return { ok: false, error: 'Invalid workspace selection.' };
      }

      switchAbortRef.current?.abort();
      const controller = new AbortController();
      switchAbortRef.current = controller;
      const mySwitchGen = ++switchGenRef.current;

      setCreating(false);
      setSwitching(true);
      setError('');

      const result = await crmFetch('/api/team/workspaces', {
        method: 'POST',
        signal: controller.signal,
        body: JSON.stringify({ action: 'select', organizationId }),
      });

      if (mySwitchGen !== switchGenRef.current || userIdRef.current !== expectedUserId) {
        return { ok: false };
      }

      if (!result.ok) {
        const msg = result.error || 'Could not switch workspace.';
        setError(msg);
        setSwitching(false);
        return { ok: false, error: msg };
      }

      const loaded = await loadWorkspaceAndEntitlements({ resetStores: true });
      if (mySwitchGen !== switchGenRef.current || userIdRef.current !== expectedUserId) {
        return { ok: false };
      }

      if (loaded.ok && loaded.organizationId && !loaded.selectionRequired) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent(WORKSPACE_CHANGED_EVENT, {
              detail: { organizationId: loaded.organizationId, generation: generationRef.current },
            })
          );
        }
      }
      setSwitching(false);
      return { ok: loaded.ok, error: loaded.ok ? undefined : 'Could not reload workspace state.' };
    },
    [loadWorkspaceAndEntitlements]
  );

  const createWorkspace = useCallback(
    async (name: string) => {
      const expectedUserId = userIdRef.current;
      const trimmed = name.trim();
      if (!expectedUserId) return { ok: false, error: 'Sign in required.' };
      if (trimmed.length < 2) {
        return { ok: false, error: 'Workspace name must be at least 2 characters.' };
      }

      switchAbortRef.current?.abort();
      const controller = new AbortController();
      switchAbortRef.current = controller;
      const mySwitchGen = ++switchGenRef.current;

      setSwitching(false);
      setCreating(true);
      setError('');

      const result = await crmFetch<{ success?: boolean; workspace?: { id?: string } }>(
        '/api/team/workspaces',
        {
          method: 'POST',
          signal: controller.signal,
          body: JSON.stringify({ action: 'create', name: trimmed }),
        }
      );

      if (mySwitchGen !== switchGenRef.current || userIdRef.current !== expectedUserId) {
        return { ok: false };
      }

      if (!result.ok) {
        const msg = result.error || 'Could not create workspace.';
        setError(msg);
        setCreating(false);
        return { ok: false, error: msg };
      }

      const createdOrgId = result.data?.workspace?.id ?? null;
      const loaded = await loadWorkspaceAndEntitlements({ resetStores: true });
      if (mySwitchGen !== switchGenRef.current || userIdRef.current !== expectedUserId) {
        return { ok: false };
      }

      if (loaded.ok && (loaded.organizationId || createdOrgId) && !loaded.selectionRequired) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent(WORKSPACE_CHANGED_EVENT, {
              detail: {
                organizationId: loaded.organizationId ?? createdOrgId,
                generation: generationRef.current,
              },
            })
          );
        }
      }
      setCreating(false);
      return { ok: loaded.ok, error: loaded.ok ? undefined : 'Could not reload workspace state.' };
    },
    [loadWorkspaceAndEntitlements]
  );

  const activeScope = scope?.userId === userId ? scope : null;
  const locale = useMemo(() => extractLocale(activeScope), [activeScope]);

  const formatWorkspaceDate = useCallback(
    (value: string | number | Date, options?: Intl.DateTimeFormatOptions) => {
      try {
        const date = value instanceof Date ? value : new Date(value);
        if (Number.isNaN(date.getTime())) return '—';
        return new Intl.DateTimeFormat('en-US', {
          timeZone: locale.timezone,
          ...options,
        }).format(date);
      } catch {
        return new Date(value).toLocaleDateString('en-US', options);
      }
    },
    [locale.timezone]
  );

  const formatWorkspaceCurrency = useCallback(
    (amount: number, currencyOverride?: string) => {
      const code =
        currencyOverride && /^[A-Z]{3}$/.test(currencyOverride)
          ? currencyOverride
          : locale.currency;
      try {
        return new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: code,
          maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
        }).format(Number.isFinite(amount) ? amount : 0);
      } catch {
        return `${code} ${Number(amount || 0).toFixed(2)}`;
      }
    },
    [locale.currency]
  );

  const scopedEntitlements =
    entitlements &&
    activeScope?.organizationId &&
    entitlements.entitlements?.organizationId === activeScope.organizationId
      ? entitlements
      : null;

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      scope: activeScope,
      entitlements: scopedEntitlements,
      loading,
      switching,
      creating,
      error,
      workspaceGeneration,
      isReadOnly: Boolean(scopedEntitlements?.entitlements?.isReadOnly),
      canManageBilling: Boolean(
        activeScope?.organizationId &&
          activeScope.organizationId !== userId &&
          activeScope.role === 'owner'
      ),
      locale,
      clearError: () => setError(''),
      refreshWorkspace: async () => {
        await loadWorkspaceAndEntitlements();
      },
      refreshEntitlements: () => {
        refreshAbortRef.current?.abort();
        const controller = new AbortController();
        refreshAbortRef.current = controller;
        return fetchEntitlementsInternal(generationRef.current, controller.signal);
      },
      switchWorkspace,
      createWorkspace,
      getAbortSignal: () => abortRef.current?.signal,
      formatWorkspaceDate,
      formatWorkspaceCurrency,
    }),
    [
      activeScope,
      createWorkspace,
      creating,
      error,
      fetchEntitlementsInternal,
      formatWorkspaceCurrency,
      formatWorkspaceDate,
      loadWorkspaceAndEntitlements,
      loading,
      locale,
      scopedEntitlements,
      switchWorkspace,
      switching,
      userId,
      workspaceGeneration,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspaceContext(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspaceContext must be used inside WorkspaceContextProvider.');
  }
  return ctx;
}

export function useOptionalWorkspaceContext(): WorkspaceContextValue | null {
  return useContext(WorkspaceContext);
}

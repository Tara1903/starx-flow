"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";

export interface CommandSessionState {
  loading: boolean;
  authenticated: boolean;
  forbidden: boolean;
  error: string | null;
  user: { id: string; email: string | null } | null;
  roles: string[];
  permissions: string[];
  activeContext: {
    mode: "platform" | "workspace" | "support";
    targetOrganizationId: string | null;
    supportGrantId: string | null;
    expiresAt: string | null;
  };
  stepUp: {
    active: boolean;
    scope: string | null;
    expiresAt: string | null;
    method: string | null;
  };
  workspaces: Array<{
    organizationId: string;
    membershipRole: string;
    name: string;
    plan: string;
    status: string;
  }>;
  activeSupportGrants: Array<{
    id: string;
    target_organization_id: string;
    access_mode: string;
    reason: string;
    expires_at: string;
  }>;
  environment: string;
  hasPermission: (perm: string) => boolean;
  refresh: () => Promise<void>;
  switchContext: (body: { mode: "platform" } | { mode: "workspace"; targetOrganizationId: string } | { mode: "support"; supportGrantId: string }) => Promise<boolean>;
  openStepUp: (scope?: string, onVerified?: () => void) => void;
  lockStepUp: () => Promise<void>;
  stepUpRequest: { open: boolean; scope: string; onVerified?: () => void };
  closeStepUp: () => void;
}

const DEFAULT_CTX: CommandSessionState = {
  loading: true,
  authenticated: false,
  forbidden: false,
  error: null,
  user: null,
  roles: [],
  permissions: [],
  activeContext: { mode: "platform", targetOrganizationId: null, supportGrantId: null, expiresAt: null },
  stepUp: { active: false, scope: null, expiresAt: null, method: null },
  workspaces: [],
  activeSupportGrants: [],
  environment: "local",
  hasPermission: () => false,
  refresh: async () => {},
  switchContext: async () => false,
  openStepUp: () => {},
  lockStepUp: async () => {},
  stepUpRequest: { open: false, scope: "*" },
  closeStepUp: () => {},
};

const CommandReactContext = createContext<CommandSessionState>(DEFAULT_CTX);

export function useCommandSession() {
  return useContext(CommandReactContext);
}

export async function commandFetch<T = unknown>(
  url: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data?: T; error?: { code: string; message: string; requiredScope?: string; requiredPermission?: string }; meta?: { correlationId?: string; freshness?: string; asOf?: string } }> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) {
    return {
      ok: false,
      status: res.status,
      error: json?.error ?? { code: `HTTP_${res.status}`, message: "Request failed." },
      meta: { correlationId: json?.correlationId },
    };
  }
  return { ok: true, status: res.status, data: json.data as T, meta: json.meta };
}

export function CommandSessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Omit<CommandSessionState, "hasPermission" | "refresh" | "switchContext" | "openStepUp" | "lockStepUp" | "stepUpRequest" | "closeStepUp">>({
    loading: true,
    authenticated: false,
    forbidden: false,
    error: null,
    user: null,
    roles: [],
    permissions: [],
    activeContext: { mode: "platform", targetOrganizationId: null, supportGrantId: null, expiresAt: null },
    stepUp: { active: false, scope: null, expiresAt: null, method: null },
    workspaces: [],
    activeSupportGrants: [],
    environment: "local",
  });

  const [stepUpRequest, setStepUpRequest] = useState<{ open: boolean; scope: string; onVerified?: () => void }>({
    open: false,
    scope: "*",
  });

  const refresh = useCallback(async () => {
    const res = await commandFetch<{
      user: { id: string; email: string | null };
      roles: string[];
      permissions: string[];
      activeContext: CommandSessionState["activeContext"];
      stepUp: CommandSessionState["stepUp"];
      workspaces: CommandSessionState["workspaces"];
      activeSupportGrants: CommandSessionState["activeSupportGrants"];
      environment: string;
    }>("/api/command/context", { method: "GET" });

    if (res.status === 401) {
      setState((s) => ({ ...s, loading: false, authenticated: false, forbidden: false, error: null }));
      return;
    }
    if (res.status === 403) {
      setState((s) => ({ ...s, loading: false, authenticated: true, forbidden: true, error: res.error?.message ?? "Forbidden" }));
      return;
    }
    if (!res.ok || !res.data) {
      setState((s) => ({ ...s, loading: false, error: res.error?.message ?? "Failed to load Command context." }));
      return;
    }
    setState({
      loading: false,
      authenticated: true,
      forbidden: false,
      error: null,
      user: res.data.user,
      roles: res.data.roles,
      permissions: res.data.permissions,
      activeContext: res.data.activeContext,
      stepUp: res.data.stepUp,
      workspaces: res.data.workspaces,
      activeSupportGrants: res.data.activeSupportGrants,
      environment: res.data.environment,
    });
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const hasPermission = useCallback(
    (perm: string) => state.permissions.includes(perm),
    [state.permissions]
  );

  const switchContext: CommandSessionState["switchContext"] = useCallback(
    async (body) => {
      const res = await commandFetch("/api/command/context", {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (res.ok) {
        await refresh();
        return true;
      }
      return false;
    },
    [refresh]
  );

  const openStepUp = useCallback((scope = "*", onVerified?: () => void) => {
    setStepUpRequest({ open: true, scope, onVerified });
  }, []);

  const closeStepUp = useCallback(() => {
    setStepUpRequest({ open: false, scope: "*" });
  }, []);

  const lockStepUp = useCallback(async () => {
    await commandFetch("/api/command/step-up", {
      method: "POST",
      body: JSON.stringify({ method: "lock" }),
    });
    await refresh();
  }, [refresh]);

  return (
    <CommandReactContext.Provider
      value={{
        ...state,
        hasPermission,
        refresh,
        switchContext,
        openStepUp,
        lockStepUp,
        stepUpRequest,
        closeStepUp,
      }}
    >
      {children}
    </CommandReactContext.Provider>
  );
}

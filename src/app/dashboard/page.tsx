"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "../../store/authStore";
import { crmFetch, type WorkspaceSelection } from "@/lib/crm/crmApi";
import { DashboardLayout } from "../../screens/dashboard/DashboardLayout";
import { ErrorState, LoadingState } from "../../components/ui";
import { CONSOLE_INPUT } from "../../lib/consoleSurface";

/**
 * Dashboard Page
 * Renders the full StarX Flow Autonomous Business Operating System.
 * Enforces authentication: unauthenticated visits are redirected to login.
 */
export default function Dashboard() {
  const router = useRouter();
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const isLoading = useAuthStore((s) => s.isLoading);
  const oauthError = useAuthStore((s) => s.oauthError);
  const user = useAuthStore((s) => s.user);
  const [scope, setScope] = useState<WorkspaceSelection | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [switching, setSwitching] = useState(false);
  const userId = user?.id;
  const activeScope = scope?.userId === userId ? scope : null;

  useEffect(() => {
    if (isLoading || !isLoggedIn || !userId) return;
    let current = true;
    void crmFetch<WorkspaceSelection>('/api/team/workspaces', { cache: 'no-store' }).then(result => {
      if (!current) return;
      if (result.ok && result.data?.userId === userId) setScope(result.data);
      else setError('Could not verify your workspace. Try again.');
    });
    return () => { current = false; };
  }, [attempt, isLoading, isLoggedIn, userId]);

  const needsOnboarding = user?.onboardingComplete === false && activeScope && !activeScope.selectionRequired &&
    (!activeScope.organizationId || activeScope.role === 'owner');
  useEffect(() => {
    if (isLoading) return;
    if (!isLoggedIn) {
      if (typeof window !== 'undefined') {
        const search = new URLSearchParams(window.location.search);
        const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        const pendingOAuthToken = Boolean(hash.get('access_token') || hash.get('refresh_token') || search.get('code'));
        if (pendingOAuthToken && !oauthError && !hash.get('error') && !search.get('error')) {
          return;
        }
        const errMsg =
          oauthError ||
          hash.get('error_description') ||
          search.get('error_description') ||
          hash.get('error') ||
          search.get('error');
        if (errMsg) {
          router.replace(`/login?returnUrl=/dashboard&oauth_error=${encodeURIComponent(errMsg.replace(/\+/g, ' '))}`);
          return;
        }
      }
      router.replace("/login?returnUrl=/dashboard");
    } else if (needsOnboarding) {
      router.replace("/setup/welcome");
    }
  }, [isLoading, isLoggedIn, needsOnboarding, oauthError, router]);

  const switchWorkspace = async (organizationId: string) => {
    setSwitching(true);
    const result = await crmFetch('/api/team/workspaces', {
      method: 'POST', body: JSON.stringify({ organizationId }),
    });
    if (result.ok) window.location.reload();
    else {
      setError(result.error || 'Could not select your workspace.');
      setSwitching(false);
    }
  };
  const workspaceSelector = isLoggedIn && activeScope && (activeScope.selectionRequired || activeScope.workspaces.length > 1) ? (
    <label className="flex items-center justify-end gap-2 bg-canvas-alt border-b border-divider px-4 py-2 text-xs text-ink-secondary">
      <span>Workspace</span>
      <select
        aria-label="Workspace"
        disabled={switching}
        value={activeScope.organizationId ?? ''}
        onChange={event => switchWorkspace(event.target.value)}
        className={`${CONSOLE_INPUT} px-2.5 py-1 text-xs`}
      >
        {activeScope.selectionRequired && <option value="" disabled>Choose a workspace</option>}
        {activeScope.workspaces.map(item => <option key={item.id} value={item.id} className="bg-canvas-alt text-ink">{item.name}</option>)}
      </select>
    </label>
  ) : null;

  if (isLoggedIn && error) return <section className="mx-auto max-w-md p-8 space-y-4">
    <ErrorState
      title="Workspace check failed"
      message={error}
      onRetry={() => { setError(''); setAttempt(value => value + 1); }}
    />
    {workspaceSelector}
  </section>;

  if (activeScope?.selectionRequired) return workspaceSelector;
  if (isLoading || !isLoggedIn || !activeScope || needsOnboarding) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center font-sans">
        <LoadingState message="Loading StarX Flow workspace..." />
      </div>
    );
  }

  return <>{workspaceSelector}<DashboardLayout canManageBilling={Boolean(activeScope.organizationId && activeScope.organizationId !== userId && activeScope.role === "owner")} /></>;
}

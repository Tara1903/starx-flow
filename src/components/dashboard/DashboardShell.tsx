'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence } from 'motion/react';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useDashboardStore } from '@/store/dashboardStore';
import {
  WorkspaceContextProvider,
  useWorkspaceContext,
} from '@/components/workspace/WorkspaceContextProvider';
import { DashboardSidebar } from '@/components/dashboard/DashboardSidebar';
import { DashboardTopBar } from '@/components/dashboard/DashboardTopBar';
import { WorkspaceSwitcherControl } from '@/components/dashboard/WorkspaceSwitcherControl';
import { ErrorState, LoadingState, NetworkStatusBanner } from '@/components/ui';
import { AutopilotAssistant } from '@/components/autopilot/AutopilotAssistant';
import { cn } from '@/lib/utils';

const IntegrationModal = dynamic(
  () => import('@/components/IntegrationModal').then((m) => m.IntegrationModal),
  { ssr: false }
);
const CreateWorkflowWizard = dynamic(
  () => import('@/components/dashboard/CreateWorkflowWizard').then((m) => m.CreateWorkflowWizard),
  { ssr: false }
);

export const OPEN_INTEGRATION_EVENT = 'starx:open-integration';
export const OPEN_WORKFLOW_WIZARD_EVENT = 'starx:open-workflow-wizard';

function DashboardShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/dashboard';
  const router = useRouter();
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const authLoading = useAuthStore((s) => s.isLoading);
  const oauthError = useAuthStore((s) => s.oauthError);
  const user = useAuthStore((s) => s.user);

  const activeSection = useDashboardStore((s) => s.activeSection);
  const selectedConversationId = useDashboardStore((s) => s.selectedConversationId);
  const isSidebarCollapsed = useDashboardStore((s) => s.isSidebarCollapsed);
  const fetchInboxData = useDashboardStore((s) => s.fetchInboxData);
  const subscribeToInbox = useDashboardStore((s) => s.subscribeToInbox);
  const unsubscribeFromInbox = useDashboardStore((s) => s.unsubscribeFromInbox);

  const { scope, loading: wsLoading, error: wsError, isReadOnly, clearError, refreshWorkspace } =
    useWorkspaceContext();

  const [integrationKey, setIntegrationKey] = useState<string | null>(null);
  const [isIntegrationOpen, setIsIntegrationOpen] = useState(false);
  const [isWorkflowWizardOpen, setIsWorkflowWizardOpen] = useState(false);

  const isSalesRoute = pathname.startsWith('/dashboard/sales');
  const isSettingsRedirect = pathname.startsWith('/dashboard/settings');
  const isMainDashboard = pathname === '/dashboard';

  const needsOnboarding =
    user?.onboardingComplete === false &&
    scope &&
    !scope.selectionRequired &&
    (!scope.organizationId || scope.role === 'owner');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const search = new URLSearchParams(window.location.search);
      const pairCode = search.get('pairCode') || search.get('pair_code');
      if (pairCode) {
        router.replace(`/pair?code=${encodeURIComponent(pairCode)}`);
        return;
      }
    }
    if (authLoading || isSettingsRedirect) return;
    if (!isLoggedIn) {
      if (typeof window !== 'undefined') {
        const search = new URLSearchParams(window.location.search);
        const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        const pendingOAuthToken = Boolean(
          hash.get('access_token') || hash.get('refresh_token') || search.get('code')
        );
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
          router.replace(
            `/login?returnUrl=${encodeURIComponent(pathname)}&oauth_error=${encodeURIComponent(errMsg.replace(/\+/g, ' '))}`
          );
          return;
        }
      }
      router.replace(`/login?returnUrl=${encodeURIComponent(pathname)}`);
    } else if (needsOnboarding && !isSalesRoute) {
      router.replace('/setup/welcome');
    }
  }, [authLoading, isLoggedIn, isSalesRoute, isSettingsRedirect, needsOnboarding, oauthError, pathname, router]);

  // Keep single org-scoped inbox Realtime channel alive across /dashboard/*
  useEffect(() => {
    if (authLoading || !isLoggedIn || !scope?.organizationId || scope.selectionRequired || isSalesRoute || isSettingsRedirect) {
      return;
    }
    void fetchInboxData();
    subscribeToInbox(scope.organizationId);
    return () => {
      unsubscribeFromInbox();
    };
  }, [authLoading, fetchInboxData, isLoggedIn, isSalesRoute, isSettingsRedirect, scope?.organizationId, scope?.selectionRequired, subscribeToInbox, unsubscribeFromInbox]);

  useEffect(() => {
    const onOpenIntegration = (ev: Event) => {
      const detail = (ev as CustomEvent<{ channelKey?: string }>).detail;
      if (detail?.channelKey) {
        setIntegrationKey(detail.channelKey);
        setIsIntegrationOpen(true);
      }
    };
    const onOpenWorkflow = () => setIsWorkflowWizardOpen(true);
    window.addEventListener(OPEN_INTEGRATION_EVENT, onOpenIntegration);
    window.addEventListener(OPEN_WORKFLOW_WIZARD_EVENT, onOpenWorkflow);
    return () => {
      window.removeEventListener(OPEN_INTEGRATION_EVENT, onOpenIntegration);
      window.removeEventListener(OPEN_WORKFLOW_WIZARD_EVENT, onOpenWorkflow);
    };
  }, []);

  if (isSettingsRedirect) {
    return <>{children}</>;
  }

  // Dedicated restricted Sales Operations boundary keeps minimal isolated chrome
  if (isSalesRoute) {
    if (authLoading || !isLoggedIn || (wsLoading && !scope)) {
      return (
        <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center font-sans">
          <LoadingState message="Verifying Sales Operations workspace..." />
        </div>
      );
    }
    if (wsError && !scope) {
      return (
        <section className="mx-auto max-w-md p-8 space-y-4">
          <ErrorState
            title="Workspace check failed"
            message={wsError}
            onRetry={() => {
              clearError();
              void refreshWorkspace();
            }}
          />
        </section>
      );
    }
    if (scope?.selectionRequired) {
      return (
        <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-6 space-y-4 shadow-[var(--sx-overlay-shadow)]">
            <h1 className="text-lg font-semibold text-ink">Select a workspace</h1>
            <p className="text-xs text-ink-secondary">
              Choose the organization for Sales Operations.
            </p>
            <WorkspaceSwitcherControl />
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-canvas text-ink">
        <header className="border-b border-divider bg-surface/90 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-divider px-2.5 py-1.5 text-xs text-ink-secondary hover:text-ink hover:bg-raised"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Workspace
            </Link>
            <span className="text-xs font-semibold uppercase tracking-wider text-selected">
              StarX Flow · Restricted Sales Operations
            </span>
          </div>
          <WorkspaceSwitcherControl compact />
        </header>
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6">{children}</div>
      </div>
    );
  }

  if (isLoggedIn && wsError && !scope) {
    return (
      <section className="mx-auto max-w-md p-8 space-y-4">
        <ErrorState
          title="Workspace check failed"
          message={wsError}
          onRetry={() => {
            clearError();
            void refreshWorkspace();
          }}
        />
      </section>
    );
  }

  if (scope?.selectionRequired) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-6 space-y-4 shadow-[var(--sx-overlay-shadow)]">
          <h1 className="text-lg font-semibold text-ink">Select a workspace</h1>
          <p className="text-xs text-ink-secondary leading-relaxed">
            Your account belongs to multiple organizations. Choose the workspace you want to open.
          </p>
          <WorkspaceSwitcherControl />
        </div>
      </div>
    );
  }

  if (authLoading || !isLoggedIn || (!scope && wsLoading) || !scope || needsOnboarding) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center font-sans">
        <LoadingState message="Loading StarX Flow workspace..." />
      </div>
    );
  }

  const currentRoute = isMainDashboard ? `/dashboard?section=${activeSection}` : pathname;
  const activeContext = {
    route: currentRoute,
    module: pathname.startsWith('/dashboard/autopilot')
      ? 'autopilot'
      : pathname.startsWith('/dashboard/workforce')
        ? 'workforce'
        : pathname.startsWith('/dashboard/connect')
          ? 'connect'
          : activeSection,
    ...(isMainDashboard && activeSection === 'conversations' && selectedConversationId
      ? { selectedEntityType: 'conversation', selectedEntityId: selectedConversationId }
      : {}),
  };

  return (
    <div className="h-screen h-[100dvh] overflow-hidden bg-canvas text-ink font-sans flex relative selection:bg-action-hover/25 selection:text-ink">
      <DashboardSidebar />

      <div
        className={cn(
          'flex-1 h-screen h-[100dvh] overflow-y-auto console-scroll flex flex-col min-w-0 transition-[padding] duration-200 relative z-10 pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-0',
          isSidebarCollapsed ? 'dashboard-content-collapsed' : 'dashboard-content-expanded'
        )}
      >
        <div className="sticky top-0 z-30 bg-canvas/90 backdrop-blur-md border-b border-divider">
          <DashboardTopBar onNewWorkflowClick={() => setIsWorkflowWizardOpen(true)} />
        </div>

        <NetworkStatusBanner onReconnectRetry={() => void fetchInboxData()} />

        {isReadOnly && (
          <div
            role="status"
            data-testid="workspace-readonly-banner"
            className="mx-4 sm:mx-6 lg:mx-8 mt-4 rounded-xl border border-state-warning/40 bg-state-warning/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-state-warning-ink"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              This workspace is in read-only mode. Upgrade or renew your plan to resume changes.
            </span>
            <Link
              href="/dashboard?section=settings"
              className="font-semibold underline underline-offset-2 hover:opacity-90"
            >
              Manage billing
            </Link>
          </div>
        )}

        <div
          role="region"
          aria-label="Dashboard workspace"
          className="flex-1 px-4 py-5 sm:px-6 lg:px-8 pb-32 sm:pb-24 max-w-[1600px] w-full mx-auto relative z-10"
        >
          {children}
        </div>
      </div>

      <IntegrationModal
        channelKey={integrationKey}
        isOpen={isIntegrationOpen}
        onClose={() => {
          setIsIntegrationOpen(false);
          setIntegrationKey(null);
        }}
      />

      <AnimatePresence>
        {isWorkflowWizardOpen && (
          <CreateWorkflowWizard
            open={isWorkflowWizardOpen}
            onClose={() => setIsWorkflowWizardOpen(false)}
          />
        )}
      </AnimatePresence>

      <AutopilotAssistant
        scope="workspace"
        currentRoute={currentRoute}
        activeContext={activeContext}
      />
    </div>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceContextProvider>
      <DashboardShellInner>{children}</DashboardShellInner>
    </WorkspaceContextProvider>
  );
}

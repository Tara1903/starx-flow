'use client';

import { useAgentStore } from '@/store/agentStore';
import { useAuthStore } from '@/store/authStore';
import { useBillingStore } from '@/store/billingStore';
import { useBusinessStore } from '@/store/businessStore';
import { useCalendarStore } from '@/store/calendarStore';
import { useCrmStore } from '@/store/crmStore';
import { useDashboardStore } from '@/store/dashboardStore';
import { useKnowledgeStore } from '@/store/knowledgeStore';
import { useOrderStore } from '@/store/orderStore';
import { useTaskStore } from '@/store/taskStore';
import { useVoiceStore } from '@/store/voiceStore';
import { useWorkflowStore } from '@/store/workflowStore';

/**
 * Clears all tenant-scoped Zustand stores and tears down active Realtime
 * channels when switching workspaces or signing out. Prevents cross-tenant
 * flash and stale in-memory data without triggering window.location.reload().
 */
export function resetAllTenantStores(options?: { preserveActiveSection?: boolean }) {
  const preserveSection = options?.preserveActiveSection ?? true;
  const previousSection = preserveSection ? useDashboardStore.getState().activeSection : 'overview';

  // Teardown Realtime channels first so late events cannot repopulate cleared state
  useDashboardStore.getState().unsubscribeFromInbox();
  useAuthStore.getState().unsubscribeLogsChannel();

  // Reset stores with native resetters
  useDashboardStore.getState().resetDashboardStore();
  if (preserveSection && previousSection) {
    useDashboardStore.setState({ activeSection: previousSection });
  }
  useAgentStore.getState().resetAgentStore();
  useBillingStore.getState().resetBillingStore();
  useBusinessStore.getState().resetBusinessStore();
  useVoiceStore.getState().resetVoiceStore();

  // Reset remaining tenant-scoped stores
  useAuthStore.setState({
    workflows: [],
    connectedChannels: [],
    logs: [],
    chartData: [],
    selectedWorkflowId: null,
  });

  useCrmStore.setState({
    leads: [],
    deals: [],
    pipelines: [],
    teamMembers: [],
    analytics: null,
    selectedPipelineId: null,
    selectedLeadId: null,
    ownerFilter: '',
    workspace: null,
    finderResults: [],
    finderLocationLabel: null,
    finderProvider: null,
    finderError: null,
    sequences: [],
    enrollments: [],
    loading: false,
    error: null,
    workspaceLoading: false,
    finderLoading: false,
    sequencesLoading: false,
  });

  useCalendarStore.setState({
    appointments: [],
    workingHours: [],
    organizationId: null,
    isLoading: false,
    loadError: null,
  });

  useOrderStore.setState({
    orders: [],
    organizationId: null,
    nextPage: null,
    isLoading: false,
    hasFetched: false,
    error: null,
  });

  useTaskStore.setState({
    tasks: [],
    organizationId: null,
    nextPage: null,
    isLoading: false,
    error: null,
  });

  useKnowledgeStore.setState({
    documents: [],
    isLoading: false,
    error: null,
    canManagePublication: false,
  });

  useWorkflowStore.setState({
    workflows: [],
    templates: [],
    industryLabel: null,
    categoryLabel: null,
    loading: false,
    templatesLoading: false,
    error: null,
  });
}

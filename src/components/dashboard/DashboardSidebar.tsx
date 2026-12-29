'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  ShoppingBag,
  BookOpen,
  Layers,
  Brain,
  BarChart3,
  Radio,
  Settings,
  MessageSquare,
  Home,
  Users,
  Calendar as CalendarIcon,
  CheckSquare,
  Contact,
  Bot,
  Phone,
  Sparkles,
  Plug,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useDashboardStore, type DashboardSection } from '../../store/dashboardStore';
import { useCrmStore } from '../../store/crmStore';
import { useUIStore } from '../../store/uiStore';
import { useEntitlements } from '../commercial/useEntitlements';
import { useOptionalWorkspaceContext } from '../workspace/WorkspaceContextProvider';
import { VOICE_AI_SIMULATION_ENABLED } from '@/lib/featureFlags';
import { ConsoleSidebar, type ConsoleSidebarGroup } from '../shared/ConsoleSidebar';

type NavId = DashboardSection | 'autopilot' | 'workforce_v1' | 'connect_v1';

export function DashboardSidebar() {
  const router = useRouter();
  const pathname = usePathname() || '/dashboard';
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const workflows = useAuthStore((s) => s.workflows);
  const connectedChannels = useAuthStore((s) => s.connectedChannels);

  const activeSection = useDashboardStore((s) => s.activeSection);
  const setActiveSection = useDashboardStore((s) => s.setActiveSection);
  const conversations = useDashboardStore((s) => s.conversations);

  const isCollapsed = useDashboardStore((s) => s.isSidebarCollapsed);
  const setIsCollapsed = useDashboardStore((s) => s.setSidebarCollapsed);
  const openCommandCenter = useUIStore((s) => s.openCommandCenter);

  const workspaceCtx = useOptionalWorkspaceContext();
  const { snapshot } = useEntitlements();

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 640 && window.innerWidth <= 1024) {
      setIsCollapsed(true);
    }
  }, [setIsCollapsed]);

  const activeWorkflowsCount = workflows.filter((w) => w.isActive).length;
  const connectedChannelsCount = connectedChannels.filter((c) => c.isConnected).length;
  const unreadConversationsCount = conversations.filter((c) => c.unread).length;

  const isMainDashboard = pathname === '/dashboard';
  const navigateToSection = (section: DashboardSection) => {
    setActiveSection(section);
    if (!isMainDashboard) {
      router.push(`/dashboard?section=${section}`);
    } else if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('section', section);
      if (section !== 'conversations') url.searchParams.delete('conversationId');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  };

  // Canonical Phase 6 IA (D-602, D-603, D-604)
  const groups: ConsoleSidebarGroup<NavId>[] = [
    {
      id: 'primary',
      title: 'Primary',
      items: [{ id: 'overview', label: 'Business OS', icon: Home, group: 'primary' }],
    },
    {
      id: 'operations',
      title: 'Operations',
      items: [
        {
          id: 'conversations',
          label: 'Inbox',
          icon: MessageSquare,
          badge: unreadConversationsCount || undefined,
          group: 'operations',
        },
        {
          id: 'crm',
          label: 'CRM',
          icon: Users,
          group: 'operations',
          subItems: [
            {
              label: 'Pipeline & Deals',
              action: () => {
                useCrmStore.getState().setActiveTab('pipeline');
                navigateToSection('crm');
              },
            },
            {
              label: 'Lead Finder',
              action: () => {
                useCrmStore.getState().setActiveTab('finder');
                navigateToSection('crm');
              },
            },
            {
              label: 'Sequences',
              action: () => {
                useCrmStore.getState().setActiveTab('sequences');
                navigateToSection('crm');
              },
            },
            {
              label: 'Directory',
              action: () => {
                useCrmStore.getState().setActiveTab('directory');
                navigateToSection('crm');
              },
            },
          ],
        },
        {
          id: 'calendar',
          label: 'Calendar',
          icon: CalendarIcon,
          group: 'operations',
        },
        { id: 'orders', label: 'Orders', icon: ShoppingBag, group: 'operations' },
        { id: 'tasks', label: 'Tasks', icon: CheckSquare, group: 'operations' },
      ],
    },
    {
      id: 'intelligence',
      title: 'Intelligence',
      items: [
        {
          id: 'workforce_v1',
          label: 'AI Workforce',
          icon: Bot,
          group: 'intelligence',
        },
        {
          id: 'autopilot',
          label: 'Autopilot',
          icon: Sparkles,
          group: 'intelligence',
        },
        {
          id: 'workflows',
          label: 'Automation',
          icon: Layers,
          badge: activeWorkflowsCount || undefined,
          group: 'intelligence',
        },
        { id: 'knowledge', label: 'Knowledge', icon: BookOpen, group: 'intelligence' },
        { id: 'analytics', label: 'Analytics', icon: BarChart3, group: 'intelligence' },
        { id: 'playground', label: 'AI Sandbox', icon: Brain, group: 'intelligence' },
        // D-603 (Option B): Simulation-only Voice AI hidden unless explicitly enabled in dev
        ...(VOICE_AI_SIMULATION_ENABLED
          ? [{ id: 'voice' as NavId, label: 'Voice (Sim)', icon: Phone, badge: 'Sim', group: 'intelligence' }]
          : []),
      ],
    },
    {
      id: 'platform',
      title: 'Platform',
      items: [
        { id: 'connect_v1', label: 'StarX Connect', icon: Plug, group: 'platform' },
        {
          id: 'channels',
          label: 'Integrations',
          icon: Radio,
          badge: connectedChannelsCount > 0 ? connectedChannelsCount : undefined,
          group: 'platform',
        },
        { id: 'team', label: 'Team', icon: Contact, group: 'platform' },
        { id: 'settings', label: 'Settings', icon: Settings, group: 'platform' },
      ],
    },
  ];

  const activeNavId: NavId = pathname.startsWith('/dashboard/autopilot')
    ? 'autopilot'
    : pathname.startsWith('/dashboard/workforce')
      ? 'workforce_v1'
      : pathname.startsWith('/dashboard/connect')
        ? 'connect_v1'
        : activeSection === 'agents'
          ? 'workforce_v1'
          : activeSection === 'os'
            ? 'overview'
            : activeSection;

  const initials = user?.name
    ? user.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join('') || 'SX'
    : 'SX';

  const activeOrgName = workspaceCtx?.scope?.workspaces.find(
    (w) => w.id === workspaceCtx.scope?.organizationId
  )?.name;
  const rawBusinessName = activeOrgName || user?.businessName?.trim() || '';
  const workspaceLabel =
    !rawBusinessName || rawBusinessName.toLowerCase().startsWith('starx flow')
      ? 'Workspace'
      : rawBusinessName;
  const displayName = user?.name || 'Workspace Owner';

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  const planBadge = snapshot?.entitlements?.planName || 'Trial';
  const isReadOnly = Boolean(snapshot?.entitlements?.isReadOnly);

  const liveBanner = isReadOnly
    ? {
        label: 'Read-only mode',
        statusText: 'Plan paused',
        isHealthy: false,
      }
    : connectedChannelsCount > 0 || activeWorkflowsCount > 0
      ? {
          label: `${connectedChannelsCount} ${connectedChannelsCount === 1 ? 'channel' : 'channels'}`,
          statusText: `${activeWorkflowsCount} active`,
          isHealthy: true,
        }
      : {
          label: 'Setup pending',
          statusText: 'No live channel',
          isHealthy: false,
        };

  return (
    <ConsoleSidebar<NavId>
      asideAriaLabel="Dashboard sidebar"
      navAriaLabel="Dashboard sections"
      collapseAriaLabel="Collapse sidebar"
      expandAriaLabel="Expand sidebar"
      searchAriaLabel="Search and command center (Press ⌘K)"
      layoutIdPrefix="dashboard-sidebar"
      brandTitle="StarX Flow"
      brandSubtitle={workspaceLabel}
      brandBadge={isReadOnly ? 'Read-only' : planBadge}
      groups={groups}
      activeSection={activeNavId}
      onSelectSection={(section) => {
        if (section === 'autopilot') {
          router.push('/dashboard/autopilot');
          return;
        }
        if (section === 'workforce_v1') {
          router.push('/dashboard/workforce');
          return;
        }
        if (section === 'connect_v1') {
          router.push('/dashboard/connect');
          return;
        }
        navigateToSection(section as DashboardSection);
      }}
      isCollapsed={isCollapsed}
      onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
      onOpenSearch={openCommandCenter}
      footerInitials={initials}
      footerTitle={displayName}
      footerSubtitle={`${planBadge} · ${activeWorkflowsCount} ${activeWorkflowsCount === 1 ? 'flow' : 'flows'}`}
      footerLiveBanner={liveBanner}
      onLogout={handleLogout}
    />
  );
}

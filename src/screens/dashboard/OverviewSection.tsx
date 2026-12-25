'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  MessageSquare,
  Calendar,
  CheckSquare,
  ShoppingBag,
  Sparkles,
  BookOpen,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import { WelcomeHeader } from '../../components/dashboard/WelcomeHeader';
import { QuickActions } from '../../components/dashboard/QuickActions';
import { KPIGrid } from '../../components/dashboard/KPIGrid';
import { ExecutionChart } from '../../components/dashboard/ExecutionChart';
import { ChannelDistribution } from '../../components/dashboard/ChannelDistribution';
import { ActivityFeed } from '../../components/dashboard/ActivityFeed';
import { ChannelHealth } from '../../components/dashboard/ChannelHealth';
import { SmartSetupChecklist } from '../../components/dashboard/SmartSetupChecklist';
import { WorkspaceIntelligencePanel } from '../../components/dashboard/WorkspaceIntelligencePanel';
import { useDashboardStore, type DashboardSection } from '../../store/dashboardStore';
import { useAuthStore } from '../../store/authStore';
import { crmFetch } from '../../lib/crm/crmApi';
import { CONSOLE_PANEL } from '../../lib/consoleSurface';
import { cn } from '../../lib/utils';

interface CountBlock {
  status: 'ok' | 'empty' | 'unavailable';
  count: number | null;
}

interface OverviewBffPayload {
  success: boolean;
  status: 'ok' | 'unavailable';
  counts?: {
    leads: CountBlock;
    unreadConversations: CountBlock;
    appointmentsUpcoming: CountBlock;
    openTasks: CountBlock;
    pendingOrders: CountBlock;
    knowledgeDocs: CountBlock;
    openKnowledgeGaps: CountBlock;
    pendingApprovals: CountBlock;
    openInsights: CountBlock;
    activeWorkflows: CountBlock;
  };
}

interface OverviewSectionProps {
  onOpenIntegration: (key: string) => void;
  onNewWorkflowClick?: () => void;
}

function formatBlockCount(block?: CountBlock): string {
  if (!block || block.status === 'unavailable' || block.count === null) return '—';
  return String(block.count);
}

/**
 * Primary Business OS Operational Overview (D-602).
 * Uses a single bounded `/api/dashboard/overview` BFF fetch for cross-module
 * visibility (never fabricating zeros when a source is unavailable), while
 * delegating autonomous goals, approvals, and recovery to `/dashboard/autopilot`.
 */
export function OverviewSection({
  onOpenIntegration,
  onNewWorkflowClick,
}: OverviewSectionProps) {
  const userId = useAuthStore((s) => s.user?.id);
  const setActiveSection = useDashboardStore((s) => s.setActiveSection);
  const [overview, setOverview] = useState<OverviewBffPayload | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  const loadOverview = useCallback(async () => {
    if (!userId) return;
    setLoadingOverview(true);
    const res = await crmFetch<OverviewBffPayload>('/api/dashboard/overview', { cache: 'no-store' });
    if (res.ok && res.data?.success) {
      setOverview(res.data);
    } else {
      setOverview(null);
    }
    setLoadingOverview(false);
  }, [userId]);

  useEffect(() => {
    void loadOverview();
    const onWorkspaceChanged = () => {
      setOverview(null);
      void loadOverview();
    };
    window.addEventListener('starx:workspace-changed', onWorkspaceChanged);
    return () => window.removeEventListener('starx:workspace-changed', onWorkspaceChanged);
  }, [loadOverview]);

  const c = overview?.counts;
  const openSection = (section: DashboardSection) => setActiveSection(section);

  const opsCards: Array<{
    key: string;
    label: string;
    value: string;
    status?: CountBlock['status'];
    icon: React.ComponentType<{ className?: string }>;
    action: () => void;
    href?: string;
  }> = [
    {
      key: 'unread',
      label: 'Needs attention',
      value: formatBlockCount(c?.unreadConversations),
      status: c?.unreadConversations?.status,
      icon: MessageSquare,
      action: () => openSection('conversations'),
    },
    {
      key: 'leads',
      label: 'CRM contacts',
      value: formatBlockCount(c?.leads),
      status: c?.leads?.status,
      icon: Users,
      action: () => openSection('crm'),
    },
    {
      key: 'appointments',
      label: 'Upcoming bookings',
      value: formatBlockCount(c?.appointmentsUpcoming),
      status: c?.appointmentsUpcoming?.status,
      icon: Calendar,
      action: () => openSection('calendar'),
    },
    {
      key: 'orders',
      label: 'Open orders',
      value: formatBlockCount(c?.pendingOrders),
      status: c?.pendingOrders?.status,
      icon: ShoppingBag,
      action: () => openSection('orders'),
    },
    {
      key: 'tasks',
      label: 'Open tasks',
      value: formatBlockCount(c?.openTasks),
      status: c?.openTasks?.status,
      icon: CheckSquare,
      action: () => openSection('tasks'),
    },
    {
      key: 'knowledge',
      label: 'Open KB gaps',
      value: formatBlockCount(c?.openKnowledgeGaps),
      status: c?.openKnowledgeGaps?.status,
      icon: BookOpen,
      action: () => openSection('knowledge'),
    },
  ];

  const approvalsCount = c?.pendingApprovals?.count ?? null;

  return (
    <div className="space-y-6">
      <WelcomeHeader />

      {/* Cross-module Business OS operational pulse (single BFF fetch) */}
      <section aria-label="Business OS operational snapshot" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Operational pulse
          </h2>
          <Link
            href="/dashboard/autopilot"
            className="inline-flex items-center gap-1.5 min-h-[24px] text-xs font-medium text-selected hover:underline"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Open Autopilot objectives &amp; recovery</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 tabular-nums">
          {opsCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.key}
                type="button"
                onClick={card.action}
                className={cn(
                  CONSOLE_PANEL,
                  'p-3.5 text-left flex flex-col justify-between gap-2 hover:border-action/40 transition-colors cursor-pointer'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-ink-secondary truncate">
                    {card.label}
                  </span>
                  <Icon className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-xl font-semibold text-ink leading-none">
                    {loadingOverview ? '…' : card.value}
                  </span>
                  {card.status === 'unavailable' && (
                    <span className="text-[10px] text-state-warning-ink">Unavailable</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {approvalsCount !== null && approvalsCount > 0 && (
          <div className="rounded-xl border border-state-warning/35 bg-state-warning/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-state-warning-ink">
            <span className="inline-flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {approvalsCount} pending {approvalsCount === 1 ? 'approval requires' : 'approvals require'} review in Autopilot.
            </span>
            <Link
              href="/dashboard/autopilot?tab=approvals"
              className="inline-flex items-center min-h-[24px] font-semibold underline underline-offset-2"
            >
              Review queue
            </Link>
          </div>
        )}
      </section>

      {/* Adaptive Smart Setup Checklist derived from persisted workspace state */}
      <SmartSetupChecklist />

      {/* SXIE Proactive Insights, Learning Proposals & Action Approvals */}
      <WorkspaceIntelligencePanel />

      {/* 4 Compact Stat Cards (Workflow KPIs in workspace currency) */}
      <KPIGrid />

      {/* Focal 8:4 Telemetry Row: Weekly Executions + Channel Share */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8">
          <ExecutionChart />
        </div>
        <div className="lg:col-span-4">
          <ChannelDistribution />
        </div>
      </div>

      {/* Compact Quick Action Strip */}
      <QuickActions onNewWorkflowClick={onNewWorkflowClick} />

      {/* Two-Column Activity Ledger & Channel Connections */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8">
          <ActivityFeed />
        </div>
        <div className="lg:col-span-4">
          <ChannelHealth onOpenIntegration={onOpenIntegration} />
        </div>
      </div>
    </div>
  );
}

'use client';
import React from 'react';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'motion/react';
import { useDashboardStore, restoreDashboardSection } from '../../store/dashboardStore';
import { GlassSkeleton } from '../../components/ui';
import {
  OPEN_INTEGRATION_EVENT,
  OPEN_WORKFLOW_WIZARD_EVENT,
} from '@/components/dashboard/DashboardShell';
import { VOICE_AI_SIMULATION_ENABLED } from '@/lib/featureFlags';

// Sections (Lazy Loaded)
const OverviewSection = React.lazy(() => import('./OverviewSection').then((m) => ({ default: m.OverviewSection })));
const ConversationsSection = React.lazy(() => import('./ConversationsSection').then((m) => ({ default: m.ConversationsSection })));
const WorkflowsSection = React.lazy(() => import('./WorkflowsSection').then((m) => ({ default: m.WorkflowsSection })));
const AIPlaygroundSection = React.lazy(() => import('./AIPlaygroundSection').then((m) => ({ default: m.AIPlaygroundSection })));
const AnalyticsSection = React.lazy(() => import('./AnalyticsSection').then((m) => ({ default: m.AnalyticsSection })));
const ChannelsSection = React.lazy(() => import('./ChannelsSection').then((m) => ({ default: m.ChannelsSection })));
const SettingsSection = React.lazy(() => import('./SettingsSection').then((m) => ({ default: m.SettingsSection })));
const WorkflowEditor = React.lazy(() => import('./WorkflowEditor').then((m) => ({ default: m.WorkflowEditor })));
const VoiceSection = React.lazy(() => import('./VoiceSection').then((m) => ({ default: m.VoiceSection })));
const BusinessOSSection = React.lazy(() => import('./BusinessOSSection').then((m) => ({ default: m.BusinessOSSection })));

// Phase 2 Sections (Lazy Loaded)
const CrmSection = React.lazy(() => import('./CrmSection').then((m) => ({ default: m.CrmSection })));
const CalendarSection = React.lazy(() => import('./CalendarSection').then((m) => ({ default: m.CalendarSection })));
const TasksSection = React.lazy(() => import('./TasksSection').then((m) => ({ default: m.TasksSection })));
const TeamSection = React.lazy(() => import('./TeamSection').then((m) => ({ default: m.TeamSection })));
const OrdersSection = React.lazy(() => import('./OrdersSection').then((m) => ({ default: m.OrdersSection })));
const KnowledgeSection = React.lazy(() => import('./KnowledgeSection').then((m) => ({ default: m.KnowledgeSection })));
const SalesOpsSection = React.lazy(() => import('./SalesOpsSection').then((m) => ({ default: m.SalesOpsSection })));

export function DashboardLayout({ canManageBilling }: { canManageBilling?: boolean } = {}) {
  const prefersReduced = useReducedMotion();
  const router = useRouter();
  const activeSection = useDashboardStore((s) => s.activeSection);

  React.useEffect(() => {
    restoreDashboardSection();
    window.addEventListener('popstate', restoreDashboardSection);
    return () => window.removeEventListener('popstate', restoreDashboardSection);
  }, []);

  // D-604 (Option A): Redirect legacy `?section=agents` deep links to canonical `/dashboard/workforce`
  React.useEffect(() => {
    if (activeSection === 'agents') {
      const params = new URLSearchParams(window.location.search);
      params.delete('section');
      params.set('view', 'employees');
      router.replace(`/dashboard/workforce?${params.toString()}`);
    }
  }, [activeSection, router]);

  const handleOpenIntegration = (key: string) => {
    window.dispatchEvent(new CustomEvent(OPEN_INTEGRATION_EVENT, { detail: { channelKey: key } }));
  };

  const handleOpenWorkflowWizard = () => {
    window.dispatchEvent(new CustomEvent(OPEN_WORKFLOW_WIZARD_EVENT));
  };

  const renderActiveSection = () => {
    switch (activeSection) {
      case 'overview':
        return (
          <OverviewSection
            onOpenIntegration={handleOpenIntegration}
            onNewWorkflowClick={handleOpenWorkflowWizard}
          />
        );
      case 'conversations':
        return <ConversationsSection />;
      case 'crm':
        return <CrmSection />;
      case 'calendar':
        return <CalendarSection />;
      case 'orders':
        return <OrdersSection />;
      case 'knowledge':
        return <KnowledgeSection />;
      case 'tasks':
        return <TasksSection />;
      case 'team':
        return <TeamSection />;
      case 'workflows':
        return <WorkflowsSection />;
      case 'playground':
        return <AIPlaygroundSection />;
      case 'analytics':
        return <AnalyticsSection />;
      case 'channels':
        return <ChannelsSection onOpenIntegration={handleOpenIntegration} />;
      case 'settings':
        return <SettingsSection isBillingAdmin={canManageBilling} />;
      case 'workflow_editor':
        return <WorkflowEditor />;
      case 'agents':
        return <GlassSkeleton variant="panel" />;
      case 'voice':
        // D-603 (Option B): Hide simulation-only Voice AI unless explicitly flagged
        return VOICE_AI_SIMULATION_ENABLED ? (
          <div className="space-y-4">
            <div
              role="note"
              className="rounded-xl border border-state-warning/40 bg-state-warning/10 px-4 py-2.5 text-xs text-state-warning-ink"
            >
              Development simulation preview only — no real telephone calls or voice billing are active.
            </div>
            <VoiceSection />
          </div>
        ) : (
          <OverviewSection
            onOpenIntegration={handleOpenIntegration}
            onNewWorkflowClick={handleOpenWorkflowWizard}
          />
        );
      case 'os':
        return <BusinessOSSection />;
      case 'sales':
        return <SalesOpsSection />;
      default:
        return (
          <OverviewSection
            onOpenIntegration={handleOpenIntegration}
            onNewWorkflowClick={handleOpenWorkflowWizard}
          />
        );
    }
  };

  return (
    <motion.div
      key={activeSection}
      initial={prefersReduced ? false : { opacity: 0.94, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReduced ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
      className="h-full"
    >
      <React.Suspense fallback={<GlassSkeleton variant="panel" />}>
        {renderActiveSection()}
      </React.Suspense>
    </motion.div>
  );
}

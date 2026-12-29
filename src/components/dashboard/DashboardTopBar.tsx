'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Home,
  MessageSquare,
  Layers,
  Brain,
  BarChart3,
  Radio,
  Settings,
  Search,
  Plus,
  FlaskConical,
  Calendar,
  Users,
  CheckSquare,
  Contact,
  Bot,
  Phone,
  Cpu,
  LogOut,
  ShoppingBag,
  BookOpen,
  ShieldCheck,
  Sun,
  Moon,
  Monitor,
  Sparkles,
  Plug,
  ChevronRight,
  CreditCard,
  AlertTriangle,
} from 'lucide-react';
import { useDashboardStore, type DashboardSection } from '../../store/dashboardStore';
import { useAuthStore } from '../../store/authStore';
import { useUIStore, type ThemeMode } from '../../store/uiStore';
import { useOptionalWorkspaceContext } from '../workspace/WorkspaceContextProvider';
import { WorkspaceSwitcherControl } from './WorkspaceSwitcherControl';
import { NotificationBell } from './NotificationBell';
import { ASSISTANT_TOGGLE_EVENT } from '../autopilot/AutopilotAssistant';
import { CONSOLE_BTN_PRIMARY, CONSOLE_BTN_SECONDARY } from '../../lib/consoleSurface';
import { cn } from '../../lib/utils';

interface DashboardTopBarProps {
  onNewWorkflowClick?: () => void;
}

const SECTION_META: Record<
  DashboardSection,
  {
    title: string;
    group: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }
> = {
  overview: {
    title: 'Business OS',
    group: 'Primary',
    subtitle: 'Unified operational overview and actionable intelligence',
    icon: Home,
  },
  conversations: {
    title: 'Inbox',
    group: 'Operations',
    subtitle: 'Customer threads, AI replies, and human takeover',
    icon: MessageSquare,
  },
  workflows: {
    title: 'Automation',
    group: 'Intelligence',
    subtitle: 'Triggers, consent-aware rules, and execution recovery',
    icon: Layers,
  },
  crm: {
    title: 'CRM',
    group: 'Operations',
    subtitle: 'Leads, deals, and unified customer dossiers',
    icon: Users,
  },
  calendar: {
    title: 'Calendar',
    group: 'Operations',
    subtitle: 'Appointments, conflicts, and synced calendars',
    icon: Calendar,
  },
  orders: {
    title: 'Orders',
    group: 'Operations',
    subtitle: 'Payments and fulfillment tracking',
    icon: ShoppingBag,
  },
  knowledge: {
    title: 'Knowledge',
    group: 'Intelligence',
    subtitle: 'Verified business facts, FAQs, and open gaps',
    icon: BookOpen,
  },
  tasks: {
    title: 'Tasks',
    group: 'Operations',
    subtitle: 'Follow-ups, ownership, and operational checklists',
    icon: CheckSquare,
  },
  team: {
    title: 'Team',
    group: 'Platform',
    subtitle: 'Staff roles, invitations, and workspace access',
    icon: Contact,
  },
  playground: {
    title: 'AI Sandbox',
    group: 'Intelligence',
    subtitle: 'Test prompts and grounding against workspace knowledge',
    icon: Brain,
  },
  analytics: {
    title: 'Analytics',
    group: 'Intelligence',
    subtitle: 'Conversation volume, channel share, and resolution trends',
    icon: BarChart3,
  },
  channels: {
    title: 'Integrations',
    group: 'Platform',
    subtitle: 'Communication channels, OAuth status, and webhooks',
    icon: Radio,
  },
  settings: {
    title: 'Settings',
    group: 'Platform',
    subtitle: 'Workspace profile, billing, security, and privacy',
    icon: Settings,
  },
  workflow_editor: {
    title: 'Flow Editor',
    group: 'Intelligence',
    subtitle: 'Configure step triggers, prompts, and channel routing',
    icon: Layers,
  },
  agents: {
    title: 'AI Workforce',
    group: 'Intelligence',
    subtitle: 'Digital employees, specialists, and execution history',
    icon: Bot,
  },
  voice: {
    title: 'Voice (Simulation)',
    group: 'Intelligence',
    subtitle: 'Development simulation preview only — no live calls',
    icon: Phone,
  },
  os: {
    title: 'Business OS',
    group: 'Primary',
    subtitle: 'Operational overview aligned with Autopilot objectives',
    icon: Cpu,
  },
  sales: {
    title: 'Sales Operations',
    group: 'Restricted',
    subtitle: 'Internal review queue and audit controls',
    icon: ShieldCheck,
  },
};

export function DashboardTopBar({ onNewWorkflowClick }: DashboardTopBarProps) {
  const prefersReduced = useReducedMotion();
  const pathname = usePathname() || '/dashboard';
  const router = useRouter();

  const activeSection = useDashboardStore((s) => s.activeSection);
  const setActiveSection = useDashboardStore((s) => s.setActiveSection);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const openCommandCenter = useUIStore((s) => s.openCommandCenter);
  const themeMode = useUIStore((s) => s.themeMode);
  const setThemeMode = useUIStore((s) => s.setThemeMode);
  const workspaceCtx = useOptionalWorkspaceContext();

  const [profileOpen, setProfileOpen] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const profileRef = useRef<HTMLDivElement>(null);

  // Close profile menu on Escape or outside click
  useEffect(() => {
    if (!profileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [profileOpen]);

  // Listen for approval count updates from NotificationBell
  useEffect(() => {
    const onCounts = (ev: Event) => {
      const detail = (ev as CustomEvent<{ approvals?: number }>).detail;
      if (typeof detail?.approvals === 'number') setPendingApprovals(detail.approvals);
    };
    window.addEventListener('starx:notification-counts', onCounts);
    return () => window.removeEventListener('starx:notification-counts', onCounts);
  }, []);

  const cycleThemeMode = () => {
    const order: ThemeMode[] = ['dark', 'light', 'system'];
    const next = order[(order.indexOf(themeMode) + 1) % order.length];
    setThemeMode(next);
  };
  const ThemeIcon = themeMode === 'light' ? Sun : themeMode === 'system' ? Monitor : Moon;
  const themeLabel =
    themeMode === 'light' ? 'Light appearance' : themeMode === 'system' ? 'System appearance' : 'Dark appearance';

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    router.push('/');
  };

  const isMainDashboard = pathname === '/dashboard';
  const details = pathname.startsWith('/dashboard/autopilot')
    ? {
        title: 'Autopilot',
        group: 'Intelligence',
        subtitle: 'Autonomous planning, approvals, and execution recovery',
        icon: Sparkles,
      }
    : pathname.startsWith('/dashboard/workforce')
      ? {
          title: 'AI Workforce',
          group: 'Intelligence',
          subtitle: 'Digital employees, teams, connected apps, and runs',
          icon: Bot,
        }
      : pathname.startsWith('/dashboard/connect')
        ? {
            title: 'StarX Connect',
            group: 'Platform',
            subtitle: 'External AI assistant authorizations and workspace keys',
            icon: Plug,
          }
        : SECTION_META[activeSection] || SECTION_META.overview;
  const Icon = details.icon;

  const initials = user?.name
    ? user.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join('') || 'SX'
    : 'SX';
  const planName = workspaceCtx?.entitlements?.entitlements?.planName || 'Trial';
  const roleLabel = workspaceCtx?.scope?.role || user?.role || 'member';

  return (
    <header className="flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 h-14 select-none">
      {/* Left: Breadcrumbs + Title */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${pathname}-${activeSection}`}
          initial={prefersReduced ? false : { opacity: 0, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -2 }}
          transition={{ duration: prefersReduced ? 0 : 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="flex items-center gap-3 min-w-0"
        >
          <div className="hidden sm:flex w-8 h-8 rounded-lg bg-surface border border-divider items-center justify-center text-ink-secondary flex-shrink-0">
            <Icon className="w-4 h-4" strokeWidth={1.65} />
          </div>
          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className="hidden md:flex items-center gap-1 text-[11px] text-ink-muted leading-none mb-0.5">
              <span>{details.group}</span>
              <ChevronRight className="w-3 h-3" aria-hidden="true" />
              <span className="text-ink-secondary truncate">{details.title}</span>
            </nav>
            <p className="text-[15px] sm:text-base font-semibold text-ink tracking-[-0.01em] truncate leading-tight">
              {details.title}
            </p>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Right actions */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
        <WorkspaceSwitcherControl compact className="hidden lg:flex" />

        <button
          type="button"
          onClick={openCommandCenter}
          aria-label="Open command center search (Ctrl+K)"
          className="inline-flex items-center justify-center gap-2 px-2.5 h-9 min-w-[36px] sm:h-8 sm:min-w-8 rounded-lg bg-surface hover:bg-raised border border-divider text-xs font-medium text-ink-secondary hover:text-ink transition-colors duration-150 cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.65} />
          <span className="hidden xl:inline">Search</span>
          <kbd className="hidden sm:inline px-1.5 py-0.5 text-[10px] font-mono rounded bg-raised border border-divider text-ink-secondary">
            ⌘K
          </kbd>
        </button>

        {pendingApprovals > 0 && (
          <Link
            href="/dashboard/autopilot?tab=approvals"
            data-testid="topbar-approvals-pill"
            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-state-warning/12 border border-state-warning/35 text-xs font-medium text-state-warning-ink tabular-nums hover:bg-state-warning/20 transition-colors"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{pendingApprovals}</span>
            <span className="hidden xl:inline">{pendingApprovals === 1 ? 'approval' : 'approvals'}</span>
          </Link>
        )}

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent(ASSISTANT_TOGGLE_EVENT))}
          aria-label="Toggle StarX Intelligence assistant (Ctrl+J)"
          data-testid="topbar-assistant-toggle"
          className="inline-flex items-center justify-center gap-1.5 px-2.5 h-9 min-w-[36px] sm:h-8 sm:min-w-8 rounded-lg bg-selected-surface border border-action/30 text-xs font-medium text-selected hover:bg-action/20 transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" strokeWidth={1.7} />
          <span className="hidden xl:inline">Assistant</span>
          <kbd className="hidden sm:inline px-1 py-0.5 text-[10px] font-mono rounded bg-surface/80 border border-action/20 text-selected">
            ⌘J
          </kbd>
        </button>

        {/* Unified Notifications Center (M20) */}
        <NotificationBell />

        {isMainDashboard && activeSection === 'overview' && (
          <div className="hidden 2xl:flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSection('playground')}
              className={cn(CONSOLE_BTN_SECONDARY, 'h-8 py-0 px-3')}
            >
              <FlaskConical className="w-3.5 h-3.5 text-ink-secondary" strokeWidth={1.65} />
              <span>Test AI</span>
            </button>
            {onNewWorkflowClick && (
              <button
                type="button"
                onClick={onNewWorkflowClick}
                className={cn(CONSOLE_BTN_PRIMARY, 'h-8 py-0 px-3.5')}
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
                <span>Build Flow</span>
              </button>
            )}
          </div>
        )}

        {isMainDashboard && activeSection === 'workflows' && onNewWorkflowClick && (
          <button
            type="button"
            onClick={onNewWorkflowClick}
            className={cn(CONSOLE_BTN_PRIMARY, 'hidden sm:inline-flex h-8 py-0 px-3.5')}
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
            <span>Create flow</span>
          </button>
        )}

        <button
          type="button"
          onClick={cycleThemeMode}
          className="inline-flex items-center justify-center w-9 h-9 sm:w-8 sm:h-8 rounded-lg bg-surface hover:bg-raised border border-divider text-ink-secondary hover:text-ink transition-colors duration-150 cursor-pointer"
          title={`Appearance: ${themeLabel} (click to switch)`}
          aria-label={`Switch appearance mode (${themeLabel})`}
          data-testid="workspace-theme-toggle"
        >
          <ThemeIcon className="w-3.5 h-3.5" strokeWidth={1.65} />
        </button>

        {/* Profile Menu */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
            }}
            aria-label="Account menu"
            aria-expanded={profileOpen}
            aria-haspopup="menu"
            data-testid="topbar-profile-btn"
            className="inline-flex items-center justify-center w-9 h-9 sm:w-8 sm:h-8 rounded-lg bg-raised hover:bg-divider border border-divider text-[11px] font-semibold text-ink transition-colors cursor-pointer"
          >
            {initials}
          </button>

          {profileOpen && (
            <div
              role="menu"
              aria-label="Account menu"
              className="absolute right-0 mt-2 w-60 rounded-2xl border border-divider-strong bg-overlay shadow-[var(--sx-overlay-shadow)] p-2 z-50 space-y-1"
            >
              <div className="px-2.5 py-2 border-b border-divider mb-1">
                <p className="text-xs font-semibold text-ink truncate">{user?.name || 'Workspace User'}</p>
                <p className="text-[11px] text-ink-muted truncate">{user?.email || ''}</p>
                <div className="mt-1.5 flex items-center gap-1.5 text-[10px] font-mono uppercase">
                  <span className="px-1.5 py-0.5 rounded bg-selected-surface text-selected">{planName}</span>
                  <span className="px-1.5 py-0.5 rounded bg-raised text-ink-secondary">{roleLabel}</span>
                </div>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  if (isMainDashboard) setActiveSection('settings');
                  else router.push('/dashboard?section=settings');
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-ink-secondary hover:text-ink hover:bg-raised cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                Workspace settings
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileOpen(false);
                  if (isMainDashboard) setActiveSection('settings');
                  else router.push('/dashboard?section=settings');
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-ink-secondary hover:text-ink hover:bg-raised cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                Billing &amp; plan
              </button>
              <div className="border-t border-divider pt-1 mt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleLogout()}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-state-error-ink hover:bg-state-error/12 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

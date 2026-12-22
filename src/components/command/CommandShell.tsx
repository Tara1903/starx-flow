"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Brain,
  KeyRound,
  Globe,
  CreditCard,
  Users,
  TrendingUp,
  Server,
  Plug,
  Sliders,
  ShieldCheck,
  Sparkles,
  Search,
  Bell,
  Lock,
  Unlock,
  Menu,
  X,
  Sun,
  Moon,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Briefcase,
  MessageSquare,
  Calendar,
  CheckSquare,
  Bot,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/store/uiStore";
import { commandFetch, useCommandSession } from "./CommandContext";
import { CommandForbidden, CommandStepUpModal } from "./CommandStates";
import { CommandPalette } from "./CommandPalette";
import { AutopilotAssistant } from "@/components/autopilot/AutopilotAssistant";

interface DivisionNavItem {
  num: string;
  label: string;
  shortLabel: string;
  href: string;
  perm: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const DIVISIONS: DivisionNavItem[] = [
  { num: "01", label: "Global Command Center", shortLabel: "Command", href: "/command", perm: "overview.read", icon: Activity },
  { num: "02", label: "Intelligence Control", shortLabel: "Intelligence", href: "/command/intelligence-control", perm: "ai.read", icon: Brain },
  { num: "03", label: "Secure Credential Vault", shortLabel: "Vault", href: "/command/vault", perm: "vault.read", icon: KeyRound },
  { num: "04", label: "Website & Content", shortLabel: "Website", href: "/command/website", perm: "website.read", icon: Globe },
  { num: "05", label: "Commercial & Financial", shortLabel: "Commercial", href: "/command/commercial", perm: "commercial.read", icon: CreditCard },
  { num: "06", label: "Customer & Workspace", shortLabel: "Customers", href: "/command/customers", perm: "customers.read", icon: Users },
  { num: "07", label: "Growth, Sales & Marketing", shortLabel: "Growth", href: "/command/growth", perm: "growth.read", icon: TrendingUp },
  { num: "08", label: "Infrastructure & Reliability", shortLabel: "Infra", href: "/command/infrastructure", perm: "infra.read", icon: Server },
  { num: "09", label: "Integration & Developer", shortLabel: "Integrations", href: "/command/integrations", perm: "integrations.read", icon: Plug },
  { num: "10", label: "Platform Config & Auto", shortLabel: "Config", href: "/command/platform-config", perm: "config.read", icon: Sliders },
  { num: "11", label: "Security, Gov & Compliance", shortLabel: "Security", href: "/command/security", perm: "security.read", icon: ShieldCheck },
  { num: "12", label: "Executive Intelligence", shortLabel: "Executive", href: "/command/executive", perm: "executive.read", icon: Sparkles },
];

const BUSINESS_QUICK_LINKS = [
  { label: "CRM", href: "/dashboard?tab=crm", icon: Briefcase },
  { label: "Inbox", href: "/dashboard?tab=inbox", icon: MessageSquare },
  { label: "Calendar", href: "/dashboard?tab=calendar", icon: Calendar },
  { label: "Tasks", href: "/dashboard?tab=tasks", icon: CheckSquare },
  { label: "Workforce", href: "/dashboard/workforce", icon: Bot },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
];

export function CommandShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/command";
  const router = useRouter();
  const session = useCommandSession();
  const theme = useUIStore((s) => s.theme);
  const setThemeMode = useUIStore((s) => s.setThemeMode);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [ctxOpen, setCtxOpen] = useState(false);
  const [notifs, setNotifs] = useState<Array<{ id: string; title: string; body?: string; severity: string; deep_link?: string; read_at?: string | null }>>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!session.authenticated || session.forbidden) return;
    void commandFetch<{ notifications: typeof notifs }>("/api/command/notifications").then((r) => {
      if (r.ok && r.data) setNotifs(r.data.notifications);
    });
  }, [session.authenticated, session.forbidden]);

  if (session.loading) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-action border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-ink-muted font-[family-name:var(--font-sx-mono)]">
            Verifying StarX Command authorization…
          </p>
        </div>
      </div>
    );
  }

  if (!session.authenticated) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-2xl bg-surface border border-divider p-7 text-center">
          <ShieldCheck className="w-8 h-8 text-selected mx-auto mb-3" />
          <h1 className="text-lg font-semibold text-ink">StarX Command 2.0</h1>
          <p className="text-xs text-ink-secondary mt-1.5 mb-5">
            Sign in with your authorized platform identity to access StarX Command.
          </p>
          <Link
            href="/login?next=/command"
            className="inline-flex items-center justify-center w-full rounded-lg bg-action hover:bg-action-hover text-on-action font-medium text-xs px-4 py-2.5"
          >
            Sign in to Command
          </Link>
        </div>
      </div>
    );
  }

  if (session.forbidden) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center p-6">
        <CommandForbidden requiredPermission="platform_role" />
        <Link href="/dashboard" className="text-xs text-selected hover:underline">
          Return to Business Workspace
        </Link>
      </div>
    );
  }

  const visibleDivisions = DIVISIONS.filter((d) => session.hasPermission(d.perm));
  const activeDiv = visibleDivisions.find((d) =>
    d.href === "/command" ? pathname === "/command" : pathname.startsWith(d.href)
  );
  const unreadCount = notifs.filter((n) => !n.read_at).length;
  const isReadOnlyRole = session.roles.every((r) => r === "readonly_auditor" || r === "analyst");

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      {/* Unmistakable top accent stripe */}
      <div
        className={cn(
          "h-[2px] w-full shrink-0",
          session.activeContext.mode === "support"
            ? "bg-state-warning"
            : session.stepUp.active
            ? "bg-state-error"
            : "bg-action"
        )}
      />

      {/* Support Mode Persistent Banner */}
      {session.activeContext.mode === "support" && (
        <div className="bg-state-warning/15 border-b border-state-warning/30 px-4 py-1.5 flex items-center justify-between text-xs text-state-warning-ink">
          <span className="font-medium">
            Support Access Active · Workspace {session.activeContext.targetOrganizationId?.slice(0, 8)} · Audited &amp; TTL-bounded
          </span>
          <button
            type="button"
            onClick={() => void session.switchContext({ mode: "platform" })}
            className="underline font-medium cursor-pointer"
          >
            Return to Platform
          </button>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Desktop 12-Division Rail */}
        <aside
          aria-label="StarX Command Divisions"
          className={cn(
            "hidden lg:flex flex-col border-r border-divider bg-canvas-alt shrink-0 transition-[width] duration-200",
            collapsed ? "w-[68px]" : "w-[258px]"
          )}
        >
          <div className="h-14 px-3.5 border-b border-divider flex items-center justify-between gap-2">
            {!collapsed && (
              <Link href="/command" className="min-w-0 flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-surface border border-divider flex items-center justify-center shrink-0 overflow-hidden p-1">
                  <img src="/logo.svg" alt="StarX Flow" className="w-full h-full object-contain" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-tight text-ink truncate">StarX Command</p>
                  <p className="text-[10px] font-[family-name:var(--font-sx-mono)] text-selected leading-none">
                    2.0 · 12 Divisions
                  </p>
                </div>
              </Link>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-raised cursor-pointer mx-auto lg:mx-0"
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto p-2 space-y-0.5" aria-label="Primary operational divisions">
            {visibleDivisions.map((d) => {
              const Icon = d.icon;
              const isActive = d.href === "/command" ? pathname === "/command" : pathname.startsWith(d.href);
              return (
                <Link
                  key={d.href}
                  href={d.href}
                  title={`${d.num} · ${d.label}`}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-colors",
                    isActive
                      ? "bg-selected-surface text-ink font-medium border border-selected/25"
                      : "text-ink-secondary hover:text-ink hover:bg-raised border border-transparent"
                  )}
                >
                  <Icon className={cn("w-4 h-4 shrink-0", isActive ? "text-selected" : "text-ink-muted")} strokeWidth={1.65} />
                  {!collapsed && (
                    <span className="truncate flex-1">{d.shortLabel}</span>
                  )}
                  {!collapsed && (
                    <span className="text-[10px] font-[family-name:var(--font-sx-mono)] text-ink-muted tabular-nums">
                      {d.num}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Unified Phase 3 Autopilot & Phase 4 Workforce Control Center links (preserves 12 divisions intact) */}
          <div className="px-2 pb-1.5 space-y-0.5">
            <Link
              href="/command/autopilot"
              title="Autopilot Control Center"
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-colors",
                pathname.startsWith("/command/autopilot")
                  ? "bg-selected-surface text-selected font-medium border border-selected/25"
                  : "text-ink-secondary hover:text-ink hover:bg-raised border border-transparent"
              )}
            >
              <Sparkles className={cn("w-4 h-4 shrink-0", pathname.startsWith("/command/autopilot") ? "text-selected" : "text-ink-muted")} strokeWidth={1.65} />
              {!collapsed && <span className="truncate flex-1">Autopilot</span>}
              {!collapsed && (
                <span className="text-[9px] font-[family-name:var(--font-sx-mono)] px-1.5 py-0.5 rounded bg-selected-surface text-selected">
                  AI
                </span>
              )}
            </Link>
            <Link
              href="/command/workforce"
              title="Agentic Workforce Control Center"
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-colors",
                pathname.startsWith("/command/workforce")
                  ? "bg-selected-surface text-selected font-medium border border-selected/25"
                  : "text-ink-secondary hover:text-ink hover:bg-raised border border-transparent"
              )}
            >
              <Bot className={cn("w-4 h-4 shrink-0", pathname.startsWith("/command/workforce") ? "text-selected" : "text-ink-muted")} strokeWidth={1.65} />
              {!collapsed && <span className="truncate flex-1">Workforce</span>}
              {!collapsed && (
                <span className="text-[9px] font-[family-name:var(--font-sx-mono)] px-1.5 py-0.5 rounded bg-selected-surface text-selected">
                  V1
                </span>
              )}
            </Link>
            <Link
              href="/command/connect"
              title="StarX Connect Governance Center"
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-colors",
                pathname.startsWith("/command/connect")
                  ? "bg-selected-surface text-selected font-medium border border-selected/25"
                  : "text-ink-secondary hover:text-ink hover:bg-raised border border-transparent"
              )}
            >
              <Plug className={cn("w-4 h-4 shrink-0", pathname.startsWith("/command/connect") ? "text-selected" : "text-ink-muted")} strokeWidth={1.65} />
              {!collapsed && <span className="truncate flex-1">Connect</span>}
              {!collapsed && (
                <span className="text-[9px] font-[family-name:var(--font-sx-mono)] px-1.5 py-0.5 rounded bg-selected-surface text-selected">
                  MCP
                </span>
              )}
            </Link>
          </div>

          {/* Unified Founder Business Workspace Quick Links (reuses existing /dashboard — zero duplication) */}
          {!collapsed && session.workspaces.length > 0 && (
            <div className="px-2 pb-2 border-t border-divider pt-2">
              <p className="px-2.5 pb-1 text-[10px] uppercase tracking-wider font-[family-name:var(--font-sx-mono)] text-ink-muted">
                Business Workspace
              </p>
              <div className="grid grid-cols-2 gap-1">
                {BUSINESS_QUICK_LINKS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] text-ink-secondary hover:text-ink hover:bg-raised transition-colors"
                    >
                      <Icon className="w-3 h-3 text-ink-muted shrink-0" strokeWidth={1.65} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          <div className="p-2.5 border-t border-divider">
            <div className={cn("flex items-center gap-2.5", collapsed && "justify-center")}>
              <div className="w-7 h-7 rounded-lg bg-raised border border-divider flex items-center justify-center text-[11px] font-semibold text-selected shrink-0">
                {(session.user?.email || "FX").slice(0, 2).toUpperCase()}
              </div>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-ink truncate">{session.user?.email || "Operator"}</p>
                  <p className="text-[10px] font-[family-name:var(--font-sx-mono)] text-ink-muted truncate">
                    {session.roles[0] || "operator"}
                  </p>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Mobile Navigation Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-[100] lg:hidden bg-black/60" onClick={() => setMobileOpen(false)}>
            <aside
              className="w-[272px] h-full bg-canvas-alt border-r border-divider flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="h-14 px-4 border-b border-divider flex items-center justify-between">
                <span className="text-sm font-semibold text-ink">StarX Command 2.0</span>
                <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close menu" className="p-1.5 text-ink-muted">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
                {visibleDivisions.map((d) => {
                  const Icon = d.icon;
                  const isActive = d.href === "/command" ? pathname === "/command" : pathname.startsWith(d.href);
                  return (
                    <Link
                      key={d.href}
                      href={d.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs",
                        isActive ? "bg-selected-surface text-ink font-medium" : "text-ink-secondary hover:bg-raised"
                      )}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="flex-1 truncate">{d.label}</span>
                      <span className="text-[10px] font-[family-name:var(--font-sx-mono)] text-ink-muted">{d.num}</span>
                    </Link>
                  );
                })}
                <Link
                  href="/command/autopilot"
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs",
                    pathname.startsWith("/command/autopilot") ? "bg-selected-surface text-selected font-medium" : "text-ink-secondary hover:bg-raised"
                  )}
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span className="flex-1 truncate">Autopilot Control Center</span>
                </Link>
                <Link
                  href="/command/workforce"
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs",
                    pathname.startsWith("/command/workforce") ? "bg-selected-surface text-selected font-medium" : "text-ink-secondary hover:bg-raised"
                  )}
                >
                  <Bot className="w-4 h-4 shrink-0" />
                  <span className="flex-1 truncate">Workforce Control Center</span>
                </Link>
                <Link
                  href="/command/connect"
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs",
                    pathname.startsWith("/command/connect") ? "bg-selected-surface text-selected font-medium" : "text-ink-secondary hover:bg-raised"
                  )}
                >
                  <Plug className="w-4 h-4 shrink-0" />
                  <span className="flex-1 truncate">Connect Governance Center</span>
                </Link>
              </nav>
            </aside>
          </div>
        )}

        {/* Main Workspace Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Spatial Command Topbar */}
          <header
            className="h-14 sticky top-0 z-30 border-b border-divider bg-canvas/90 px-3 sm:px-5 flex items-center justify-between gap-2"
            style={{ backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)" }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open divisions menu"
                className="lg:hidden p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-raised cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>
              <span className="text-[10px] font-[family-name:var(--font-sx-mono)] uppercase tracking-wider px-2 py-0.5 rounded-md bg-selected-surface text-selected border border-selected/25 shrink-0">
                {session.environment === "production" ? "PROD" : session.environment.toUpperCase()}
              </span>
              {isReadOnlyRole && (
                <span className="text-[10px] font-[family-name:var(--font-sx-mono)] px-2 py-0.5 rounded-md bg-state-info/12 text-state-info-ink border border-state-info/25 shrink-0">
                  Read-only
                </span>
              )}
              <span className="hidden md:inline text-xs text-ink-secondary truncate">
                {activeDiv ? `${activeDiv.num} · ${activeDiv.label}` : "StarX Command"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden sm:flex items-center gap-2 rounded-lg bg-surface border border-control-border px-3 py-1.5 text-xs text-ink-muted hover:text-ink hover:border-divider-strong transition-colors w-64 md:w-80 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="flex-1 text-left truncate">Search or jump to division…</span>
              <kbd className="text-[10px] font-[family-name:var(--font-sx-mono)] px-1.5 py-0.5 rounded bg-raised border border-divider">
                ⌘K
              </kbd>
            </button>

            <div className="flex items-center gap-1.5 shrink-0 relative">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Open search palette"
                className="sm:hidden p-1.5 rounded-lg text-ink-secondary hover:bg-raised cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>

              {/* Step-up status */}
              {session.stepUp.active ? (
                <button
                  type="button"
                  onClick={() => void session.lockStepUp()}
                  className="inline-flex items-center gap-1 rounded-md bg-state-error/12 border border-state-error/25 px-2 py-1 text-[10px] font-[family-name:var(--font-sx-mono)] text-state-error-ink cursor-pointer"
                  title="Elevated session active — click to lock"
                >
                  <Unlock className="w-3 h-3" />
                  <span className="hidden md:inline">Elevated</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => session.openStepUp("*")}
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-raised cursor-pointer"
                  title="Unlock elevated step-up verification"
                  aria-label="Unlock step-up"
                >
                  <Lock className="w-4 h-4" />
                </button>
              )}

              {/* Context switcher */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setCtxOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-raised border border-divider px-2.5 py-1.5 text-[11px] text-ink hover:border-divider-strong cursor-pointer"
                >
                  <ArrowLeftRight className="w-3 h-3 text-selected" />
                  <span className="hidden md:inline capitalize">{session.activeContext.mode}</span>
                </button>
                {ctxOpen && (
                  <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-overlay border border-divider-strong shadow-xl p-1.5 z-50">
                    <p className="text-[10px] font-[family-name:var(--font-sx-mono)] uppercase text-ink-muted px-2.5 py-1">
                      Switch Context
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        await session.switchContext({ mode: "platform" });
                        setCtxOpen(false);
                        router.push("/command");
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-ink hover:bg-raised cursor-pointer"
                    >
                      Platform Command (Domain B)
                    </button>
                    {session.workspaces.map((ws) => (
                      <button
                        key={ws.organizationId}
                        type="button"
                        onClick={async () => {
                          await session.switchContext({ mode: "workspace", targetOrganizationId: ws.organizationId });
                          setCtxOpen(false);
                          router.push("/dashboard");
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-ink-secondary hover:text-ink hover:bg-raised cursor-pointer"
                      >
                        <p className="truncate font-medium text-ink">{ws.name}</p>
                        <p className="text-[10px] text-ink-muted">{ws.membershipRole} · {ws.plan}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Notifications */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="Notifications"
                  className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-raised cursor-pointer relative"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-state-warning" />
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-1.5 w-80 rounded-xl bg-overlay border border-divider-strong shadow-xl p-2 z-50">
                    <p className="text-[11px] font-semibold text-ink px-2 py-1.5 border-b border-divider">
                      Notifications ({unreadCount} unread)
                    </p>
                    <div className="max-h-64 overflow-y-auto divide-y divide-divider">
                      {notifs.length === 0 && (
                        <p className="text-xs text-ink-muted py-6 text-center">No operational notifications.</p>
                      )}
                      {notifs.map((n) => (
                        <div key={n.id} className="p-2.5 text-xs">
                          <p className="font-medium text-ink">{n.title}</p>
                          {n.body && <p className="text-[11px] text-ink-secondary mt-0.5">{n.body}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Theme toggle */}
              <button
                type="button"
                onClick={() => setThemeMode(theme === "dark" ? "light" : "dark")}
                aria-label="Toggle theme"
                className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-raised cursor-pointer"
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </header>

          {/* Main scrollable content */}
          <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
            {children}
          </main>
        </div>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <CommandStepUpModal />
      {!pathname.startsWith("/command/autopilot") && (
        <AutopilotAssistant scope="platform" currentRoute={pathname} />
      )}
    </div>
  );
}

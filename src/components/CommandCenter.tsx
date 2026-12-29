"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { useRouter, usePathname } from "next/navigation";
import {
  Search,
  Command,
  ArrowRight,
  Bot,
  MessageSquare,
  Calendar,
  Settings,
  Wifi,
  Users,
  BookOpen,
  Layers,
  CheckSquare,
  ShoppingBag,
  BarChart3,
  Brain,
  RefreshCw,
} from "lucide-react";
import { smoothTransition } from "../lib/motionVariants";
import { useUIStore } from "../store/uiStore";
import { useAuthStore } from "../store/authStore";
import { useDashboardStore, type DashboardSection } from "../store/dashboardStore";
import { useCrmStore } from "../store/crmStore";
import { crmFetch } from "../lib/crm/crmApi";
import type { GlobalSearchEntityType, GlobalSearchResultItem } from "../app/api/search/route";
import { cn } from "../lib/utils";

interface CommandItem {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  badge?: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  path: string;
  adminOnly?: boolean;
}

const ENTITY_ICON: Record<GlobalSearchEntityType, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  lead: Users,
  conversation: MessageSquare,
  knowledge: BookOpen,
  agent: Bot,
  workflow: Layers,
  appointment: Calendar,
  task: CheckSquare,
  order: ShoppingBag,
};

const ENTITY_GROUP_LABEL: Record<GlobalSearchEntityType, string> = {
  lead: "CRM Leads & Contacts",
  conversation: "Conversations",
  knowledge: "Knowledge Base",
  agent: "AI Fleet",
  workflow: "Automations",
  appointment: "Bookings",
  task: "Tasks",
  order: "Orders",
};

const QUICK_NAV_ITEMS: CommandItem[] = [
  { id: "overview", group: "Navigation", icon: Command, label: "Business OS", subtitle: "Unified operational overview & actionable intelligence", path: "/dashboard?section=overview" },
  { id: "conversations", group: "Navigation", icon: MessageSquare, label: "Inbox", subtitle: "Customer threads & AI replies", path: "/dashboard?section=conversations" },
  { id: "crm", group: "Navigation", icon: Users, label: "CRM", subtitle: "Leads, pipeline, duplicates & customer dossiers", path: "/dashboard?section=crm" },
  { id: "calendar", group: "Navigation", icon: Calendar, label: "Calendar", subtitle: "Scheduled appointments & calendar sync", path: "/dashboard?section=calendar" },
  { id: "orders", group: "Navigation", icon: ShoppingBag, label: "Orders", subtitle: "Order fulfillment & payment status", path: "/dashboard?section=orders" },
  { id: "tasks", group: "Navigation", icon: CheckSquare, label: "Tasks", subtitle: "Follow-ups & assignments", path: "/dashboard?section=tasks" },
  { id: "workforce", group: "Navigation", icon: Bot, label: "AI Workforce", subtitle: "Digital employees, teams, connected apps & runs", path: "/dashboard/workforce" },
  { id: "autopilot", group: "Navigation", icon: Command, label: "Autopilot", subtitle: "Autonomous objectives, approvals & recovery", path: "/dashboard/autopilot" },
  { id: "workflows", group: "Navigation", icon: Layers, label: "Automation", subtitle: "Workflows, triggers & templates", path: "/dashboard?section=workflows" },
  { id: "knowledge", group: "Navigation", icon: BookOpen, label: "Knowledge", subtitle: "Docs, FAQs, website extraction & gaps", path: "/dashboard?section=knowledge" },
  { id: "analytics", group: "Navigation", icon: BarChart3, label: "Analytics", subtitle: "Conversion, AI latency & channel volume", path: "/dashboard?section=analytics" },
  { id: "playground", group: "Navigation", icon: Brain, label: "AI Sandbox", subtitle: "Test industry intelligence, tone & languages", path: "/dashboard?section=playground" },
  { id: "connect", group: "Platform", icon: Wifi, label: "StarX Connect", subtitle: "External AI assistant OAuth grants & API keys", path: "/dashboard/connect" },
  { id: "channels", group: "Platform", icon: Wifi, label: "Integrations", subtitle: "Channel connections & health checks", path: "/dashboard?section=channels" },
  { id: "team", group: "Platform", icon: Users, label: "Team", subtitle: "Staff roles, invitations & permissions", path: "/dashboard?section=team", adminOnly: true },
  { id: "settings", group: "Platform", icon: Settings, label: "Settings & Billing", subtitle: "Profile, security, passkeys & plans", path: "/dashboard?section=settings", adminOnly: true },
];

export function CommandCenter() {
  const isOpen = useUIStore((s) => s.isCommandCenterOpen);
  const closeCommandCenter = useUIStore((s) => s.closeCommandCenter);
  const toggleCommandCenter = useUIStore((s) => s.toggleCommandCenter);
  const user = useAuthStore((s) => s.user);
  const pathname = usePathname();
  const router = useRouter();
  const prefersReduced = useReducedMotion();

  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [searchResults, setSearchResults] = useState<GlobalSearchResultItem[]>([]);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const isAdmin = Boolean(user?.role && ["owner", "admin", "super_admin"].includes(user.role.toLowerCase()));

  const isCommandRoute = Boolean(pathname?.startsWith("/command"));

  useEffect(() => {
    if (isCommandRoute) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggleCommandCenter();
      } else if (e.key === "Escape" && isOpen) {
        closeCommandCenter();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeCommandCenter, toggleCommandCenter, isCommandRoute]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      setSelectedIndex(0);
      const timer = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
    setQuery("");
    setSearchResults([]);
    setSearching(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (trimmed.length < 2 || !user) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const res = await crmFetch<{
        success: boolean;
        results: GlobalSearchResultItem[];
      }>(`/api/search?q=${encodeURIComponent(trimmed)}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setSearching(false);
      if (res.ok && Array.isArray(res.data?.results)) {
        setSearchResults(res.data.results);
      } else {
        setSearchResults([]);
      }
    }, 200);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [isOpen, query, user]);

  const handleAction = (path: string) => {
    closeCommandCenter();

    if (pathname === "/dashboard" && path.startsWith("/dashboard?")) {
      try {
        const url = new URL(path, window.location.origin);
        const section = (url.searchParams.get("section") || "overview") as DashboardSection;
        const leadId = url.searchParams.get("leadId");
        const conversationId = url.searchParams.get("conversationId");
        const workflowId = url.searchParams.get("workflow");

        window.history.pushState({}, "", path);
        if (section === "workflow_editor" && workflowId) {
          useAuthStore.setState({ selectedWorkflowId: workflowId });
        }
        useDashboardStore.setState({
          activeSection: section,
          ...(section === "conversations" && conversationId
            ? { selectedConversationId: conversationId }
            : {}),
        });
        if (section === "crm" && leadId) {
          void useCrmStore.getState().openLeadDrawer(leadId);
        }
        return;
      } catch {
        // Fallback to router navigation
      }
    }

    router.push(path);
  };

  const allItems = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();
    const visibleNav = QUICK_NAV_ITEMS.filter((item) => isAdmin || !item.adminOnly);
    const matchingNav = !q
      ? visibleNav
      : visibleNav.filter(
          (a) =>
            a.label.toLowerCase().includes(q) ||
            (a.subtitle || "").toLowerCase().includes(q) ||
            a.group.toLowerCase().includes(q)
        );

    const entityItems: CommandItem[] = searchResults.map((res) => ({
      id: res.id,
      group: ENTITY_GROUP_LABEL[res.type] || "Results",
      label: res.title,
      subtitle: res.subtitle,
      badge: res.badge,
      icon: ENTITY_ICON[res.type] || Search,
      path: res.path,
    }));

    const sandboxShortcut: CommandItem[] =
      q.length >= 2 && user
        ? [
            {
              id: "sandbox-test",
              group: "Quick Actions",
              icon: Brain,
              label: `Test "${query.trim()}" in AI Sandbox`,
              subtitle: "Simulate receptionist response with live knowledge & tone",
              path: "/dashboard?section=playground",
            },
          ]
        : [];

    return [...entityItems, ...sandboxShortcut, ...matchingNav];
  }, [query, isAdmin, searchResults, user]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [allItems.length]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (allItems.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % allItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + allItems.length) % allItems.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen = allItems[selectedIndex];
      if (chosen) handleAction(chosen.path);
    }
  };

  if (isCommandRoute) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-start sm:items-center justify-center p-4 pt-16 sm:pt-4"
          role="dialog"
          aria-modal="true"
          aria-label="Global workspace search and command palette"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            style={{ WebkitBackdropFilter: "blur(8px)" }}
            onClick={closeCommandCenter}
          />
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.98, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: -6 }}
            transition={smoothTransition}
            className="relative w-full max-w-xl rounded-2xl bg-canvas-alt overflow-hidden border border-divider/15 shadow-[0_24px_64px_rgba(0,0,0,0.75)]"
          >
            <div className="flex items-center px-4 border-b border-divider">
              {searching ? (
                <RefreshCw className="w-4 h-4 text-action-hover animate-spin flex-shrink-0" strokeWidth={1.65} />
              ) : (
                <Search className="w-4 h-4 text-ink-muted flex-shrink-0" strokeWidth={1.65} />
              )}
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                aria-label="Search workspace records or commands"
                placeholder="Search leads, chats, knowledge, workflows, tasks, or jump…"
                className="w-full bg-transparent text-ink px-3 py-3.5 outline-none text-sm placeholder:text-ink-muted"
              />
              <button
                type="button"
                onClick={closeCommandCenter}
                className="text-[11px] font-mono text-ink-secondary hover:text-ink bg-raised border border-divider px-2 py-0.5 rounded cursor-pointer"
              >
                esc
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto p-2 console-scroll">
              <div className="px-3 py-1.5 text-[11px] font-medium text-ink-muted flex items-center justify-between">
                <span>{query.trim().length >= 2 ? "Workspace results & commands" : "Quick navigation"}</span>
                <span className="font-mono hidden sm:inline">↑↓ navigate · ↵ open</span>
              </div>

              {allItems.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                const prevGroup = idx > 0 ? allItems[idx - 1]?.group : null;
                const showGroupHeader = item.group !== prevGroup;
                const Icon = item.icon;

                return (
                  <React.Fragment key={item.id}>
                    {showGroupHeader && (
                      <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        {item.group}
                      </div>
                    )}
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => handleAction(item.path)}
                      className={cn(
                        "w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg border transition-colors text-left cursor-pointer",
                        isSelected ? "bg-raised border-divider" : "border-transparent hover:bg-raised/60"
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={cn(
                            "w-7 h-7 rounded-md bg-surface border border-divider flex items-center justify-center shrink-0 transition-colors",
                            isSelected ? "text-action-hover" : "text-ink-muted"
                          )}
                        >
                          <Icon className="w-3.5 h-3.5" strokeWidth={1.65} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "text-sm font-medium truncate transition-colors",
                                isSelected ? "text-ink" : "text-ink-secondary"
                              )}
                            >
                              {item.label}
                            </span>
                            {item.badge && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface border border-divider text-ink-muted shrink-0">
                                {item.badge}
                              </span>
                            )}
                          </div>
                          {item.subtitle && (
                            <p className="text-xs text-ink-muted truncate">{item.subtitle}</p>
                          )}
                        </div>
                      </div>
                      <ArrowRight
                        className={cn(
                          "w-3.5 h-3.5 shrink-0 transition-opacity",
                          isSelected ? "text-action-hover opacity-100" : "text-ink-muted opacity-40"
                        )}
                      />
                    </button>
                  </React.Fragment>
                );
              })}

              {allItems.length === 0 && !searching && (
                <div className="px-3 py-8 text-center text-ink-muted text-sm">
                  No workspace records or commands found for &ldquo;{query}&rdquo;
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

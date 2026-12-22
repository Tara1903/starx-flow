"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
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
  Cpu,
  ShieldCheck,
  Sparkles,
  Plug,
} from "lucide-react";
import { useAuthStore } from "../../store/authStore";
import { useDashboardStore, type DashboardSection } from "../../store/dashboardStore";
import { useCrmStore } from "../../store/crmStore";
import { useUIStore } from "../../store/uiStore";
import { useEntitlements } from "../commercial/useEntitlements";
import { ConsoleSidebar, type ConsoleSidebarGroup } from "../shared/ConsoleSidebar";

export function DashboardSidebar() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const workflows = useAuthStore((s) => s.workflows);
  const connectedChannels = useAuthStore((s) => s.connectedChannels);

  const activeSection = useDashboardStore((s) => s.activeSection);
  const setActiveSection = useDashboardStore((s) => s.setActiveSection);
  const [salesOpsEnabled, setSalesOpsEnabled] = React.useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/sales/v1/capabilities?probe=1", { credentials: "include" })
      .then((res) => {
        if (active && res.ok) setSalesOpsEnabled(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const conversations = useDashboardStore((s) => s.conversations);

  const isCollapsed = useDashboardStore((s) => s.isSidebarCollapsed);
  const setIsCollapsed = useDashboardStore((s) => s.setSidebarCollapsed);
  const openCommandCenter = useUIStore((s) => s.openCommandCenter);

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 640 && window.innerWidth <= 1024) {
      setIsCollapsed(true);
    }
  }, [setIsCollapsed]);

  const activeWorkflowsCount = workflows.filter((w) => w.isActive).length;
  const connectedChannelsCount = connectedChannels.filter((c) => c.isConnected).length;
  const unreadConversationsCount = conversations.filter((c) => c.unread).length;

  const groups: ConsoleSidebarGroup<DashboardSection>[] = [
    {
      id: "workspace",
      title: "Workspace",
      items: [
        { id: "overview", label: "Overview", icon: Home, group: "workspace" },
        {
          id: "conversations",
          label: "Unified Inbox",
          icon: MessageSquare,
          badge: unreadConversationsCount || undefined,
          group: "workspace",
        },
      ],
    },
    {
      id: "intelligence",
      title: "Intelligence",
      items: [
        {
          id: "agents",
          label: "AI Workforce",
          icon: Bot,
          badge: "Live",
          group: "intelligence",
          subItems: [
            { label: "Live routing", action: () => setActiveSection("agents") },
            { label: "Persona config", action: () => setActiveSection("agents") },
            { label: "Knowledge grounding", action: () => setActiveSection("agents") },
          ],
        },
        { id: "knowledge", label: "Knowledge", icon: BookOpen, group: "intelligence" },
        { id: "playground", label: "AI Playground", icon: Brain, group: "intelligence" },
        { id: "voice", label: "Voice AI", icon: Phone, group: "intelligence" },
        { id: "os", label: "Business OS", icon: Cpu, group: "intelligence" },
        { id: "autopilot" as DashboardSection, label: "Autopilot", icon: Sparkles, badge: "L1-5", group: "intelligence" },
        { id: "workforce_v1" as DashboardSection, label: "Workforce V1", icon: Bot, badge: "Out", group: "intelligence" },
      ],
    },
    {
      id: "customers",
      title: "Customers",
      items: [
        {
          id: "crm",
          label: "CRM & Leads",
          icon: Users,
          group: "customers",
          subItems: [
            {
              label: "Pipeline & Deals",
              action: () => {
                useCrmStore.getState().setActiveTab("pipeline");
                setActiveSection("crm");
              },
            },
            {
              label: "Open Lead Finder",
              action: () => {
                useCrmStore.getState().setActiveTab("finder");
                setActiveSection("crm");
              },
            },
            {
              label: "Outreach Sequences",
              action: () => {
                useCrmStore.getState().setActiveTab("sequences");
                setActiveSection("crm");
              },
            },
            {
              label: "Customer Directory",
              action: () => {
                useCrmStore.getState().setActiveTab("directory");
                setActiveSection("crm");
              },
            },
            {
              label: "Revenue Analytics",
              action: () => {
                useCrmStore.getState().setActiveTab("analytics");
                setActiveSection("crm");
              },
            },
          ],
        },
      ],
    },
    {
      id: "operations",
      title: "Operations",
      items: [
        {
          id: "calendar",
          label: "Calendar",
          icon: CalendarIcon,
          group: "operations",
          subItems: [
            { label: "Discovery calls", action: () => setActiveSection("calendar") },
            { label: "Book consultation", action: () => setActiveSection("calendar") },
            { label: "Calendar sync", action: () => setActiveSection("calendar") },
          ],
        },
        { id: "orders", label: "Orders", icon: ShoppingBag, group: "operations" },
        { id: "tasks", label: "Tasks", icon: CheckSquare, group: "operations" },
        {
          id: "workflows",
          label: "Automation",
          icon: Layers,
          badge: activeWorkflowsCount || undefined,
          group: "operations",
          subItems: [
            { label: "Active automations", action: () => setActiveSection("workflows") },
            { label: "Flow builder", action: () => setActiveSection("workflows") },
            { label: "Draft templates", action: () => setActiveSection("workflows") },
          ],
        },
      ],
    },
    {
      id: "insights",
      title: "Insights",
      items: [{ id: "analytics", label: "Analytics", icon: BarChart3, group: "insights" }],
    },
    {
      id: "admin",
      title: "Administration",
      items: [
        {
          id: "channels",
          label: "Integrations",
          icon: Radio,
          badge: connectedChannelsCount > 0 ? connectedChannelsCount : undefined,
          group: "admin",
        },
        { id: "connect_v1" as DashboardSection, label: "StarX Connect", icon: Plug, badge: "In", group: "admin" },
        { id: "team", label: "Team", icon: Contact, group: "admin" },
        { id: "settings", label: "Settings", icon: Settings, group: "admin" },
        ...(salesOpsEnabled
          ? [{ id: "sales" as DashboardSection, label: "Sales Ops", icon: ShieldCheck, group: "admin" }]
          : []),
      ],
    },
  ];

  const initials = user?.name
    ? user.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join("") || "SX"
    : "SX";

  const rawBusinessName = user?.businessName?.trim() || "";
  const workspaceLabel =
    !rawBusinessName || rawBusinessName.toLowerCase().startsWith("starx flow")
      ? "Command Workspace"
      : rawBusinessName;
  const displayName = user?.name || "Workspace Owner";

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  const { snapshot } = useEntitlements();
  const planBadge = snapshot?.entitlements?.planName || "Trial";
  const isReadOnly = Boolean(snapshot?.entitlements?.isReadOnly);

  return (
    <ConsoleSidebar<DashboardSection>
      asideAriaLabel="Dashboard sidebar"
      navAriaLabel="Dashboard sections"
      collapseAriaLabel="Collapse sidebar"
      expandAriaLabel="Expand sidebar"
      searchAriaLabel="Search and command center (Press ⌘K)"
      layoutIdPrefix="dashboard-sidebar"
      brandTitle="StarX Flow"
      brandSubtitle={workspaceLabel}
      brandBadge={planBadge}
      groups={groups}
      activeSection={activeSection}
      onSelectSection={(section) => {
        if ((section as string) === "autopilot") {
          router.push("/dashboard/autopilot");
          return;
        }
        if ((section as string) === "workforce_v1") {
          router.push("/dashboard/workforce");
          return;
        }
        if ((section as string) === "connect_v1") {
          router.push("/dashboard/connect");
          return;
        }
        setActiveSection(section);
      }}
      isCollapsed={isCollapsed}
      onToggleCollapse={() => setIsCollapsed(!isCollapsed)}
      onOpenSearch={openCommandCenter}
      footerInitials={initials}
      footerTitle={displayName}
      footerSubtitle={`Receptionist live · ${activeWorkflowsCount} ${activeWorkflowsCount === 1 ? "flow" : "flows"}`}
      footerLiveBanner={{
        label: "Workspace live",
        statusText: `${activeWorkflowsCount} active`,
        isHealthy: true,
      }}
      onLogout={handleLogout}
    />
  );
}

"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  MessageCircle,
  Mail,
  Calendar,
  Instagram,
  Globe,
  Cpu,
  RefreshCw,
  Settings,
  AlertCircle,
} from "lucide-react";
import { useAuthStore } from "../../store/authStore";
import { useDashboardStore } from "../../store/dashboardStore";
import { crmFetch } from "../../lib/crm/crmApi";
import type {
  IntegrationHealthItem,
  WorkspaceIntegrationHealthReport,
} from "../../lib/integrations/healthService";
import {
  IntegrationHealthStatusBadge,
  getHealthDotClass,
} from "../integrations/IntegrationHealthStatusBadge";
import {
  CONSOLE_PANEL,
  CONSOLE_SUBCARD,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_SECTION_TITLE,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

interface ChannelHealthProps {
  onOpenIntegration: (key: string) => void;
}

const OVERVIEW_ROWS: Array<{
  healthKey: IntegrationHealthItem["key"];
  legacyKey: string;
  name: string;
  icon: typeof Globe;
  desc: string;
  actionType: "modal" | "settings";
}> = [
  {
    healthKey: "website_chat",
    legacyKey: "Web",
    name: "Website Chat Widget",
    icon: Globe,
    desc: "Embedded visitor chat & AI booking",
    actionType: "modal",
  },
  {
    healthKey: "business_email",
    legacyKey: "Email",
    name: "Business Email",
    icon: Mail,
    desc: "Inbound & outbound customer email threads",
    actionType: "settings",
  },
  {
    healthKey: "google_calendar",
    legacyKey: "Calendar",
    name: "Google Calendar",
    icon: Calendar,
    desc: "Two-way busy lock & booking sync",
    actionType: "settings",
  },
  {
    healthKey: "ai_workforce",
    legacyKey: "AI",
    name: "AI Assistant Runtime",
    icon: Cpu,
    desc: "Automated knowledge-grounded responses",
    actionType: "settings",
  },
  {
    healthKey: "whatsapp_cloud",
    legacyKey: "WhatsApp",
    name: "WhatsApp Business",
    icon: MessageCircle,
    desc: "Official Cloud API messaging",
    actionType: "modal",
  },
  {
    healthKey: "instagram_messaging",
    legacyKey: "Instagram",
    name: "Instagram Direct",
    icon: Instagram,
    desc: "Lead capture and direct replies",
    actionType: "modal",
  },
];

export function ChannelHealth({ onOpenIntegration }: ChannelHealthProps) {
  const connectedChannels = useAuthStore((s) => s.connectedChannels);
  const setActiveSection = useDashboardStore((s) => s.setActiveSection);
  const [report, setReport] = useState<WorkspaceIntegrationHealthReport | null>(null);
  const [probing, setProbing] = useState(false);
  const fetchGenRef = React.useRef(0);

  const loadHealth = useCallback(async (probe = false) => {
    const myGen = ++fetchGenRef.current;
    if (probe) setProbing(true);
    try {
      const res = await crmFetch<{ success: boolean } & WorkspaceIntegrationHealthReport>(
        `/api/integrations/health${probe ? "?probe=true" : ""}`,
        { cache: "no-store" }
      );
      if (myGen !== fetchGenRef.current) return;
      if (res.ok && res.data?.integrations) {
        setReport(res.data);
      }
    } finally {
      if (myGen === fetchGenRef.current && probe) setProbing(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth(false);
    const onSwitch = () => void loadHealth(false);
    window.addEventListener("starx:workspace-changed", onSwitch);
    return () => window.removeEventListener("starx:workspace-changed", onSwitch);
  }, [loadHealth]);

  const byKey = new Map((report?.integrations || []).map((item) => [item.key, item]));
  const healthyCount = report
    ? report.summary.verified + report.summary.readyOrConfigured
    : connectedChannels.filter((c) => c.isConnected).length;
  const totalCount = report ? report.summary.total : OVERVIEW_ROWS.length;

  return (
    <div className={cn(CONSOLE_PANEL, "select-none h-full flex flex-col justify-between")}>
      <div className="flex items-center justify-between gap-3 pb-3.5 mb-3 border-b border-divider">
        <div>
          <h2 className={CONSOLE_SECTION_TITLE}>Integration health</h2>
          <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
            {report
              ? `${healthyCount} of ${totalCount} ready/verified · ${report.summary.pendingApproval} pending review`
              : `${healthyCount} connected`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadHealth(true)}
          disabled={probing}
          className={cn(CONSOLE_BTN_SECONDARY, "py-1 px-2.5 text-[11px]")}
          title="Run live integration health verification"
        >
          <RefreshCw className={cn("w-3 h-3", probing && "animate-spin")} />
          <span>{probing ? "Checking..." : "Verify"}</span>
        </button>
      </div>

      <div className="space-y-2 flex-1">
        {OVERVIEW_ROWS.map((row) => {
          const Icon = row.icon;
          const dbChannel = connectedChannels.find((c) => c.channelKey === row.legacyKey);
          const item = byKey.get(row.healthKey);
          const status =
            item?.status ||
            (row.healthKey === "website_chat"
              ? dbChannel?.isConnected
                ? "verified"
                : "configured_unverified"
              : dbChannel?.isConnected
                ? "configured_unverified"
                : "disconnected");
          const label = item?.badgeLabel;
          const isHealthy = status === "verified" || status === "configured_unverified";

          return (
            <div
              key={row.legacyKey}
              className={cn(
                CONSOLE_SUBCARD,
                "flex items-center justify-between p-3 gap-3 hover:bg-raised transition-colors"
              )}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-raised border border-divider flex items-center justify-center text-ink-secondary flex-shrink-0">
                  <Icon className="w-4 h-4" strokeWidth={1.65} />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn("w-1.5 h-1.5 rounded-full shrink-0", getHealthDotClass(status))}
                      aria-hidden="true"
                    />
                    <p className="text-xs font-medium text-ink truncate">{row.name}</p>
                  </div>
                  <p className="text-[11px] text-ink-muted mt-0.5 truncate" title={item?.detail || row.desc}>
                    {item?.detail || row.desc}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <IntegrationHealthStatusBadge status={status} label={label} title={item?.detail} />

                <button
                  type="button"
                  onClick={() =>
                    row.actionType === "settings"
                      ? setActiveSection("settings")
                      : onOpenIntegration(row.legacyKey)
                  }
                  className={cn(
                    isHealthy ? CONSOLE_BTN_SECONDARY : CONSOLE_BTN_PRIMARY,
                    "py-1 px-2.5 text-[11px]"
                  )}
                >
                  {isHealthy ? (
                    <Settings className="w-3 h-3" strokeWidth={1.65} />
                  ) : (
                    <AlertCircle className="w-3 h-3" strokeWidth={1.65} />
                  )}
                  <span>{isHealthy ? "Manage" : "Setup"}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

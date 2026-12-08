"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  MessageCircle,
  Phone,
  Instagram,
  Globe,
  Mail,
  Calendar,
  MessageSquare,
  Cpu,
  Bell,
  CreditCard,
  Wifi,
  Settings,
  Shield,
  RefreshCw,
} from "lucide-react";
import { useAuthStore } from "../../store/authStore";
import { useDashboardStore } from "../../store/dashboardStore";
import { useEntitlements } from "../commercial/useEntitlements";
import { crmFetch } from "../../lib/crm/crmApi";
import type { PlatformChannel } from "@/lib/plans";
import type {
  IntegrationHealthItem,
  WorkspaceIntegrationHealthReport,
} from "../../lib/integrations/healthService";
import { IntegrationHealthStatusBadge } from "../integrations/IntegrationHealthStatusBadge";
import {
  CONSOLE_PANEL,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_SECTION_TITLE,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

interface ChannelGridProps {
  onOpenIntegration: (key: string) => void;
}

const CHANNEL_SERVICES: Array<{
  name: string;
  key: string;
  healthKey?: IntegrationHealthItem["key"];
  desc: string;
  icon: typeof Globe;
  deferred?: boolean;
  actionMode: "modal" | "settings";
}> = [
  {
    name: "Website Chat Widget",
    key: "Web",
    desc: "Embed a live customer chat widget on your domain",
    icon: Globe,
    actionMode: "modal",
  },
  {
    name: "Resend Email System",
    key: "Email",
    healthKey: "resend_email",
    desc: "Send and receive threaded customer emails with automatic AI responses",
    icon: Mail,
    actionMode: "settings",
  },
  {
    name: "Google Calendar",
    key: "GoogleCalendar",
    healthKey: "google_calendar",
    desc: "Two-way calendar sync and appointment slot locking",
    icon: Calendar,
    actionMode: "settings",
  },
  {
    name: "Microsoft Outlook Calendar",
    key: "OutlookCalendar",
    healthKey: "microsoft_outlook",
    desc: "Microsoft Graph calendar synchronization",
    icon: Calendar,
    actionMode: "settings",
  },
  {
    name: "WhatsApp Business",
    key: "WhatsApp",
    healthKey: "whatsapp_cloud",
    desc: "Automate bookings, send confirmations, and capture leads via WhatsApp Cloud API",
    icon: MessageCircle,
    actionMode: "modal",
  },
  {
    name: "Instagram Business",
    key: "Instagram",
    healthKey: "instagram_messaging",
    desc: "Respond to direct messages and story inquiries with trained business context",
    icon: Instagram,
    actionMode: "modal",
  },
  {
    name: "Facebook Messenger",
    key: "Messenger",
    healthKey: "facebook_messenger",
    desc: "Connect a Facebook Page to reply to Messenger conversations",
    icon: MessageSquare,
    actionMode: "settings",
  },
  {
    name: "NVIDIA NIM AI",
    key: "NvidiaAI",
    healthKey: "nvidia_ai",
    desc: "Primary autonomous reasoning model with automatic Gemini failover",
    icon: Cpu,
    actionMode: "settings",
  },
  {
    name: "Google Gemini AI",
    key: "GeminiAI",
    healthKey: "google_gemini",
    desc: "Multimodal and fallback AI inference engine",
    icon: Cpu,
    actionMode: "settings",
  },
  {
    name: "Android Push (Firebase FCM)",
    key: "FirebaseFCM",
    healthKey: "firebase_fcm",
    desc: "Mobile alerts for inbox messages, bookings, and human handoffs",
    icon: Bell,
    actionMode: "settings",
  },
  {
    name: "Creem Billing",
    key: "CreemBilling",
    healthKey: "creem_billing",
    desc: "Subscription billing, trial upgrades, and webhook entitlement sync",
    icon: CreditCard,
    actionMode: "settings",
  },
  {
    name: "SMS / Twilio Gateway",
    key: "SMS",
    desc: "Deferred in 1.0: SMS and Twilio voice telephony are unavailable in production.",
    icon: Phone,
    deferred: true,
    actionMode: "modal",
  },
];

export function ChannelGrid({ onOpenIntegration }: ChannelGridProps) {
  const connectedChannels = useAuthStore((s) => s.connectedChannels) || [];
  const setActiveSection = useDashboardStore((s) => s.setActiveSection);
  const { snapshot } = useEntitlements();
  const ent = snapshot?.entitlements;
  const [report, setReport] = useState<WorkspaceIntegrationHealthReport | null>(null);
  const [probing, setProbing] = useState(false);

  const loadHealth = useCallback(async (probe = false) => {
    if (probe) setProbing(true);
    try {
      const res = await crmFetch<{ success: boolean } & WorkspaceIntegrationHealthReport>(
        `/api/integrations/health${probe ? "?probe=true" : ""}`,
        { cache: "no-store" }
      );
      if (res.ok && res.data?.integrations) {
        setReport(res.data);
      }
    } finally {
      if (probe) setProbing(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth(false);
  }, [loadHealth]);

  const byKey = new Map((report?.integrations || []).map((i) => [i.key, i]));

  const mapKeyToChannel = (key: string): PlatformChannel | null => {
    if (key === "WhatsApp") return "whatsapp";
    if (key === "Instagram") return "instagram";
    if (key === "Web") return "web_chat";
    if (key === "Email") return "email";
    if (key === "Messenger") return "messenger";
    return null;
  };

  const healthyCount = report
    ? report.summary.verified + report.summary.readyOrConfigured
    : connectedChannels.filter((c) => c.isConnected).length;

  return (
    <div className="space-y-5 select-none tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={CONSOLE_SECTION_TITLE}>Connected channels & system health</h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Live verification status, token expiry monitoring, and external approval readiness
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={healthyCount > 0 ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>
            {healthyCount} healthy / configured
          </span>
          <button
            type="button"
            onClick={() => void loadHealth(true)}
            disabled={probing}
            className={CONSOLE_BTN_SECONDARY}
          >
            <RefreshCw className={cn("w-3.5 h-3.5", probing && "animate-spin")} />
            <span>{probing ? "Verifying..." : "Verify all"}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {CHANNEL_SERVICES.map((ch) => {
          const connectedState = connectedChannels.find((c) => c.channelKey === ch.key);
          const healthItem = ch.healthKey ? byKey.get(ch.healthKey) : undefined;
          const isDeferred = Boolean(ch.deferred);
          const isConnected =
            healthItem?.status === "verified" ||
            healthItem?.status === "configured_unverified" ||
            Boolean(connectedState?.isConnected);
          const mappedChannel = mapKeyToChannel(ch.key);
          const lockedBySinglePlatform = Boolean(
            ent &&
              ent.planId === "single_platform" &&
              mappedChannel &&
              ent.selectedPlatform &&
              ent.selectedPlatform !== mappedChannel
          );
          const lockedByReadOnly = Boolean(ent?.isReadOnly && !isConnected);
          const Icon = ch.icon;

          return (
            <div
              key={ch.key}
              className={cn(
                CONSOLE_PANEL,
                "flex flex-col justify-between min-h-[196px] transition-colors",
                isConnected && "border-action-hover/30",
                isDeferred && !isConnected && "opacity-75"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-10 h-10 rounded-lg bg-raised border border-divider flex items-center justify-center text-ink-secondary">
                  <Icon className="w-5 h-5" strokeWidth={1.65} />
                </div>

                {isDeferred && !isConnected ? (
                  <span className={CONSOLE_BADGE_MUTED}>Deferred</span>
                ) : lockedBySinglePlatform ? (
                  <span className={CONSOLE_BADGE_MUTED}>Starter+ required</span>
                ) : lockedByReadOnly ? (
                  <span className={CONSOLE_BADGE_MUTED}>Read-only</span>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      ch.actionMode === "settings"
                        ? setActiveSection("settings")
                        : onOpenIntegration(ch.key)
                    }
                    className={isConnected ? CONSOLE_BTN_SECONDARY : CONSOLE_BTN_PRIMARY}
                  >
                    {isConnected ? (
                      <Wifi className="w-3.5 h-3.5 text-selected" strokeWidth={1.65} />
                    ) : (
                      <Settings className="w-3.5 h-3.5" strokeWidth={1.65} />
                    )}
                    <span>{isConnected ? "Configure" : "Manage"}</span>
                  </button>
                )}
              </div>

              <div className="mt-4 flex-1">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h3 className="text-sm font-medium text-ink">{ch.name}</h3>
                  {!isDeferred && healthItem && (
                    <IntegrationHealthStatusBadge
                      status={healthItem.status}
                      label={healthItem.badgeLabel}
                      title={healthItem.detail}
                    />
                  )}
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {healthItem?.detail || ch.desc}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-divider flex items-center justify-between text-xs text-ink-muted gap-2">
                {healthItem ? (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Shield className="w-3.5 h-3.5 shrink-0" strokeWidth={1.65} />
                    <span className="truncate">{healthItem.summary}</span>
                  </div>
                ) : isConnected ? (
                  <div className="flex items-center gap-1.5 text-selected">
                    <Shield className="w-3.5 h-3.5" strokeWidth={1.65} />
                    <span>Widget ready</span>
                  </div>
                ) : (
                  <span>{isDeferred ? "Unavailable in 1.0" : "Ready to configure"}</span>
                )}

                {healthItem?.lastCheckedAt && (
                  <span suppressHydrationWarning className="font-mono text-[10px] shrink-0">
                    {new Date(healthItem.lastCheckedAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

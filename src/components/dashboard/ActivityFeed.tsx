"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  MessageCircle,
  Phone,
  Star,
  Instagram,
  Globe,
  Settings,
  Clock,
  Trash2,
  Search,
  Activity,
  RefreshCw,
  Bot,
  Mail,
} from "lucide-react";
import { useAuthStore } from "../../store/authStore";
import { crmFetch } from "../../lib/crm/crmApi";
import type { AIActivityEntry, AIActivityMode } from "../../app/api/ai/activity/route";
import {
  CONSOLE_PANEL_FLUSH,
  CONSOLE_SUBCARD,
  CONSOLE_INPUT,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_WARN,
  CONSOLE_BADGE_INFO,
  CONSOLE_BADGE_DANGER,
  CONSOLE_SECTION_TITLE,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

interface ActivitySummary {
  total: number;
  liveCount: number;
  sandboxCount: number;
  proposedCount: number;
  failedCount: number;
  handoffCount: number;
  totalEstimatedCostUsd: number;
  monthlyAiRequests: number;
}

const CHANNEL_ICON: Record<string, React.ReactNode> = {
  WhatsApp: <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.65} />,
  SMS: <Phone className="w-3.5 h-3.5" strokeWidth={1.65} />,
  Reviews: <Star className="w-3.5 h-3.5" strokeWidth={1.65} />,
  Instagram: <Instagram className="w-3.5 h-3.5" strokeWidth={1.65} />,
  Email: <Mail className="w-3.5 h-3.5" strokeWidth={1.65} />,
  Web: <Globe className="w-3.5 h-3.5" strokeWidth={1.65} />,
  Sandbox: <Bot className="w-3.5 h-3.5" strokeWidth={1.65} />,
  Fleet: <Bot className="w-3.5 h-3.5" strokeWidth={1.65} />,
  System: <Settings className="w-3.5 h-3.5" strokeWidth={1.65} />,
};

function getModeBadgeClass(mode: AIActivityMode): string {
  switch (mode) {
    case "live":
      return CONSOLE_BADGE_LIVE;
    case "proposed":
      return CONSOLE_BADGE_WARN;
    case "failed":
      return CONSOLE_BADGE_DANGER;
    case "sandbox":
    case "simulated":
    default:
      return CONSOLE_BADGE_INFO;
  }
}

function getModeLabel(mode: AIActivityMode): string {
  switch (mode) {
    case "live":
      return "Live AI";
    case "proposed":
      return "Proposed";
    case "failed":
      return "Failed";
    case "sandbox":
      return "Sandbox";
    case "simulated":
      return "Simulated";
    default:
      return "Recorded";
  }
}

export function ActivityFeed() {
  const logs = useAuthStore((s) => s.logs);
  const clearLogs = useAuthStore((s) => s.clearLogs);
  const [entries, setEntries] = useState<AIActivityEntry[]>([]);
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [modeFilter, setModeFilter] = useState<"all" | "live" | "sandbox" | "proposed" | "failed">("all");
  const [search, setSearch] = useState("");
  const fetchGenRef = React.useRef(0);

  const loadActivity = useCallback(async () => {
    const myGen = ++fetchGenRef.current;
    setLoading(true);
    try {
      const res = await crmFetch<{
        success: boolean;
        entries: AIActivityEntry[];
        summary: ActivitySummary;
      }>("/api/ai/activity", { cache: "no-store" });
      if (myGen !== fetchGenRef.current) return;
      if (res.ok && Array.isArray(res.data?.entries)) {
        setEntries(res.data.entries);
        setSummary(res.data.summary);
      }
    } finally {
      if (myGen === fetchGenRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadActivity();
    const onSwitch = () => void loadActivity();
    window.addEventListener("starx:workspace-changed", onSwitch);
    return () => window.removeEventListener("starx:workspace-changed", onSwitch);
  }, [loadActivity]);

  const mergedEntries: AIActivityEntry[] = [
    ...entries,
    ...logs
      .slice()
      .reverse()
      .map(
        (log): AIActivityEntry => ({
          id: `local:${log.id}`,
          source: "trace",
          executionMode: (log.type as string) === "error" ? "failed" : "simulated",
          agentName: "Session preview",
          intent: log.type,
          channel: log.channel || "Sandbox",
          provider: "local",
          model: "preview",
          status: log.type,
          latencyMs: 0,
          estimatedCostUsd: 0,
          ragChunksCount: 0,
          memoriesCount: 0,
          toolNamesUsed: [],
          requiresHandoff: false,
          summary: log.message,
          createdAt: log.timestamp,
        })
      ),
  ];

  const q = search.trim().toLowerCase();
  const filtered = mergedEntries.filter((item) => {
    const matchMode =
      modeFilter === "all" ||
      (modeFilter === "sandbox"
        ? item.executionMode === "sandbox" || item.executionMode === "simulated"
        : item.executionMode === modeFilter);
    const matchSearch =
      !q ||
      item.summary.toLowerCase().includes(q) ||
      item.agentName.toLowerCase().includes(q) ||
      item.channel.toLowerCase().includes(q) ||
      item.model.toLowerCase().includes(q);
    return matchMode && matchSearch;
  });

  return (
    <div className={cn(CONSOLE_PANEL_FLUSH, "flex flex-col h-[390px]")}>
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-divider flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 select-none">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-ink-muted" strokeWidth={1.65} />
            <h2 className={CONSOLE_SECTION_TITLE}>AI & workflow activity</h2>
          </div>
          {summary && (
            <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
              {summary.liveCount} live · {summary.sandboxCount} sandbox · {summary.proposedCount} proposed ·{" "}
              {summary.failedCount} failed · ${summary.totalEstimatedCostUsd.toFixed(4)} est.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-surface border border-divider rounded-lg p-0.5 text-xs">
            {(["all", "live", "sandbox", "proposed", "failed"] as const).map((opt) => (
              <button
                type="button"
                key={opt}
                onClick={() => setModeFilter(opt)}
                className={cn(
                  "px-2 py-1 rounded-md font-medium transition-colors cursor-pointer capitalize",
                  modeFilter === opt ? "bg-raised text-ink" : "text-ink-muted hover:text-ink"
                )}
              >
                {opt}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadActivity()}
            disabled={loading}
            className="text-ink-muted hover:text-ink p-1.5 rounded-lg hover:bg-raised transition-colors cursor-pointer"
            title="Refresh AI activity"
            aria-label="Refresh AI activity"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} strokeWidth={1.65} />
          </button>

          {logs.length > 0 && (
            <button
              type="button"
              onClick={clearLogs}
              className="text-ink-muted hover:text-state-error-ink p-1.5 rounded-lg hover:bg-state-error/10 transition-colors cursor-pointer"
              title="Clear local session logs"
              aria-label="Clear local session logs"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.65} />
            </button>
          )}
        </div>
      </div>

      {/* Filter Search */}
      <div className="px-5 py-2.5 border-b border-divider bg-surface flex items-center gap-2 select-none">
        <Search className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" strokeWidth={1.65} />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search AI turns, tools, models, or channels"
          className={cn(CONSOLE_INPUT, "bg-transparent border-none text-xs w-full min-h-[28px] py-1")}
        />
      </div>

      {/* Event List */}
      <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2 console-scroll">
        {loading && filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-10 select-none">
            <RefreshCw className="w-5 h-5 text-ink-muted animate-spin mb-2" />
            <p className="text-xs text-ink-muted">Loading workspace AI activity…</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-10 select-none">
            <Clock className="w-6 h-6 text-ink-muted mb-2.5" strokeWidth={1.5} />
            <p className="text-xs font-medium text-ink">No AI activity matches this filter</p>
            <p className="text-xs text-ink-muted mt-1 max-w-[260px]">
              Live receptionist turns, Fleet jobs, and Sandbox tests appear here with provider and tool metadata
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const channelKey = Object.keys(CHANNEL_ICON).find(
              (k) => k.toLowerCase() === item.channel.toLowerCase()
            );
            const ts = Date.parse(item.createdAt);
            const displayTime = Number.isFinite(ts)
              ? new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
              : item.createdAt;

            return (
              <div
                key={item.id}
                className={cn(
                  CONSOLE_SUBCARD,
                  "p-3 flex items-start justify-between gap-3 text-xs leading-relaxed"
                )}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-md bg-raised border border-divider flex items-center justify-center text-ink-secondary flex-shrink-0 mt-0.5">
                    {(channelKey && CHANNEL_ICON[channelKey]) || CHANNEL_ICON.System}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <span className="font-medium text-ink">{item.agentName}</span>
                      <span className={getModeBadgeClass(item.executionMode)}>
                        {getModeLabel(item.executionMode)}
                      </span>
                      <span className={CONSOLE_BADGE_MUTED}>{item.channel}</span>
                      {item.requiresHandoff && (
                        <span className={CONSOLE_BADGE_WARN}>Handoff</span>
                      )}
                    </div>
                    <p className="text-ink-secondary break-words">{item.summary}</p>
                    <div className="flex items-center flex-wrap gap-2 text-[11px] text-ink-muted mt-1 tabular-nums">
                      <span>{item.provider} · {item.model}</span>
                      {item.latencyMs > 0 && <span>{item.latencyMs}ms</span>}
                      {item.ragChunksCount > 0 && <span>{item.ragChunksCount} KB chunks</span>}
                      {item.toolNamesUsed.length > 0 && (
                        <span>Tools: {item.toolNamesUsed.join(", ")}</span>
                      )}
                      {item.estimatedCostUsd > 0 && (
                        <span>${item.estimatedCostUsd.toFixed(4)}</span>
                      )}
                    </div>
                  </div>
                </div>

                <span className="text-[11px] text-ink-muted flex-shrink-0 font-mono tabular-nums mt-0.5">
                  {displayTime}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Activity, AlertTriangle, ArrowDown, ArrowRight, ArrowUp, Building2, CheckCircle2, CreditCard, LayoutGrid, RefreshCw, RotateCcw, Save, Shield, Trash2, Users, Zap } from "lucide-react";
import { CONSOLE_BADGE_DANGER, CONSOLE_BADGE_LIVE, CONSOLE_BADGE_MUTED, CONSOLE_BADGE_WARN, CONSOLE_BTN_PRIMARY, CONSOLE_BTN_SECONDARY, CONSOLE_INPUT, CONSOLE_PANEL } from "@/lib/consoleSurface";
import { cn } from "@/lib/utils";
import { commandFetch, useCommandSession } from "@/components/command/CommandContext";
import { CommandError, CommandPageHeader, CommandUnavailable } from "@/components/command/CommandStates";

interface OverviewData {
  metrics: {
    windowDays: number;
    workspaces: { total: number; active: number | null; suspended: number | null; trial: number };
    customers: { totalUsers: number; payingSubscriptions: number };
    commercial: { mrrUsd: number; arrUsd: number; currency: string };
    fleet: { completedInWindow: number; failedInWindow: number; activeOrPending: number } | null;
    demoLeadsInWindow: number | null;
    openActionItems: number | null;
  } | null;
  metricsNote: string | null;
  revenueTimeSeries: null;
  revenueTimeSeriesReason: string;
  actionQueue: { items: Array<{ id: string; severity: string; title: string; subsystem: string; status: string; deep_link?: string; detected_at: string }>; unavailable: boolean };
  openIncidents: { items: Array<{ id: string; title: string; severity: string; status: string }>; unavailable: boolean };
  recentAudit: { items: Array<{ id: string; action: string; target_type: string; outcome: string; created_at: string }>; unavailable: boolean };
  infrastructure: { items: Array<{ key: string; label: string; status: string; detail: string }>; summary?: Record<string, unknown> } | null;
}

type WidgetId = "kpi_strip" | "action_queue" | "revenue_honesty" | "open_incidents" | "infra_health" | "recent_audit";

interface WidgetConfig {
  id: WidgetId;
  label: string;
  enabled: boolean;
  span: "full" | "half";
}

interface SavedViewRow {
  id: string;
  name: string;
  filter_state: { widgets?: WidgetConfig[]; range?: "7d" | "30d" | "90d" };
}

const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: "kpi_strip", label: "Authoritative KPI Strip", enabled: true, span: "full" },
  { id: "action_queue", label: "Prioritized Action Queue", enabled: true, span: "half" },
  { id: "revenue_honesty", label: "Revenue Trend Series", enabled: true, span: "half" },
  { id: "open_incidents", label: "Open Incidents", enabled: true, span: "half" },
  { id: "infra_health", label: "Platform Infrastructure Health", enabled: true, span: "half" },
  { id: "recent_audit", label: "Recent Platform Audit", enabled: true, span: "half" },
];

export default function GlobalCommandCenterPage() {
  const session = useCommandSession();
  const [range, setRange] = useState<"7d" | "30d" | "90d">("30d");
  const [data, setData] = useState<OverviewData | null>(null);
  const [freshness, setFreshness] = useState<"realtime" | "cached_30s" | "aggregated_hourly" | "unavailable">("realtime");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<{ message: string; correlationId?: string } | null>(null);
  const [customizing, setCustomizing] = useState(false);
  const [widgets, setWidgets] = useState<WidgetConfig[]>(DEFAULT_WIDGETS);
  const [savedViews, setSavedViews] = useState<SavedViewRow[]>([]);
  const [viewName, setViewName] = useState("");
  const [viewMsg, setViewMsg] = useState<string | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const loadViews = useCallback(async () => {
    const r = await commandFetch<{ views: SavedViewRow[] }>("/api/command/views?surface=overview_widgets");
    if (r.ok && Array.isArray(r.data?.views)) setSavedViews(r.data.views);
  }, []);

  useEffect(() => {
    void loadViews();
  }, [loadViews]);

  const moveWidget = (idx: number, dir: -1 | 1) => {
    const next = [...widgets];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setWidgets(next);
  };

  const toggleWidget = (id: WidgetId) => {
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w)));
  };

  const toggleSpan = (id: WidgetId) => {
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, span: w.span === "full" ? "half" : "full" } : w)));
  };

  const saveCurrentView = async () => {
    const clean = viewName.trim();
    if (!clean) return;
    setViewMsg(null);
    const r = await commandFetch<{ view: SavedViewRow }>("/api/command/views", {
      method: "POST",
      body: JSON.stringify({ surface: "overview_widgets", name: clean, filterState: { widgets, range } }),
    });
    if (!r.ok) setViewMsg(r.error?.message || "Could not save view.");
    else {
      setViewName("");
      setViewMsg(`Saved view "${clean}".`);
      void loadViews();
    }
  };

  const deleteSavedView = async (id: string) => {
    await commandFetch(`/api/command/views?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    void loadViews();
  };

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const res = await commandFetch<OverviewData>(`/api/command/overview?range=${range}`);
    setLoading(false);
    if (!res.ok || !res.data) {
      setErr({ message: res.error?.message || "Failed to load Global Command Center.", correlationId: res.meta?.correlationId });
      return;
    }
    setData(res.data);
    setFreshness((res.meta?.freshness as typeof freshness) || "realtime");
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  const acknowledgeAction = async (id: string) => {
    await commandFetch("/api/command/actions", {
      method: "PATCH",
      body: JSON.stringify({ id, status: "acknowledged" }),
    });
    void load();
  };

  const m = data?.metrics;

  return (
    <div className="space-y-6">
      <CommandPageHeader
        division="Division 01 · Global Command Center"
        title="Unified Operational Headquarters"
        description="Real-time authoritative visibility across StarX Flow infrastructure, revenue, customers, AI Fleet, security, and prioritized actions. Unavailable telemetry is never fabricated as zero."
        freshness={loading ? undefined : freshness}
        actions={
          <div className="flex items-center gap-2">
            {(["7d", "30d", "90d"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg text-xs font-[family-name:var(--font-sx-mono)] border cursor-pointer",
                  range === r
                    ? "bg-selected-surface border-selected/30 text-ink"
                    : "bg-surface border-divider text-ink-secondary hover:text-ink"
                )}
              >
                {r}
              </button>
            ))}
            <button type="button" onClick={() => setCustomizing((v) => !v)} className={CONSOLE_BTN_SECONDARY}>
              <LayoutGrid className="w-3.5 h-3.5" />
              {customizing ? "Done" : "Widgets"}
            </button>
            <button type="button" onClick={() => void load()} className={CONSOLE_BTN_SECONDARY}>
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              Refresh
            </button>
          </div>
        }
      />

      {customizing && (
        <div className={cn(CONSOLE_PANEL, "space-y-3 text-xs")} aria-label="Dashboard widget editor">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">Customize Widgets &amp; Saved Views</h2>
              <p className="text-[11px] text-ink-muted">Drag or use arrow buttons to reorder, toggle visibility/width, and persist per operator.</p>
            </div>
            <button type="button" onClick={() => setWidgets(DEFAULT_WIDGETS)} className={CONSOLE_BTN_SECONDARY}>
              <RotateCcw className="w-3 h-3" /> Restore defaults
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {widgets.map((w, idx) => (
              <div
                key={w.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx === null || dragIdx === idx) return;
                  const next = [...widgets];
                  const [moved] = next.splice(dragIdx, 1);
                  next.splice(idx, 0, moved);
                  setWidgets(next);
                  setDragIdx(null);
                }}
                className="flex items-center justify-between gap-2 rounded-lg border border-divider bg-surface px-3 py-2 cursor-move"
              >
                <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                  <input type="checkbox" checked={w.enabled} onChange={() => toggleWidget(w.id)} />
                  <span className="text-ink truncate">{w.label}</span>
                </label>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => toggleSpan(w.id)} className={CONSOLE_BADGE_MUTED}>
                    {w.span === "full" ? "Full" : "Half"}
                  </button>
                  <button type="button" aria-label={`Move ${w.label} up`} onClick={() => moveWidget(idx, -1)} className="p-1 rounded hover:bg-raised text-ink-muted hover:text-ink cursor-pointer">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" aria-label={`Move ${w.label} down`} onClick={() => moveWidget(idx, 1)} className="p-1 rounded hover:bg-raised text-ink-muted hover:text-ink cursor-pointer">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-divider">
            <input value={viewName} onChange={(e) => setViewName(e.target.value)} placeholder="Save layout as view..." className={cn(CONSOLE_INPUT, "px-3 py-1.5 text-xs flex-1 min-w-[180px]")} />
            <button type="button" onClick={() => void saveCurrentView()} className={CONSOLE_BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" /> Save view
            </button>
          </div>
          {viewMsg && <p className="text-[11px] text-selected">{viewMsg}</p>}
          {savedViews.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {savedViews.map((sv) => (
                <div key={sv.id} className="inline-flex items-center gap-1 rounded-md border border-divider bg-canvas-alt px-2 py-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      if (Array.isArray(sv.filter_state?.widgets)) setWidgets(sv.filter_state.widgets);
                      if (sv.filter_state?.range) setRange(sv.filter_state.range);
                    }}
                    className="text-ink hover:text-selected cursor-pointer"
                  >
                    {sv.name}
                  </button>
                  <button type="button" aria-label={`Delete view ${sv.name}`} onClick={() => void deleteSavedView(sv.id)} className="text-ink-muted hover:text-state-error cursor-pointer">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {err && <CommandError message={err.message} correlationId={err.correlationId} onRetry={() => void load()} />}
      {data?.metricsNote && (
        <p className="text-[11px] font-[family-name:var(--font-sx-mono)] text-state-warning-ink">{data.metricsNote}</p>
      )}

      {/* Respects user widget order, visibility, and span */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {widgets
          .filter((w) => w.enabled)
          .map((w) => {
            const spanCls = w.span === "full" ? "lg:col-span-2" : "lg:col-span-1";
            if (w.id === "kpi_strip") {
              return (
                <div key={w.id} className={cn(spanCls, "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5")}>
                  <KpiCard
                    label="MRR (USD Active)"
                    value={m ? `$${m.commercial.mrrUsd.toLocaleString("en-US", { minimumFractionDigits: 2 })}` : "—"}
                    sub={m ? `ARR $${m.commercial.arrUsd.toLocaleString("en-US", { minimumFractionDigits: 0 })} · Single Platform $19` : "Unavailable"}
                    icon={CreditCard}
                  />
                  <KpiCard
                    label="Workspaces / Paying"
                    value={m ? `${m.workspaces.total} / ${m.customers.payingSubscriptions}` : "—"}
                    sub={m ? `Trial: ${m.workspaces.trial} · Suspended: ${m.workspaces.suspended ?? "—"}` : "Unavailable"}
                    icon={Building2}
                  />
                  <KpiCard
                    label="Registered Identities"
                    value={m ? String(m.customers.totalUsers) : "—"}
                    sub={m ? `Demo leads (${range}): ${m.demoLeadsInWindow ?? "Unavailable"}` : "Unavailable"}
                    icon={Users}
                  />
                  <KpiCard
                    label="Fleet / Action Queue"
                    value={m?.fleet ? `${m.fleet.completedInWindow} ok / ${m.fleet.failedInWindow} fail` : "—"}
                    sub={m ? `Open actions: ${m.openActionItems ?? "—"} · Pending jobs: ${m.fleet?.activeOrPending ?? "—"}` : "Unavailable"}
                    icon={Zap}
                  />
                </div>
              );
            }
            if (w.id === "action_queue") {
              return (
                <div key={w.id} className={cn(CONSOLE_PANEL, spanCls, "space-y-3")}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Prioritized Action Queue</h2>
            <span className="text-[11px] font-[family-name:var(--font-sx-mono)] text-ink-muted tabular-nums">
              {data?.actionQueue.items.length ?? 0} active
            </span>
          </div>
          {data?.actionQueue.unavailable ? (
            <CommandUnavailable
              title="Attention queue pending migration"
              reason="Apply migration 20261220020000_starx_command_v2_shell_and_ops.sql to persist deduplicated alerts, assignments, and escalations."
            />
          ) : (data?.actionQueue.items.length ?? 0) === 0 ? (
            <div className="rounded-lg border border-divider bg-canvas-alt p-6 text-center">
              <CheckCircle2 className="w-5 h-5 text-selected mx-auto mb-1.5" />
              <p className="text-xs font-medium text-ink">All clear — zero open operational actions</p>
            </div>
          ) : (
            <div className="divide-y divide-divider">
              {data?.actionQueue.items.map((item) => (
                <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={
                          item.severity === "critical"
                            ? CONSOLE_BADGE_DANGER
                            : item.severity === "warning"
                            ? CONSOLE_BADGE_WARN
                            : CONSOLE_BADGE_MUTED
                        }
                      >
                        {item.severity}
                      </span>
                      <span className="text-xs font-medium text-ink">{item.title}</span>
                    </div>
                    <p className="text-[11px] text-ink-muted mt-0.5 font-[family-name:var(--font-sx-mono)]">
                      {item.subsystem} · {item.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.status === "open" && session.hasPermission("actions.update") && (
                      <button
                        type="button"
                        onClick={() => void acknowledgeAction(item.id)}
                        className="text-[11px] px-2 py-1 rounded-md border border-divider hover:bg-raised text-ink-secondary hover:text-ink cursor-pointer"
                      >
                        Ack
                      </button>
                    )}
                    {item.deep_link && (
                      <Link href={item.deep_link} className="text-[11px] text-selected hover:underline">
                        Open
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
                </div>
              );
            }
            if (w.id === "revenue_honesty") {
              return (
                <div key={w.id} className={cn(CONSOLE_PANEL, spanCls, "space-y-2.5")}>
                  <h2 className="text-sm font-semibold text-ink">Revenue Trend Series</h2>
                  <CommandUnavailable
                    title="No simulated curves"
                    reason={
                      data?.revenueTimeSeriesReason ||
                      "Fake placeholder curves from legacy AdminCharts.tsx have been removed. Historical series connects after Phase 4 invoice ledger backfill."
                    }
                  />
                </div>
              );
            }
            if (w.id === "open_incidents") {
              return (
                <div key={w.id} className={cn(CONSOLE_PANEL, spanCls, "space-y-2.5")}>
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-ink">Open Incidents</h2>
                    <Link href="/command/infrastructure" className="text-[11px] text-selected hover:underline">
                      View Div 08
                    </Link>
                  </div>
                  {data?.openIncidents.unavailable ? (
                    <p className="text-xs text-ink-muted">Incident ledger pending Phase 6 migration.</p>
                  ) : (data?.openIncidents.items.length ?? 0) === 0 ? (
                    <p className="text-xs text-ink-secondary flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-selected" /> Zero active incidents
                    </p>
                  ) : (
                    data?.openIncidents.items.map((inc) => (
                      <div key={inc.id} className="text-xs flex items-center justify-between gap-2 py-1">
                        <span className="text-ink truncate flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-state-warning-ink shrink-0" />
                          {inc.title}
                        </span>
                        <span className={CONSOLE_BADGE_WARN}>{inc.severity}</span>
                      </div>
                    ))
                  )}
                </div>
              );
            }
            if (w.id === "infra_health") {
              return (
                <div key={w.id} className={cn(CONSOLE_PANEL, spanCls, "space-y-3")}>
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-ink">Platform Infrastructure Health</h2>
                    <Link href="/command/integrations" className="text-[11px] text-selected hover:underline">
                      Div 09 Details
                    </Link>
                  </div>
                  {!data?.infrastructure ? (
                    <CommandUnavailable title="Health check unavailable" reason="Could not read live platform infrastructure diagnostics." />
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {data.infrastructure.items.map((item) => (
                        <div key={item.key} className="rounded-lg border border-divider bg-canvas-alt p-2.5 flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-ink min-w-0 truncate" title={item.label}>
                              {item.label}
                            </span>
                            <span
                              className={cn(
                                "shrink-0",
                                item.status === "connected" || item.status === "verified" || item.status === "configured"
                                  ? CONSOLE_BADGE_LIVE
                                  : item.status === "awaiting_approval" || item.status === "pending_external_approval" || item.status === "degraded"
                                  ? CONSOLE_BADGE_WARN
                                  : CONSOLE_BADGE_MUTED
                              )}
                            >
                              {item.status === "pending_external_approval" ? "Pending" : item.status.replace(/_/g, " ")}
                            </span>
                          </div>
                          <p className="text-[10px] text-ink-muted mt-1 line-clamp-1">{item.detail}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            }
            return (
              <div key={w.id} className={cn(CONSOLE_PANEL, spanCls, "space-y-3")}>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-selected" /> Recent Platform Audit
                  </h2>
                  <Link href="/command/security" className="text-[11px] text-selected hover:underline">
                    Explorer <ArrowRight className="w-3 h-3 inline" />
                  </Link>
                </div>
                {data?.recentAudit.unavailable ? (
                  <CommandUnavailable title="Platform audit table pending" reason="Apply Phase 1 migration to enable immutable platform_audit_logs." />
                ) : (data?.recentAudit.items.length ?? 0) === 0 ? (
                  <p className="text-xs text-ink-muted py-4 text-center">No platform audit entries recorded yet.</p>
                ) : (
                  <div className="divide-y divide-divider">
                    {data?.recentAudit.items.map((a) => (
                      <div key={a.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="font-[family-name:var(--font-sx-mono)] text-ink truncate">{a.action}</span>
                        <span className={a.outcome === "denied" || a.outcome === "failed" ? CONSOLE_BADGE_DANGER : CONSOLE_BADGE_MUTED}>
                          {a.outcome}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className={cn(CONSOLE_PANEL, "space-y-2")}>
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-ink-secondary">{label}</span>
        <Icon className="w-4 h-4 text-selected" />
      </div>
      <p className="text-xl font-semibold text-ink tabular-nums font-[family-name:var(--font-sx-mono)] tracking-tight">
        {value}
      </p>
      <p className="text-[11px] text-ink-muted truncate">{sub}</p>
    </div>
  );
}

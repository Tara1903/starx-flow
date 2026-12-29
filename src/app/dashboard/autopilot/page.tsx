"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Sparkles,
  ArrowLeft,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Play,
  Pause,
  Calculator,
  Target,
  Activity,
  Bot,
  Layers,
  TrendingUp,
  Database,
  Settings,
  MessageSquare,
  RefreshCw,
  Trash2,
  Bell,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ClassCStepUpModal, type StepUpApprovalTarget } from "@/components/autopilot/ClassCStepUpModal";
import { AUTONOMY_LEVEL_META, type AutonomyLevel } from "@/lib/autopilot/types";
import {
  CUSTOMER_OBJECTIVE_TEMPLATES,
  INDUSTRY_INTELLIGENCE_TEMPLATES,
  INTERNAL_AI_ROLE_TEMPLATES,
} from "@/lib/autopilot/rolesAndIndustries";

type TabId =
  | "today"
  | "conversations"
  | "objectives"
  | "proactive"
  | "approvals"
  | "executions"
  | "quotes"
  | "roles"
  | "workflows"
  | "impact"
  | "memory"
  | "settings";

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "today", label: "Today", icon: Sparkles },
  { id: "conversations", label: "Conversations", icon: MessageSquare },
  { id: "objectives", label: "Objectives", icon: Target },
  { id: "proactive", label: "Proactive", icon: Activity },
  { id: "approvals", label: "Approvals", icon: AlertTriangle },
  { id: "executions", label: "Executions", icon: Play },
  { id: "quotes", label: "Quotes & Waitlist", icon: Calculator },
  { id: "roles", label: "AI Roles & Industries", icon: Bot },
  { id: "workflows", label: "Workflow Drafts", icon: Layers },
  { id: "impact", label: "Impact Center", icon: TrendingUp },
  { id: "memory", label: "Memory", icon: Database },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function CustomerAutopilotPage() {
  const [tab, setTab] = useState<TabId>("today");
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [health, setHealth] = useState<any>(null);
  const [capabilities, setCapabilities] = useState<any[]>([]);
  const [conversations, setConversations] = useState<any[]>([]);
  const [selectedConv, setSelectedConv] = useState<{ conv: any; messages: any[] } | null>(null);
  const [objectives, setObjectives] = useState<any[]>([]);
  const [selectedObj, setSelectedObj] = useState<{ objective: any; observations: any[] } | null>(null);
  const [detections, setDetections] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [stepUpTarget, setStepUpTarget] = useState<StepUpApprovalTarget | null>(null);
  const [executions, setExecutions] = useState<any[]>([]);
  const [selectedExec, setSelectedExec] = useState<{ execution: any; events: any[] } | null>(null);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [waitlist, setWaitlist] = useState<any[]>([]);
  const [impact, setImpact] = useState<any>(null);
  const [memories, setMemories] = useState<any[]>([]);
  const [configuredRoles, setConfiguredRoles] = useState<any[]>([]);
  const [policyData, setPolicyData] = useState<any>(null);

  // Forms
  const [customObjName, setCustomObjName] = useState("");
  const [customObjGoal, setCustomObjGoal] = useState("");
  const [customObjTarget, setCustomObjTarget] = useState(0);

  const [quoteTitle, setQuoteTitle] = useState("");
  const [quoteCustomer, setQuoteCustomer] = useState("");
  const [quoteItemDesc, setQuoteItemDesc] = useState("Standard Service Package");
  const [quoteQty, setQuoteQty] = useState(1);
  const [quoteUnitUsd, setQuoteUnitUsd] = useState(150);
  const [quoteDiscount, setQuoteDiscount] = useState(0);
  const [quoteTax, setQuoteTax] = useState(10);

  const [waitlistName, setWaitlistName] = useState("");
  const [waitlistService, setWaitlistService] = useState("");
  const [waitlistConsent, setWaitlistConsent] = useState(true);
  const [waitlistMatches, setWaitlistMatches] = useState<any[] | null>(null);

  const [memKey, setMemKey] = useState("");
  const [memContent, setMemContent] = useState("");

  const [selectedLevel, setSelectedLevel] = useState<AutonomyLevel>(2);
  const [emergencyPaused, setEmergencyPaused] = useState(false);
  const [financialLimitUsd, setFinancialLimitUsd] = useState("");
  const [budgetCreditsMonthly, setBudgetCreditsMonthly] = useState("500");
  const [retryLimit, setRetryLimit] = useState(3);
  const [hoursEnabled, setHoursEnabled] = useState(false);
  const [hoursStart, setHoursStart] = useState(9);
  const [hoursEnd, setHoursEnd] = useState(18);
  const [explicitOptIn, setExplicitOptIn] = useState(false);

  const [wfName, setWfName] = useState("");
  const [wfTrigger, setWfTrigger] = useState<"inquiry_received" | "quote_requested" | "appointment_cancelled" | "lead_stale" | "manual">("lead_stale");

  const loadGenRef = React.useRef(0);
  const loadAbortRef = React.useRef<AbortController | null>(null);

  const loadAll = useCallback(async () => {
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    const myGen = ++loadGenRef.current;

    setLoading(true);
    setError(null);
    try {
      const hRes = await fetch("/api/autopilot/health", { credentials: "include", signal: controller.signal });
      if (myGen !== loadGenRef.current || controller.signal.aborted) return;
      if (hRes.status === 401) {
        setAuthRequired(true);
        setLoading(false);
        return;
      }
      setAuthRequired(false);
      const getJson = (url: string) =>
        fetch(url, { credentials: "include", signal: controller.signal }).then((r) => r.json()).catch(() => null);
      const [h, caps, convs, objs, dets, notifs, apps, execs, qs, wl, imp, mems, roles, pols] = await Promise.all([
        hRes.json().catch(() => null),
        getJson("/api/autopilot/capabilities"),
        getJson("/api/autopilot/conversations"),
        getJson("/api/autopilot/objectives"),
        getJson("/api/autopilot/proactive"),
        getJson("/api/autopilot/notifications"),
        getJson("/api/autopilot/approvals"),
        getJson("/api/autopilot/executions"),
        getJson("/api/autopilot/quotations"),
        getJson("/api/autopilot/waitlist"),
        getJson("/api/autopilot/impact"),
        getJson("/api/autopilot/memory"),
        getJson("/api/autopilot/roles"),
        getJson("/api/autopilot/policies"),
      ]);
      if (myGen !== loadGenRef.current || controller.signal.aborted) return;
      setHealth(h?.data ?? null);
      setCapabilities(caps?.data?.capabilities ?? []);
      setConversations(convs?.data?.conversations ?? []);
      setObjectives(objs?.data?.objectives ?? []);
      setDetections(dets?.data?.detections ?? []);
      setNotifications(notifs?.data?.notifications ?? []);
      setApprovals(apps?.data?.approvals ?? []);
      setExecutions(execs?.data?.executions ?? []);
      setQuotations(qs?.data?.quotations ?? []);
      setWaitlist(wl?.data?.entries ?? []);
      setImpact(imp?.data ?? null);
      setMemories(mems?.data?.memories ?? []);
      setConfiguredRoles(roles?.data?.configuredProfiles ?? []);
      setPolicyData(pols?.data ?? null);
      if (pols?.data?.effective?.effectiveMaxLevel) {
        setSelectedLevel(pols.data.effective.effectiveMaxLevel as AutonomyLevel);
        setEmergencyPaused(Boolean(pols.data.effective.emergencyPaused));
      }
      const orgPol = (pols?.data?.policies || []).find((p: any) => p.scope_level === "organization");
      if (orgPol) {
        if (orgPol.financial_limit_cents !== null) setFinancialLimitUsd(String(Number(orgPol.financial_limit_cents) / 100));
        if (orgPol.budget_credits_monthly !== null) setBudgetCreditsMonthly(String(orgPol.budget_credits_monthly));
        if (typeof orgPol.retry_limit === "number") setRetryLimit(orgPol.retry_limit);
        if (orgPol.operating_hours_json) {
          setHoursEnabled(true);
          setHoursStart(Number(orgPol.operating_hours_json.startHour ?? 9));
          setHoursEnd(Number(orgPol.operating_hours_json.endHour ?? 18));
        }
      }
    } catch {
      if (controller.signal.aborted || myGen !== loadGenRef.current) return;
      setError("Failed to load Autopilot data.");
    } finally {
      if (myGen === loadGenRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get("tab") as TabId | null;
    if (requestedTab && TABS.some((t) => t.id === requestedTab)) {
      setTab(requestedTab);
    }
    void loadAll();
    const onWorkspaceChanged = () => {
      setSelectedConv(null);
      setSelectedObj(null);
      setSelectedExec(null);
      setConversations([]);
      setObjectives([]);
      setDetections([]);
      setNotifications([]);
      setApprovals([]);
      setExecutions([]);
      setQuotations([]);
      setWaitlist([]);
      setMemories([]);
      void loadAll();
    };
    window.addEventListener("starx:workspace-changed", onWorkspaceChanged);
    return () => {
      loadAbortRef.current?.abort();
      window.removeEventListener("starx:workspace-changed", onWorkspaceChanged);
    };
  }, [loadAll]);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const handleAction = async (fn: () => Promise<Response>, okLabel: string) => {
    setError(null);
    const res = await fn();
    const json = await res.json().catch(() => null);
    if (!res.ok || json?.ok === false) {
      setError(json?.error || `Action failed (${res.status}).`);
      return null;
    }
    flash(okLabel);
    void loadAll();
    return json;
  };

  // Live deterministic integer-cent preview matching server logic
  const previewSubtotalCents = Math.round(Math.max(0, quoteQty) * Math.round(Math.max(0, quoteUnitUsd) * 100));
  const previewDiscountCents = Math.round(previewSubtotalCents * (Math.min(100, Math.max(0, quoteDiscount)) / 100));
  const previewTaxCents = Math.round(Math.max(0, previewSubtotalCents - previewDiscountCents) * (Math.min(50, Math.max(0, quoteTax)) / 100));
  const previewTotalCents = Math.max(0, previewSubtotalCents - previewDiscountCents) + previewTaxCents;

  if (authRequired) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-surface border border-divider p-7 text-center space-y-4">
          <div className="w-10 h-10 rounded-xl bg-selected-surface border border-selected/25 flex items-center justify-center mx-auto">
            <Sparkles className="w-5 h-5 text-selected" />
          </div>
          <div>
            <h1 className="text-lg font-semibold">StarX Autopilot</h1>
            <p className="text-xs text-ink-secondary mt-1">
              Sign in to access your workspace Autopilot, proactive insights, bound approvals, quotations, and Impact Center.
            </p>
          </div>
          <Link
            href="/login?returnUrl=/dashboard/autopilot"
            className="inline-flex items-center justify-center w-full rounded-lg bg-action hover:bg-action-hover text-on-action text-xs font-medium px-4 py-2.5"
          >
            Sign in to continue
          </Link>
        </div>
      </div>
    );
  }

  const unreadNotifs = notifications.filter((n) => !n.read_at).length;

  return (
    <div className="text-ink flex flex-col">
      <div className="border-b border-divider pb-4 mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-ink px-2 py-1 rounded-md hover:bg-raised shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Dashboard</span>
          </Link>
          <div className="h-4 w-px bg-divider shrink-0" />
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-selected shrink-0" />
            <h1 className="text-sm font-semibold truncate">StarX Autopilot</h1>
            <span className="hidden md:inline text-[10px] font-mono px-2 py-0.5 rounded bg-selected-surface text-selected border border-selected/25 shrink-0">
              Level {health?.effectiveMaxLevel ?? 2}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-divider bg-surface hover:bg-raised text-xs text-ink-secondary hover:text-ink cursor-pointer"
        >
          <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      <div className="flex-1 w-full space-y-5">
        {health?.emergencyPaused && (
          <div className="rounded-xl bg-state-error/10 border border-state-error/30 px-4 py-3 text-xs text-state-error-ink flex items-center gap-2">
            <Pause className="w-4 h-4 shrink-0" />
            <span>Emergency Pause is active. Mutations are blocked while read-only inspection remains available.</span>
          </div>
        )}
        {notice && (
          <div className="rounded-xl bg-selected-surface border border-selected/30 px-4 py-2.5 text-xs text-selected flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-state-error/10 border border-state-error/30 px-4 py-2.5 text-xs text-state-error-ink flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <nav aria-label="Autopilot workspace sections" className="flex flex-wrap gap-1 pb-2 border-b border-divider">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  "inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer",
                  tab === t.id
                    ? "bg-selected-surface text-selected border border-selected/25"
                    : "text-ink-secondary hover:text-ink hover:bg-raised border border-transparent"
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>

        {tab === "today" && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: "Effective Autonomy", value: `Level ${health?.effectiveMaxLevel ?? 2}`, sub: AUTONOMY_LEVEL_META[(health?.effectiveMaxLevel ?? 2) as AutonomyLevel]?.label },
                { label: "Authorized Tools", value: String(capabilities.length), sub: "Filtered by role & scope" },
                { label: "Pending Approvals", value: String(approvals.filter((a) => a.status === "pending").length), sub: "SHA-256 bound single-use" },
                { label: "Open Proactive Items", value: String(detections.filter((d) => d.status === "open").length), sub: `${unreadNotifs} unread alerts` },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-xl bg-surface border border-divider p-4">
                  <p className="text-[11px] text-ink-muted">{kpi.label}</p>
                  <p className="text-xl font-semibold text-ink mt-1 tabular-nums">{kpi.value}</p>
                  <p className="text-[10px] text-ink-secondary mt-1 truncate">{kpi.sub}</p>
                </div>
              ))}
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="w-4 h-4 text-selected" />
                  <span>Unified Tool Gateway &amp; Budget Posture</span>
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {health?.billingNote || "Usage measurement is strictly separated from customer billing (flat 1 credit/turn preserved)."}
                </p>
                <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                  <span className="px-2 py-1 rounded bg-raised border border-divider">
                    NVIDIA: {health?.providers?.nvidia?.healthy ? "healthy" : "degraded"}
                  </span>
                  <span className="px-2 py-1 rounded bg-raised border border-divider">
                    Gemini: {health?.providers?.gemini?.healthy ? "healthy" : "degraded"}
                  </span>
                  <span className="px-2 py-1 rounded bg-raised border border-divider">
                    BG Usage: {health?.budget?.orgUsedCredits ?? 0}/{health?.budget?.orgLimitCredits ?? 500} cr
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Quick Proactive Scan</h2>
                  <button
                    type="button"
                    onClick={() =>
                      void handleAction(
                        () =>
                          fetch("/api/autopilot/proactive", {
                            method: "POST",
                            credentials: "include",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "scan" }),
                          }),
                        "Deterministic workspace scan completed."
                      )
                    }
                    className="rounded-lg bg-action hover:bg-action-hover text-on-action px-3 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    Run Scan Now
                  </button>
                </div>
                <p className="text-xs text-ink-secondary">
                  Checks unanswered inquiries, stale leads, open conflicts, knowledge gaps, failed jobs, overdue tasks, cancellations, and degraded channels without unnecessary AI spend.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Bell className="w-4 h-4 text-selected" />
                  <span>Recent Autopilot Notifications ({unreadNotifs} unread)</span>
                </div>
                {unreadNotifs > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleAction(
                        () =>
                          fetch("/api/autopilot/notifications", {
                            method: "POST",
                            credentials: "include",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ markAll: true }),
                          }),
                        "Notifications marked read."
                      )
                    }
                    className="text-[11px] text-selected hover:underline cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-ink-muted py-3">No alerts or escalations.</p>
              ) : (
                <div className="divide-y divide-divider text-xs">
                  {notifications.slice(0, 8).map((n) => (
                    <div key={n.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className={cn("font-medium", n.read_at ? "text-ink-secondary" : "text-ink")}>{n.title}</p>
                        <p className="text-[11px] text-ink-muted mt-0.5">{n.body}</p>
                      </div>
                      <span className="text-[10px] font-mono text-ink-muted shrink-0">{n.severity}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "conversations" && (
          <div className="grid lg:grid-cols-3 gap-4">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold">Saved Conversations ({conversations.length})</h2>
              {conversations.length === 0 ? (
                <p className="text-xs text-ink-muted py-6">No saved conversations yet. Open the floating Autopilot assistant to begin.</p>
              ) : (
                <div className="space-y-1.5">
                  {conversations.map((c) => (
                    <div key={c.id} className="rounded-lg bg-canvas-alt border border-divider p-2.5 flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch(`/api/autopilot/conversations?id=${c.id}`, { credentials: "include" }).then((x) => x.json()).catch(() => null);
                          if (r?.ok && r.data) setSelectedConv({ conv: r.data.conversation, messages: r.data.messages || [] });
                        }}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <p className="font-medium text-ink truncate">{c.title}</p>
                        <p className="text-[10px] text-ink-muted">{new Date(c.last_message_at).toLocaleString()}</p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Archive ${c.title}`}
                        onClick={() =>
                          void handleAction(
                            () => fetch(`/api/autopilot/conversations?id=${c.id}`, { method: "DELETE", credentials: "include" }),
                            "Conversation archived."
                          )
                        }
                        className="p-1 text-ink-muted hover:text-state-error-ink cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="lg:col-span-2 rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold">{selectedConv ? selectedConv.conv.title : "Conversation Thread"}</h2>
              {!selectedConv ? (
                <p className="text-xs text-ink-muted py-6">Select a conversation on the left to inspect persisted messages, structured cards, and citations.</p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {selectedConv.messages.map((m) => (
                    <div key={m.id} className={cn("rounded-lg p-3 border", m.role === "user" ? "bg-selected-surface border-selected/25" : "bg-canvas-alt border-divider")}>
                      <p className="text-[10px] font-mono uppercase text-ink-muted mb-1">
                        {m.role} {m.streaming_mode ? `· ${m.streaming_mode}` : ""}
                      </p>
                      <p className="whitespace-pre-wrap text-ink">{m.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "objectives" && (
          <div className="space-y-4">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold">Create Custom Objective</h2>
              <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
                <input value={customObjName} onChange={(e) => setCustomObjName(e.target.value)} placeholder="Objective name" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input value={customObjGoal} onChange={(e) => setCustomObjGoal(e.target.value)} placeholder="Natural-language goal" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input type="number" value={customObjTarget} onChange={(e) => setCustomObjTarget(Number(e.target.value))} placeholder="Target value" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
              </div>
              <button
                type="button"
                onClick={() =>
                  void handleAction(
                    () =>
                      fetch("/api/autopilot/objectives", {
                        method: "POST",
                        credentials: "include",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          name: customObjName || "Custom SLA Target",
                          naturalGoal: customObjGoal || "Keep unanswered inquiries at zero.",
                          metricKey: "unanswered_inquiries",
                          targetValue: customObjTarget,
                        }),
                      }),
                    "Custom objective created."
                  )
                }
                className="rounded-lg bg-action hover:bg-action-hover text-on-action px-3.5 py-1.5 text-xs font-medium cursor-pointer"
              >
                Create Objective
              </button>
            </div>

            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold">Active Objectives ({objectives.length})</h2>
              {objectives.length === 0 ? (
                <p className="text-xs text-ink-muted">No active objectives yet. Create one above or activate any of the 15 templates below.</p>
              ) : (
                <div className="grid md:grid-cols-2 gap-3">
                  {objectives.map((o) => (
                    <div key={o.id} className="rounded-lg bg-canvas-alt border border-divider p-3.5 text-xs space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-ink truncate">{o.name}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-raised border border-divider">{o.status}</span>
                      </div>
                      <p className="text-ink-secondary">{o.natural_goal}</p>
                      <p className="text-[10px] text-ink-muted tabular-nums">Target: {o.target_value} {o.unit} · Current: {o.current_value ?? "—"} · Budget: {o.credits_used}/{o.budget_credits} cr</p>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await fetch(`/api/autopilot/objectives?id=${o.id}`, { credentials: "include" }).then((x) => x.json()).catch(() => null);
                            if (r?.ok && r.data) setSelectedObj(r.data);
                          }}
                          className="px-2 py-1 rounded bg-raised border border-divider text-[11px] cursor-pointer"
                        >
                          Observations
                        </button>
                        {o.status !== "paused" ? (
                          <button type="button" onClick={() => void handleAction(() => fetch("/api/autopilot/objectives", { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: o.id, status: "paused" }) }), "Objective paused.")} className="px-2 py-1 rounded bg-raised border border-divider text-[11px] cursor-pointer">Pause</button>
                        ) : (
                          <button type="button" onClick={() => void handleAction(() => fetch("/api/autopilot/objectives", { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: o.id, status: "active" }) }), "Objective resumed.")} className="px-2 py-1 rounded bg-selected-surface text-selected text-[11px] cursor-pointer">Resume</button>
                        )}
                        <button type="button" onClick={() => void handleAction(() => fetch("/api/autopilot/objectives", { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: o.id, status: "cancelled" }) }), "Objective cancelled.")} className="px-2 py-1 rounded bg-state-error/15 text-state-error-ink text-[11px] cursor-pointer">Cancel</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {selectedObj && (
                <div className="rounded-lg bg-canvas-alt border border-selected/25 p-3.5 text-xs space-y-1.5">
                  <p className="font-semibold text-ink">Observations: {selectedObj.objective.name}</p>
                  {selectedObj.observations.length === 0 ? (
                    <p className="text-ink-muted">No scheduled observations recorded yet.</p>
                  ) : (
                    selectedObj.observations.map((obs) => (
                      <p key={obs.id} className="font-mono text-[10px] text-ink-secondary">
                        {new Date(obs.observed_at).toLocaleString()} · value={obs.observed_value ?? "null"} · completeness={obs.data_completeness} · {obs.status_snapshot}
                      </p>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold">15 Customer Objective Templates</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {CUSTOMER_OBJECTIVE_TEMPLATES.map((tpl) => (
                  <div key={tpl.key} className="rounded-lg bg-canvas-alt border border-divider p-3.5 flex flex-col gap-2 text-xs">
                    <p className="font-medium text-ink">{tpl.name}</p>
                    <p className="text-[11px] text-ink-secondary flex-1">{tpl.naturalGoal}</p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] font-mono text-ink-muted">Rec. L{tpl.recommendedAutonomy}</span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleAction(
                            () =>
                              fetch("/api/autopilot/objectives", {
                                method: "POST",
                                credentials: "include",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ templateKey: tpl.key }),
                              }),
                            `Activated objective template: ${tpl.name}`
                          )
                        }
                        className="px-2.5 py-1 rounded-md bg-action hover:bg-action-hover text-on-action text-[11px] font-medium cursor-pointer"
                      >
                        Activate
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "proactive" && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Proactive Detections ({detections.length})</h2>
              <button
                type="button"
                onClick={() =>
                  void handleAction(
                    () =>
                      fetch("/api/autopilot/proactive", {
                        method: "POST",
                        credentials: "include",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "scan" }),
                      }),
                    "Proactive scan complete."
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-action hover:bg-action-hover text-on-action text-xs font-medium cursor-pointer"
              >
                Scan Workspace
              </button>
            </div>
            {detections.length === 0 ? (
              <p className="text-xs text-ink-muted py-6">No anomalies currently detected.</p>
            ) : (
              <div className="space-y-2">
                {detections.map((d) => (
                  <div key={d.id} className="rounded-lg bg-canvas-alt border border-divider p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="font-medium text-ink">{d.title}</p>
                      <p className="text-[11px] text-ink-secondary">{d.recommended_action_summary}</p>
                      <p className="text-[10px] font-mono text-ink-muted">{d.severity} · seen {d.occurrence_count}× · {d.status}</p>
                    </div>
                    {d.status === "open" && (
                      <div className="flex gap-1.5 shrink-0">
                        <button type="button" onClick={() => void handleAction(() => fetch("/api/autopilot/proactive", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "resolve", detectionId: d.id }) }), "Marked resolved.")} className="px-2.5 py-1 rounded-md bg-selected-surface text-selected text-[11px] cursor-pointer">Resolve</button>
                        <button type="button" onClick={() => void handleAction(() => fetch("/api/autopilot/proactive", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "suppress", detectionId: d.id }) }), "Suppressed.")} className="px-2.5 py-1 rounded-md bg-raised border border-divider text-ink-secondary text-[11px] cursor-pointer">Suppress</button>
                        <button type="button" onClick={() => void handleAction(() => fetch("/api/autopilot/proactive", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "dismiss", detectionId: d.id }) }), "Dismissed.")} className="px-2.5 py-1 rounded-md bg-raised border border-divider text-ink-muted text-[11px] cursor-pointer">Dismiss</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "approvals" && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
            <h2 className="text-sm font-semibold">Bound Approval Queue ({approvals.length})</h2>
            <p className="text-xs text-ink-secondary">Every approval is cryptographically bound to capability, resource scope, SHA-256 input digest, plan version, policy version, expiration, and single-use consumption.</p>
            {approvals.length === 0 ? (
              <p className="text-xs text-ink-muted py-6">No approval requests in queue.</p>
            ) : (
              <div className="space-y-2">
                {approvals.map((a) => (
                  <div key={a.id} className="rounded-lg bg-canvas-alt border border-divider p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="font-medium text-ink truncate">{a.capability_id}</p>
                      <p className="text-[11px] text-ink-secondary">{a.reason}</p>
                      <p className="text-[10px] font-mono text-ink-muted truncate">
                        {a.status} · digest {String(a.input_digest || "").slice(0, 12)}… · plan v{a.plan_version} · pol v{a.policy_version} · exp {a.expires_at ? new Date(a.expires_at).toLocaleDateString() : "—"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      {a.status === "pending" && String(a.risk_class || "").toLowerCase() === "class_d_prohibited" && (
                        <span className="px-2.5 py-1 rounded-md bg-state-error/15 text-state-error-ink text-[11px] font-medium">Prohibited (Class D)</span>
                      )}
                      {a.status === "pending" && String(a.risk_class || "").toLowerCase() !== "class_d_prohibited" && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const rc = String(a.risk_class || "").toLowerCase();
                              if (rc === "class_c_approval" || rc === "high" || rc === "critical") {
                                setStepUpTarget({ id: a.id, capability_id: a.capability_id, risk_class: a.risk_class, input_digest: a.input_digest, reason: a.reason });
                                return;
                              }
                              void (async () => {
                                setError(null);
                                const res = await fetch("/api/autopilot/approvals", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approvalId: a.id, decision: "approve" }) });
                                if (res.status === 428) {
                                  setStepUpTarget({ id: a.id, capability_id: a.capability_id, risk_class: a.risk_class, input_digest: a.input_digest, reason: a.reason });
                                  return;
                                }
                                const json = await res.json().catch(() => null);
                                if (!res.ok || json?.ok === false) {
                                  setError(json?.error || `Action failed (${res.status}).`);
                                  return;
                                }
                                flash("Approval granted (single-use).");
                                void loadAll();
                              })();
                            }}
                            className="px-2.5 py-1 rounded-md bg-action text-on-action text-[11px] font-medium cursor-pointer"
                          >
                            {["class_c_approval", "high", "critical"].includes(String(a.risk_class || "").toLowerCase()) ? "Verify & Approve" : "Approve"}
                          </button>
                          <button type="button" onClick={() => void handleAction(() => fetch("/api/autopilot/approvals", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approvalId: a.id, decision: "request_changes" }) }), "Changes requested.")} className="px-2.5 py-1 rounded-md bg-raised border border-divider text-[11px] cursor-pointer">Changes</button>
                          <button type="button" onClick={() => void handleAction(() => fetch("/api/autopilot/approvals", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approvalId: a.id, decision: "reject" }) }), "Approval rejected.")} className="px-2.5 py-1 rounded-md bg-state-error/15 text-state-error-ink text-[11px] cursor-pointer">Reject</button>
                        </>
                      )}
                      {a.status === "approved" && (
                        <button type="button" onClick={() => void handleAction(() => fetch("/api/autopilot/approvals", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approvalId: a.id, decision: "revoke" }) }), "Approval revoked.")} className="px-2.5 py-1 rounded-md bg-state-error/15 text-state-error-ink text-[11px] cursor-pointer">Revoke</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "executions" && (
          <div className="space-y-4">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold">Durable Execution History ({executions.length})</h2>
              {executions.length === 0 ? (
                <p className="text-xs text-ink-muted py-6">No durable mutating executions recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-divider text-ink-muted">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Capability</th>
                        <th className="py-2 pr-3 font-medium">State</th>
                        <th className="py-2 pr-3 font-medium">Risk</th>
                        <th className="py-2 pr-3 font-medium">Verified</th>
                        <th className="py-2 font-medium">Timeline</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-divider">
                      {executions.map((e) => (
                        <tr key={e.id}>
                          <td className="py-2 pr-3 font-mono text-[11px]">{e.capability_id}</td>
                          <td className="py-2 pr-3">{e.state}</td>
                          <td className="py-2 pr-3 text-ink-secondary">{e.risk_class}</td>
                          <td className="py-2 pr-3">{e.verification_json?.verified ? "Yes" : "No"}</td>
                          <td className="py-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const r = await fetch(`/api/autopilot/executions?id=${e.id}`, { credentials: "include" }).then((x) => x.json()).catch(() => null);
                                if (r?.ok && r.data) setSelectedExec(r.data);
                              }}
                              className="text-selected hover:underline text-[11px] cursor-pointer"
                            >
                              View events
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            {selectedExec && (
              <div className="rounded-xl bg-surface border border-selected/25 p-5 space-y-2 text-xs">
                <h3 className="font-semibold text-ink">Execution Timeline: {selectedExec.execution.capability_id}</h3>
                {selectedExec.events.length === 0 ? (
                  <p className="text-ink-muted">No event entries logged.</p>
                ) : (
                  selectedExec.events.map((ev) => (
                    <div key={ev.id} className="rounded-lg bg-canvas-alt border border-divider p-2.5">
                      <p className="font-mono text-[10px] text-selected">{ev.event_type} · {ev.from_state || "—"} → {ev.to_state || "—"}</p>
                      <p className="text-ink mt-0.5">{ev.summary}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {tab === "quotes" && (
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold">Deterministic Quotation Builder</h2>
              <p className="text-[11px] text-ink-secondary">All subtotals, discounts, taxes, and totals are computed strictly in integer cents (zero LLM arithmetic).</p>
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                <input value={quoteTitle} onChange={(e) => setQuoteTitle(e.target.value)} placeholder="Quote title" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input value={quoteCustomer} onChange={(e) => setQuoteCustomer(e.target.value)} placeholder="Customer name" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input value={quoteItemDesc} onChange={(e) => setQuoteItemDesc(e.target.value)} placeholder="Line item" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink sm:col-span-2" />
                <input type="number" min={1} value={quoteQty} onChange={(e) => setQuoteQty(Number(e.target.value))} placeholder="Qty" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input type="number" min={0} value={quoteUnitUsd} onChange={(e) => setQuoteUnitUsd(Number(e.target.value))} placeholder="Unit USD" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input type="number" min={0} max={100} value={quoteDiscount} onChange={(e) => setQuoteDiscount(Number(e.target.value))} placeholder="Discount %" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input type="number" min={0} max={50} value={quoteTax} onChange={(e) => setQuoteTax(Number(e.target.value))} placeholder="Tax %" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
              </div>
              <div className="rounded-lg bg-canvas-alt border border-divider p-2.5 text-[11px] font-mono text-ink-secondary">
                Preview: sub ${(previewSubtotalCents / 100).toFixed(2)} − disc ${(previewDiscountCents / 100).toFixed(2)} + tax ${(previewTaxCents / 100).toFixed(2)} = <span className="text-ink font-semibold">${(previewTotalCents / 100).toFixed(2)}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  void handleAction(
                    () =>
                      fetch("/api/autopilot/quotations", {
                        method: "POST",
                        credentials: "include",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          title: quoteTitle || "Custom Draft Quote",
                          customerName: quoteCustomer || "Customer",
                          discountPct: quoteDiscount,
                          taxPct: quoteTax,
                          lineItems: [{ description: quoteItemDesc, quantity: quoteQty, unit: "unit", unitPriceCents: Math.round(quoteUnitUsd * 100) }],
                        }),
                      }),
                    "Deterministic quotation saved."
                  )
                }
                className="rounded-lg bg-action hover:bg-action-hover text-on-action px-3.5 py-2 text-xs font-medium cursor-pointer"
              >
                Save Draft Quotation
              </button>
              <div className="space-y-2 pt-2">
                {quotations.map((q) => (
                  <div key={q.id} className="rounded-lg bg-canvas-alt border border-divider p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-ink">{q.quote_number} · {q.title}</p>
                      <p className="text-[11px] text-ink-secondary">{q.customer_name} · {q.status}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-ink">${(Number(q.total_cents || 0) / 100).toFixed(2)}</span>
                      {q.status === "draft" && (
                        <button type="button" onClick={() => void handleAction(() => fetch("/api/autopilot/quotations", { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: q.id, status: "approved" }) }), "Quotation approved.")} className="px-2 py-1 rounded bg-selected-surface text-selected text-[10px] cursor-pointer">Approve</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold">Appointment Waiting List</h2>
              <p className="text-[11px] text-ink-secondary">Fair priority + FIFO matching exclusively for consented waiting-list entries.</p>
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                <input value={waitlistName} onChange={(e) => setWaitlistName(e.target.value)} placeholder="Customer name" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input value={waitlistService} onChange={(e) => setWaitlistService(e.target.value)} placeholder="Service name" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
              </div>
              <label className="flex items-center gap-2 text-xs text-ink-secondary">
                <input type="checkbox" checked={waitlistConsent} onChange={(e) => setWaitlistConsent(e.target.checked)} />
                <span>Customer explicitly consented to slot-offer outreach</span>
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void handleAction(
                      () =>
                        fetch("/api/autopilot/waitlist", {
                          method: "POST",
                          credentials: "include",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "add", customerName: waitlistName || "Guest", serviceName: waitlistService || "Consultation", consentGranted: waitlistConsent }),
                        }),
                      "Waitlist entry added."
                    )
                  }
                  className="rounded-lg bg-action hover:bg-action-hover text-on-action px-3.5 py-2 text-xs font-medium cursor-pointer"
                >
                  Add to Waitlist
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await handleAction(
                      () =>
                        fetch("/api/autopilot/waitlist", {
                          method: "POST",
                          credentials: "include",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "match", serviceName: waitlistService || "Consultation", slotStartIso: new Date(Date.now() + 86_400_000).toISOString() }),
                        }),
                      "Matched eligible consented waitlist candidates."
                    );
                    if (res?.data?.matches) setWaitlistMatches(res.data.matches);
                  }}
                  className="rounded-lg bg-raised border border-divider px-3 py-2 text-xs text-ink cursor-pointer"
                >
                  Match Open Slot
                </button>
              </div>
              {waitlistMatches && (
                <p className="text-[11px] font-mono text-selected">Matches found: {waitlistMatches.length}</p>
              )}
              <div className="space-y-2 pt-2">
                {waitlist.map((w) => (
                  <div key={w.id} className="rounded-lg bg-canvas-alt border border-divider p-3 text-xs flex justify-between items-center gap-2">
                    <div>
                      <p className="font-medium text-ink">{w.customer_name}</p>
                      <p className="text-[11px] text-ink-secondary">{w.service_name} · priority {w.priority} · consent={w.consent_granted ? "yes" : "no"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-ink-muted">{w.status}</span>
                      {w.status === "waiting" && w.consent_granted && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleAction(
                              () =>
                                fetch("/api/autopilot/waitlist", {
                                  method: "POST",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    action: "offer",
                                    waitlistEntryId: w.id,
                                    slotStartIso: new Date(Date.now() + 86_400_000).toISOString(),
                                    slotEndIso: new Date(Date.now() + 90_000_000).toISOString(),
                                  }),
                                }),
                              "Slot offer reserved atomically (no message sent)."
                            )
                          }
                          className="px-2 py-1 rounded bg-selected-surface text-selected text-[10px] cursor-pointer"
                        >
                          Offer Slot
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "roles" && (
          <div className="space-y-5">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold">12 Specialized Internal AI Roles</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {INTERNAL_AI_ROLE_TEMPLATES.map((r) => {
                  const active = configuredRoles.find((p) => p.role_key === r.key);
                  return (
                    <div key={r.key} className="rounded-lg bg-canvas-alt border border-divider p-3.5 flex flex-col gap-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-ink">{r.name}</span>
                        <span className="text-[10px] font-mono text-ink-muted">{active ? `${active.status} · L${active.autonomy_level}` : `Rec L${r.recommendedAutonomy}`}</span>
                      </div>
                      <p className="text-[11px] text-ink-secondary flex-1">{r.description}</p>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handleAction(
                              () =>
                                fetch("/api/autopilot/roles", {
                                  method: "POST",
                                  credentials: "include",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    roleKey: r.key,
                                    name: r.name,
                                    description: r.description,
                                    allowedCapabilities: r.defaultCapabilities,
                                    autonomyLevel: Math.min(r.recommendedAutonomy, 2),
                                    budgetCreditsMonthly: active?.budget_credits_monthly ?? 100,
                                    status: active?.status === "active" ? "paused" : "active",
                                  }),
                                }),
                              `${r.name} updated.`
                            )
                          }
                          className="flex-1 rounded-md bg-raised hover:bg-selected-surface border border-divider px-2.5 py-1.5 text-[11px] text-ink cursor-pointer"
                        >
                          {active?.status === "active" ? "Pause Role" : "Activate (Safe L2)"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold">12 Versioned Industry Intelligence Templates</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {INDUSTRY_INTELLIGENCE_TEMPLATES.map((ind) => (
                  <div key={ind.key} className="rounded-lg bg-canvas-alt border border-divider p-3.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-ink">{ind.name}</span>
                      <span className="text-[10px] font-mono text-ink-muted">v{ind.version}</span>
                    </div>
                    <p className="text-[11px] text-ink-secondary">{ind.terminology.customer} · {ind.terminology.booking} · {ind.terminology.offer}</p>
                    <p className="text-[10px] text-ink-muted">Guardrail: {ind.safetyGuardrails[0]}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "workflows" && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 max-w-2xl">
            <h2 className="text-sm font-semibold">Natural-Language Workflow Draft Builder</h2>
            <p className="text-xs text-ink-secondary">Creates inactive draft workflows through the Unified Tool Gateway (never generates executable scripts; owner activates manually).</p>
            <input value={wfName} onChange={(e) => setWfName(e.target.value)} placeholder="Workflow name (e.g., Stale lead follow-up)" className="w-full rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-xs text-ink" />
            <select value={wfTrigger} onChange={(e) => setWfTrigger(e.target.value as typeof wfTrigger)} className="w-full rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-xs text-ink">
              <option value="lead_stale">Lead stale &gt; 7 days</option>
              <option value="inquiry_received">Inquiry received</option>
              <option value="quote_requested">Quote requested</option>
              <option value="appointment_cancelled">Appointment cancelled</option>
              <option value="manual">Manual trigger</option>
            </select>
            <button
              type="button"
              onClick={() =>
                void handleAction(
                  () =>
                    fetch("/api/autopilot/executions", {
                      method: "POST",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        capabilityId: "business.workflows.draft",
                        input: { name: wfName || "Draft Automation", triggerType: wfTrigger, actions: ["create_followup_task", "notify_staff"] },
                      }),
                    }),
                  "Workflow draft submitted through Unified Tool Gateway."
                )
              }
              className="rounded-lg bg-action hover:bg-action-hover text-on-action px-4 py-2 text-xs font-medium cursor-pointer"
            >
              Create Draft Workflow
            </button>
          </div>
        )}

        {tab === "impact" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                { label: "AI Completed", value: String(impact?.totals?.aiCompleted ?? 0) },
                { label: "AI Assisted", value: String(impact?.totals?.aiAssisted ?? 0) },
                { label: "Est. Hours Saved", value: String(impact?.totals?.estimatedHoursSaved ?? 0) },
                { label: "Potential Opportunity", value: `$${impact?.totals?.potentialValueUsd ?? 0}` },
                { label: "Verified Outcome", value: `$${impact?.totals?.verifiedValueUsd ?? 0}` },
              ].map((m) => (
                <div key={m.label} className="rounded-xl bg-surface border border-divider p-4">
                  <p className="text-[11px] text-ink-muted">{m.label}</p>
                  <p className="text-lg font-semibold text-ink mt-1 tabular-nums">{m.value}</p>
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-surface border border-divider p-5 text-xs text-ink-secondary space-y-2">
              <p className="font-medium text-ink">Attribution Methodology (Non-Double-Counted)</p>
              <p>{impact?.methodology || "Potential opportunity value is strictly separated from verified financial outcomes. Time savings use documented assumptions."}</p>
              {impact?.byOutcomeType && Object.keys(impact.byOutcomeType).length > 0 && (
                <div className="pt-2 space-y-1">
                  {Object.entries(impact.byOutcomeType).map(([k, v]: [string, any]) => (
                    <div key={k} className="flex justify-between font-mono text-[11px] border-b border-divider py-1">
                      <span>{k}</span>
                      <span>{v}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "memory" && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-4">
            <h2 className="text-sm font-semibold">Operational Memory &amp; Preferences</h2>
            <p className="text-xs text-ink-secondary">Secrets, tokens, and credentials are automatically stripped and blocked from operational memory. Admins may delete/invalidate entries anytime.</p>
            <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
              <input value={memKey} onChange={(e) => setMemKey(e.target.value)} placeholder="Preference key" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
              <input value={memContent} onChange={(e) => setMemContent(e.target.value)} placeholder="Verified preference content" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink sm:col-span-2" />
            </div>
            <button
              type="button"
              onClick={() =>
                void handleAction(
                  () =>
                    fetch("/api/autopilot/memory", {
                      method: "POST",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ key: memKey || "response_tone", content: memContent || "Concise, helpful, verified pricing only." }),
                    }),
                  "Operational memory saved."
                )
              }
              className="rounded-lg bg-action hover:bg-action-hover text-on-action px-3.5 py-2 text-xs font-medium cursor-pointer"
            >
              Save Verified Preference
            </button>
            <div className="space-y-2">
              {memories.map((m, i) => (
                <div key={m.id || i} className="rounded-lg bg-canvas-alt border border-divider p-3 text-xs flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] text-selected">{m.memoryKey || m.key}</p>
                    <p className="text-ink mt-0.5">{m.content}</p>
                  </div>
                  {m.id && (
                    <button
                      type="button"
                      aria-label={`Delete memory ${m.memoryKey || m.key}`}
                      onClick={() =>
                        void handleAction(
                          () => fetch(`/api/autopilot/memory?id=${m.id}`, { method: "DELETE", credentials: "include" }),
                          "Operational memory invalidated."
                        )
                      }
                      className="p-1 text-ink-muted hover:text-state-error-ink cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "settings" && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-4 max-w-3xl">
            <h2 className="text-sm font-semibold">Autonomy Level, Bounds &amp; Emergency Pause (Owner Only)</h2>
            <p className="text-xs text-ink-secondary">New organizations default safely to Level 2 (Copilot). Levels 3, 4, and 5 require explicit owner opt-in confirmation.</p>
            <div className="space-y-2">
              {([1, 2, 3, 4, 5] as AutonomyLevel[]).map((lvl) => {
                const meta = AUTONOMY_LEVEL_META[lvl];
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSelectedLevel(lvl)}
                    className={cn(
                      "w-full text-left rounded-xl border p-3.5 text-xs transition-colors cursor-pointer",
                      selectedLevel === lvl
                        ? "bg-selected-surface border-selected text-ink"
                        : "bg-canvas-alt border-divider text-ink-secondary hover:bg-raised"
                    )}
                  >
                    <p className="font-medium text-ink">{meta.label}</p>
                    <p className="text-[11px] mt-0.5">{meta.summary}</p>
                  </button>
                );
              })}
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-[11px] text-ink-muted">Financial Cap (USD)</span>
                <input type="number" min={0} value={financialLimitUsd} onChange={(e) => setFinancialLimitUsd(e.target.value)} placeholder="No cap" className="w-full rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-ink-muted">Monthly Credit Cap</span>
                <input type="number" min={0} value={budgetCreditsMonthly} onChange={(e) => setBudgetCreditsMonthly(e.target.value)} className="w-full rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-ink-muted">Retry Ceiling (0–5)</span>
                <input type="number" min={0} max={5} value={retryLimit} onChange={(e) => setRetryLimit(Number(e.target.value))} className="w-full rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
              </label>
            </div>
            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 text-ink-secondary">
                <input type="checkbox" checked={hoursEnabled} onChange={(e) => setHoursEnabled(e.target.checked)} />
                <span>Restrict autonomous mutations to operating hours (UTC)</span>
              </label>
              {hoursEnabled && (
                <div className="flex items-center gap-2 pl-6">
                  <input type="number" min={0} max={23} value={hoursStart} onChange={(e) => setHoursStart(Number(e.target.value))} className="w-20 rounded-lg bg-canvas-alt border border-control-border px-2 py-1 text-ink" />
                  <span>to</span>
                  <input type="number" min={0} max={23} value={hoursEnd} onChange={(e) => setHoursEnd(Number(e.target.value))} className="w-20 rounded-lg bg-canvas-alt border border-control-border px-2 py-1 text-ink" />
                </div>
              )}
            </div>
            <label className="flex items-center gap-2 text-xs text-ink-secondary">
              <input type="checkbox" checked={emergencyPaused} onChange={(e) => setEmergencyPaused(e.target.checked)} />
              <span>Enable Emergency Pause (blocks all workspace mutations immediately)</span>
            </label>
            {selectedLevel >= 3 && (
              <label className="flex items-center gap-2 text-xs text-state-warning-ink">
                <input type="checkbox" checked={explicitOptIn} onChange={(e) => setExplicitOptIn(e.target.checked)} />
                <span>I explicitly authorize Autopilot Level {selectedLevel} within workspace policy bounds.</span>
              </label>
            )}
            <button
              type="button"
              onClick={() =>
                void handleAction(
                  () =>
                    fetch("/api/autopilot/policies", {
                      method: "POST",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        maxAutonomyLevel: selectedLevel,
                        emergencyPaused,
                        financialLimitCents: financialLimitUsd.trim() === "" ? null : Math.round(Number(financialLimitUsd) * 100),
                        budgetCreditsMonthly: budgetCreditsMonthly.trim() === "" ? null : Number(budgetCreditsMonthly),
                        retryLimit,
                        operatingHours: hoursEnabled ? { timezone: "UTC", startHour: hoursStart, endHour: hoursEnd } : null,
                        explicitOptInConfirmed: explicitOptIn,
                      }),
                    }),
                  "Workspace Autopilot policy saved."
                )
              }
              className="rounded-lg bg-action hover:bg-action-hover text-on-action px-4 py-2 text-xs font-medium cursor-pointer"
            >
              Save Autonomy Policy
            </button>
            <p className="text-[10px] font-mono text-ink-muted">
              Current policy version: v{policyData?.effective?.policyVersion ?? 1}
            </p>
          </div>
        )}
      </div>
      <ClassCStepUpModal
        approval={stepUpTarget}
        onClose={() => setStepUpTarget(null)}
        onApproved={(msg) => {
          flash(msg);
          void loadAll();
        }}
      />
    </div>
  );
}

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
  Users,
  Target,
  Activity,
  Bot,
  Layers,
  TrendingUp,
  Database,
  Settings,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AutopilotAssistant } from "@/components/autopilot/AutopilotAssistant";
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
  const [objectives, setObjectives] = useState<any[]>([]);
  const [detections, setDetections] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [executions, setExecutions] = useState<any[]>([]);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [waitlist, setWaitlist] = useState<any[]>([]);
  const [impact, setImpact] = useState<any>(null);
  const [memories, setMemories] = useState<any[]>([]);
  const [configuredRoles, setConfiguredRoles] = useState<any[]>([]);
  const [policyData, setPolicyData] = useState<any>(null);

  // Forms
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

  const [memKey, setMemKey] = useState("");
  const [memContent, setMemContent] = useState("");

  const [selectedLevel, setSelectedLevel] = useState<AutonomyLevel>(2);
  const [emergencyPaused, setEmergencyPaused] = useState(false);
  const [explicitOptIn, setExplicitOptIn] = useState(false);

  const [wfName, setWfName] = useState("");
  const [wfTrigger, setWfTrigger] = useState<"inquiry_received" | "quote_requested" | "appointment_cancelled" | "lead_stale" | "manual">("lead_stale");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const hRes = await fetch("/api/autopilot/health", { credentials: "include" });
      if (hRes.status === 401) {
        setAuthRequired(true);
        setLoading(false);
        return;
      }
      setAuthRequired(false);
      const [h, caps, convs, objs, dets, apps, execs, qs, wl, imp, mems, roles, pols] = await Promise.all([
        hRes.json().catch(() => null),
        fetch("/api/autopilot/capabilities", { credentials: "include" }).then((r) => r.json()).catch(() => null),
        fetch("/api/autopilot/conversations", { credentials: "include" }).then((r) => r.json()).catch(() => null),
        fetch("/api/autopilot/objectives", { credentials: "include" }).then((r) => r.json()).catch(() => null),
        fetch("/api/autopilot/proactive", { credentials: "include" }).then((r) => r.json()).catch(() => null),
        fetch("/api/autopilot/approvals", { credentials: "include" }).then((r) => r.json()).catch(() => null),
        fetch("/api/autopilot/executions", { credentials: "include" }).then((r) => r.json()).catch(() => null),
        fetch("/api/autopilot/quotations", { credentials: "include" }).then((r) => r.json()).catch(() => null),
        fetch("/api/autopilot/waitlist", { credentials: "include" }).then((r) => r.json()).catch(() => null),
        fetch("/api/autopilot/impact", { credentials: "include" }).then((r) => r.json()).catch(() => null),
        fetch("/api/autopilot/memory", { credentials: "include" }).then((r) => r.json()).catch(() => null),
        fetch("/api/autopilot/roles", { credentials: "include" }).then((r) => r.json()).catch(() => null),
        fetch("/api/autopilot/policies", { credentials: "include" }).then((r) => r.json()).catch(() => null),
      ]);
      setHealth(h?.data ?? null);
      setCapabilities(caps?.data?.capabilities ?? []);
      setConversations(convs?.data?.conversations ?? []);
      setObjectives(objs?.data?.objectives ?? []);
      setDetections(dets?.data?.detections ?? []);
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
    } catch {
      setError("Failed to load Autopilot data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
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
      return;
    }
    flash(okLabel);
    void loadAll();
  };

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

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="sticky top-0 z-30 border-b border-divider bg-canvas/90 backdrop-blur-md px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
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
            <span className="hidden md:inline text-[10px] font-[family-name:var(--font-sx-mono)] px-2 py-0.5 rounded bg-selected-surface text-selected border border-selected/25 shrink-0">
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
      </header>

      <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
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

        {/* Responsive horizontally scrollable tab rail */}
        <nav aria-label="Autopilot workspace sections" className="flex gap-1.5 overflow-x-auto pb-1 border-b border-divider">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer",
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

        {/* TAB CONTENT */}
        {tab === "today" && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: "Effective Autonomy", value: `Level ${health?.effectiveMaxLevel ?? 2}`, sub: AUTONOMY_LEVEL_META[(health?.effectiveMaxLevel ?? 2) as AutonomyLevel]?.label },
                { label: "Authorized Tools", value: String(capabilities.length), sub: "Filtered by role & scope" },
                { label: "Pending Approvals", value: String(approvals.filter((a) => a.status === "pending").length), sub: "SHA-256 bound single-use" },
                { label: "Open Proactive Items", value: String(detections.filter((d) => d.status === "open").length), sub: "Deduplicated detectors" },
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
                  <span>Unified Tool Gateway Posture</span>
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {health?.billingNote || "Usage measurement is strictly separated from customer billing (flat 1 credit/turn preserved)."}
                </p>
                <div className="flex flex-wrap gap-2 text-[10px] font-[family-name:var(--font-sx-mono)]">
                  <span className="px-2 py-1 rounded bg-raised border border-divider">
                    NVIDIA: {health?.providers?.nvidia?.healthy ? "healthy" : "degraded"}
                  </span>
                  <span className="px-2 py-1 rounded bg-raised border border-divider">
                    Gemini: {health?.providers?.gemini?.healthy ? "healthy" : "degraded"}
                  </span>
                  <span className="px-2 py-1 rounded bg-raised border border-divider">
                    Status: {health?.status || "operational"}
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
                  Checks unanswered inquiries, stale leads, open conflicts, knowledge gaps, failed jobs, overdue tasks, and degraded channels without unnecessary AI spend.
                </p>
              </div>
            </div>
          </div>
        )}

        {tab === "conversations" && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
            <h2 className="text-sm font-semibold">Autopilot Conversations</h2>
            {conversations.length === 0 ? (
              <p className="text-xs text-ink-muted py-6">No saved conversations yet. Open the floating Autopilot assistant in the bottom-right corner to begin.</p>
            ) : (
              <div className="divide-y divide-divider">
                {conversations.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-ink truncate">{c.title}</p>
                      <p className="text-[10px] text-ink-muted">{c.context_route || "/dashboard"} · {new Date(c.last_message_at).toLocaleString()}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "objectives" && (
          <div className="space-y-4">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold">Active Objectives ({objectives.length})</h2>
              {objectives.length === 0 ? (
                <p className="text-xs text-ink-muted">No active objectives yet. Choose from the 15 customer templates below.</p>
              ) : (
                <div className="grid md:grid-cols-2 gap-3">
                  {objectives.map((o) => (
                    <div key={o.id} className="rounded-lg bg-canvas-alt border border-divider p-3.5 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-ink truncate">{o.name}</span>
                        <span className="text-[10px] font-[family-name:var(--font-sx-mono)] px-1.5 py-0.5 rounded bg-raised border border-divider">{o.status}</span>
                      </div>
                      <p className="text-ink-secondary">{o.natural_goal}</p>
                      <p className="text-[10px] text-ink-muted tabular-nums">Target: {o.target_value} {o.unit} · Budget: {o.credits_used}/{o.budget_credits} credits · Level {o.autonomy_level}</p>
                    </div>
                  ))}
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
                      <span className="text-[10px] font-[family-name:var(--font-sx-mono)] text-ink-muted">Rec. L{tpl.recommendedAutonomy}</span>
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
                      <p className="text-[10px] font-[family-name:var(--font-sx-mono)] text-ink-muted">{d.severity} · seen {d.occurrence_count}× · {d.status}</p>
                    </div>
                    {d.status === "open" && (
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void handleAction(
                              () => fetch("/api/autopilot/proactive", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "resolve", detectionId: d.id }) }),
                              "Marked resolved."
                            )
                          }
                          className="px-2.5 py-1 rounded-md bg-selected-surface text-selected text-[11px] cursor-pointer"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleAction(
                              () => fetch("/api/autopilot/proactive", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "suppress", detectionId: d.id }) }),
                              "Suppressed."
                            )
                          }
                          className="px-2.5 py-1 rounded-md bg-raised border border-divider text-ink-secondary text-[11px] cursor-pointer"
                        >
                          Suppress
                        </button>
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
            <p className="text-xs text-ink-secondary">Every approval is cryptographically bound to capability, resource scope, SHA-256 input digest, plan version, policy version, and single-use consumption.</p>
            {approvals.length === 0 ? (
              <p className="text-xs text-ink-muted py-6">No approval requests in queue.</p>
            ) : (
              <div className="space-y-2">
                {approvals.map((a) => (
                  <div key={a.id} className="rounded-lg bg-canvas-alt border border-divider p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="font-medium text-ink truncate">{a.capability_id}</p>
                      <p className="text-[11px] text-ink-secondary">{a.reason}</p>
                      <p className="text-[10px] font-[family-name:var(--font-sx-mono)] text-ink-muted truncate">
                        {a.status} · digest {String(a.input_digest || "").slice(0, 12)}… · plan v{a.plan_version}
                      </p>
                    </div>
                    {a.status === "pending" && (
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void handleAction(
                              () => fetch("/api/autopilot/approvals", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approvalId: a.id, decision: "approve" }) }),
                              "Approval granted (single-use)."
                            )
                          }
                          className="px-2.5 py-1 rounded-md bg-action text-on-action text-[11px] font-medium cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleAction(
                              () => fetch("/api/autopilot/approvals", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approvalId: a.id, decision: "reject" }) }),
                              "Approval rejected."
                            )
                          }
                          className="px-2.5 py-1 rounded-md bg-state-error/15 text-state-error-ink text-[11px] cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "executions" && (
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
                      <th className="py-2 font-medium">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider">
                    {executions.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2 pr-3 font-[family-name:var(--font-sx-mono)] text-[11px]">{e.capability_id}</td>
                        <td className="py-2 pr-3">{e.state}</td>
                        <td className="py-2 pr-3 text-ink-secondary">{e.risk_class}</td>
                        <td className="py-2 pr-3">{e.verification_json?.verified ? "Yes" : "No"}</td>
                        <td className="py-2 text-ink-muted">{new Date(e.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === "quotes" && (
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold">Deterministic Quotation Builder</h2>
              <p className="text-[11px] text-ink-secondary">All subtotals, discounts, taxes, and totals are computed server-side strictly in integer cents (zero LLM arithmetic).</p>
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                <input value={quoteTitle} onChange={(e) => setQuoteTitle(e.target.value)} placeholder="Quote title" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input value={quoteCustomer} onChange={(e) => setQuoteCustomer(e.target.value)} placeholder="Customer name" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input value={quoteItemDesc} onChange={(e) => setQuoteItemDesc(e.target.value)} placeholder="Line item" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink sm:col-span-2" />
                <input type="number" min={1} value={quoteQty} onChange={(e) => setQuoteQty(Number(e.target.value))} placeholder="Qty" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input type="number" min={0} value={quoteUnitUsd} onChange={(e) => setQuoteUnitUsd(Number(e.target.value))} placeholder="Unit USD" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input type="number" min={0} max={100} value={quoteDiscount} onChange={(e) => setQuoteDiscount(Number(e.target.value))} placeholder="Discount %" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input type="number" min={0} max={50} value={quoteTax} onChange={(e) => setQuoteTax(Number(e.target.value))} placeholder="Tax %" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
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
                  <div key={q.id} className="rounded-lg bg-canvas-alt border border-divider p-3 text-xs flex justify-between gap-2">
                    <div>
                      <p className="font-medium text-ink">{q.quote_number} · {q.title}</p>
                      <p className="text-[11px] text-ink-secondary">{q.customer_name} · {q.status}</p>
                    </div>
                    <span className="font-[family-name:var(--font-sx-mono)] text-ink">${(Number(q.total_cents || 0) / 100).toFixed(2)}</span>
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
              <div className="space-y-2 pt-2">
                {waitlist.map((w) => (
                  <div key={w.id} className="rounded-lg bg-canvas-alt border border-divider p-3 text-xs flex justify-between gap-2">
                    <div>
                      <p className="font-medium text-ink">{w.customer_name}</p>
                      <p className="text-[11px] text-ink-secondary">{w.service_name} · priority {w.priority}</p>
                    </div>
                    <span className="font-[family-name:var(--font-sx-mono)] text-[10px] text-ink-muted">{w.status}</span>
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
                        <span className="text-[10px] font-[family-name:var(--font-sx-mono)] text-ink-muted">{active?.status || `Rec L${r.recommendedAutonomy}`}</span>
                      </div>
                      <p className="text-[11px] text-ink-secondary flex-1">{r.description}</p>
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
                                  status: active?.status === "active" ? "paused" : "active",
                                }),
                              }),
                            `${r.name} updated.`
                          )
                        }
                        className="rounded-md bg-raised hover:bg-selected-surface border border-divider px-2.5 py-1.5 text-[11px] text-ink cursor-pointer"
                      >
                        {active?.status === "active" ? "Pause Role" : "Configure (Safe L2)"}
                      </button>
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
                      <span className="text-[10px] font-[family-name:var(--font-sx-mono)] text-ink-muted">v{ind.version}</span>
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
            </div>
          </div>
        )}

        {tab === "memory" && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-4">
            <h2 className="text-sm font-semibold">Operational Memory & Preferences</h2>
            <p className="text-xs text-ink-secondary">Secrets, tokens, and credentials are automatically stripped and blocked from operational memory.</p>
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
                <div key={m.id || i} className="rounded-lg bg-canvas-alt border border-divider p-3 text-xs">
                  <p className="font-[family-name:var(--font-sx-mono)] text-[10px] text-selected">{m.memoryKey || m.key}</p>
                  <p className="text-ink mt-0.5">{m.content}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "settings" && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-4 max-w-3xl">
            <h2 className="text-sm font-semibold">Autonomy Level & Emergency Pause (Owner Only)</h2>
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
            <p className="text-[10px] font-[family-name:var(--font-sx-mono)] text-ink-muted">
              Current policy version: v{policyData?.effective?.policyVersion ?? 1}
            </p>
          </div>
        )}
      </div>

      <AutopilotAssistant scope="workspace" currentRoute="/dashboard/autopilot" />
    </div>
  );
}

"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Bot,
  Users,
  Sparkles,
  CheckSquare,
  GitBranch,
  Plug,
  Wrench,
  Clock,
  ShieldCheck,
  Database,
  Calendar,
  Target,
  BarChart3,
  TrendingUp,
  CreditCard,
  Settings,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Pause,
  Play,
  Archive,
  Copy,
  List,
  LayoutGrid,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AgentsSection } from "@/screens/dashboard/AgentsSection";

type ViewId =
  | "overview"
  | "employees"
  | "teams"
  | "builder"
  | "tasks"
  | "workflows"
  | "apps"
  | "tools"
  | "activity"
  | "approvals"
  | "memory"
  | "schedules"
  | "objectives"
  | "performance"
  | "impact"
  | "budgets"
  | "settings";

const VIEWS: Array<{ id: ViewId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "employees", label: "AI Employees", icon: Bot },
  { id: "teams", label: "Teams", icon: Users },
  { id: "builder", label: "Agent Builder", icon: Sparkles },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "workflows", label: "Workflows", icon: GitBranch },
  { id: "apps", label: "Connected Apps", icon: Plug },
  { id: "tools", label: "Tools & MCP", icon: Wrench },
  { id: "activity", label: "Live Activity", icon: Clock },
  { id: "approvals", label: "Approvals", icon: ShieldCheck },
  { id: "memory", label: "Memory", icon: Database },
  { id: "schedules", label: "Schedules", icon: Calendar },
  { id: "objectives", label: "Objectives", icon: Target },
  { id: "performance", label: "Performance", icon: BarChart3 },
  { id: "impact", label: "Impact Center", icon: TrendingUp },
  { id: "budgets", label: "Budgets", icon: CreditCard },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function CustomerWorkforcePage() {
  const [view, setView] = useState<ViewId>("overview");
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [taskViewMode, setTaskViewMode] = useState<"visual" | "list">("visual");

  const [agents, setAgents] = useState<any[]>([]);
  const [slots, setSlots] = useState<any>(null);
  const [teams, setTeams] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [legacyAccounts, setLegacyAccounts] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [mcpServers, setMcpServers] = useState<any[]>([]);
  const [mcpTools, setMcpTools] = useState<any[]>([]);
  const [templates, setTemplates] = useState<{ specialists: any[]; industryTeams: any[]; crossAppWorkflows: any[] }>({
    specialists: [],
    industryTeams: [],
    crossAppWorkflows: [],
  });
  const [memories, setMemories] = useState<any[]>([]);
  const [obs, setObs] = useState<any>(null);
  const [impact, setImpact] = useState<any>(null);
  const [budgets, setBudgets] = useState<any>(null);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [objectives, setObjectives] = useState<any[]>([]);

  // Builder state
  const [builderPrompt, setBuilderPrompt] = useState(
    "Create a sales manager that reviews new leads, qualifies them using our service information, prepares quotations, checks staff availability, schedules eligible follow-ups and asks me before sending discounts."
  );
  const [builderPreview, setBuilderPreview] = useState<any>(null);
  const [wfPrompt, setWfPrompt] = useState("");
  const [wfPreview, setWfPreview] = useState<any>(null);

  // Team creation state
  const [teamName, setTeamName] = useState("");
  const [teamDept, setTeamDept] = useState("sales");

  // MCP registration state
  const [mcpLabel, setMcpLabel] = useState("");
  const [mcpUrl, setMcpUrl] = useState("");
  const [mcpToken, setMcpToken] = useState("");

  // Memory creation state
  const [memKey, setMemKey] = useState("");
  const [memContent, setMemContent] = useState("");
  const [memAgentId, setMemAgentId] = useState("");
  const memAgentIdRef = React.useRef("");
  memAgentIdRef.current = memAgentId;
  const loadGenRef = React.useRef(0);
  const loadAbortRef = React.useRef<AbortController | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const loadAll = useCallback(async () => {
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    const myGen = ++loadGenRef.current;

    setLoading(true);
    setError(null);
    try {
      const aRes = await fetch("/api/workforce/agents", { credentials: "include", signal: controller.signal });
      if (myGen !== loadGenRef.current || controller.signal.aborted) return;
      if (aRes.status === 401) {
        setAuthRequired(true);
        setLoading(false);
        return;
      }
      setAuthRequired(false);
      const getJson = (url: string) =>
        fetch(url, { credentials: "include", signal: controller.signal }).then((x) => x.json()).catch(() => null);
      const [a, t, r, c, m, tpl, mem, o, imp, bud, apps, objs] = await Promise.all([
        aRes.json().catch(() => null),
        getJson("/api/workforce/teams"),
        getJson("/api/workforce/runs"),
        getJson("/api/workforce/connections"),
        getJson("/api/workforce/mcp"),
        getJson("/api/workforce/templates"),
        getJson("/api/workforce/memory"),
        getJson("/api/workforce/observability"),
        getJson("/api/workforce/impact"),
        getJson("/api/workforce/budgets"),
        getJson("/api/autopilot/approvals"),
        getJson("/api/autopilot/objectives"),
      ]);
      if (myGen !== loadGenRef.current || controller.signal.aborted) return;
      const loadedAgents = a?.data?.agents ?? [];
      setAgents(loadedAgents);
      if (!memAgentIdRef.current && loadedAgents[0]?.id) setMemAgentId(loadedAgents[0].id);
      setSlots(a?.data?.slots ?? null);
      setTeams(t?.data?.teams ?? []);
      setRuns(r?.data?.graphs ?? []);
      setConnections(c?.data?.connections ?? []);
      setLegacyAccounts(c?.data?.legacyAccounts ?? []);
      setCatalog(c?.data?.catalog ?? []);
      setMcpServers(m?.data?.servers ?? []);
      setMcpTools(m?.data?.tools ?? []);
      if (tpl?.data) setTemplates(tpl.data);
      setMemories(mem?.data?.memories ?? []);
      setObs(o?.data ?? null);
      setImpact(imp?.data ?? null);
      setBudgets(bud?.data ?? null);
      setApprovals(apps?.data?.approvals ?? []);
      setObjectives(objs?.data?.objectives ?? []);
    } catch {
      if (controller.signal.aborted || myGen !== loadGenRef.current) return;
      setError("Could not load Workforce data.");
    } finally {
      if (myGen === loadGenRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedView = params.get("view") as ViewId | null;
    if (requestedView && VIEWS.some((v) => v.id === requestedView)) {
      setView(requestedView);
    }
    void loadAll();
    const onWorkspaceChanged = () => {
      setMemAgentId("");
      setBuilderPreview(null);
      setWfPreview(null);
      setAgents([]);
      setTeams([]);
      setRuns([]);
      setMemories([]);
      setApprovals([]);
      setObjectives([]);
      void loadAll();
    };
    window.addEventListener("starx:workspace-changed", onWorkspaceChanged);
    return () => {
      loadAbortRef.current?.abort();
      window.removeEventListener("starx:workspace-changed", onWorkspaceChanged);
    };
  }, [loadAll]);

  const callJson = async (url: string, init: RequestInit, okText: string) => {
    setError(null);
    const res = await fetch(url, { credentials: "include", ...init });
    const json = await res.json().catch(() => null);
    if (!res.ok || json?.ok === false) {
      setError(json?.error || `Request failed (${res.status}).`);
      return null;
    }
    flash(okText);
    void loadAll();
    return json;
  };

  if (authRequired) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-surface border border-divider p-7 text-center space-y-4">
          <div className="w-10 h-10 rounded-xl bg-selected-surface border border-selected/25 flex items-center justify-center mx-auto">
            <Bot className="w-5 h-5 text-selected" />
          </div>
          <h1 className="text-lg font-semibold">StarX Agentic Workforce</h1>
          <p className="text-xs text-ink-secondary">
            Sign in to create, supervise, connect, and audit your digital employees and multi-agent teams.
          </p>
          <Link
            href="/login?returnUrl=/dashboard/workforce"
            className="inline-flex items-center justify-center w-full rounded-lg bg-action hover:bg-action-hover text-on-action text-xs font-medium px-4 py-2.5"
          >
            Sign in to continue
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="text-ink flex flex-col">
      <div className="border-b border-divider pb-4 mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-ink px-2 py-1 rounded-md hover:bg-raised shrink-0">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Dashboard</span>
          </Link>
          <div className="h-4 w-px bg-divider shrink-0" />
          <Bot className="w-4 h-4 text-selected shrink-0" />
          <h1 className="text-sm font-semibold truncate">StarX Workforce</h1>
          {slots && (
            <span className="hidden md:inline text-[10px] font-[family-name:var(--font-sx-mono)] px-2 py-0.5 rounded bg-selected-surface text-selected border border-selected/25 shrink-0">
              {slots.customActiveCount}/{slots.customLimit} custom · {slots.coreGrandfatheredCount} core
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link href="/dashboard/autopilot" className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-divider bg-surface hover:bg-raised text-xs text-ink-secondary">
            <Sparkles className="w-3.5 h-3.5 text-selected" />
            <span>Autopilot</span>
          </Link>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-divider bg-surface hover:bg-raised text-xs text-ink-secondary cursor-pointer"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      <div className="flex-1 w-full space-y-5">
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

        <nav aria-label="Workforce sections" className="flex gap-1 overflow-x-auto pb-1.5 border-b border-divider">
          {VIEWS.map((v) => {
            const Icon = v.icon;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setView(v.id)}
                className={cn(
                  "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer",
                  view === v.id
                    ? "bg-selected-surface text-selected border border-selected/25"
                    : "text-ink-secondary hover:text-ink hover:bg-raised border border-transparent"
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{v.label}</span>
              </button>
            );
          })}
        </nav>

        {view === "overview" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: "Active Employees", value: agents.filter((a) => a.isActive && !a.fleetPaused).length, sub: `${slots?.coreGrandfatheredCount ?? 0} core · ${slots?.customActiveCount ?? 0} custom` },
                { label: "Teams", value: teams.length, sub: "Supervisor & specialist DAGs" },
                { label: "Pending Approvals", value: approvals.filter((a) => a.status === "pending").length, sub: "Bound single-use gates" },
                { label: "Connected Apps", value: legacyAccounts.filter((l) => l.status === "connected").length + connections.filter((c) => c.status === "connected").length, sub: "Encrypted enc:v1/v2" },
              ].map((k) => (
                <div key={k.label} className="rounded-xl bg-surface border border-divider p-4">
                  <p className="text-[11px] text-ink-muted">{k.label}</p>
                  <p className="text-2xl font-semibold text-ink mt-1 tabular-nums">{k.value}</p>
                  <p className="text-[10px] text-ink-secondary mt-1 truncate">{k.sub}</p>
                </div>
              ))}
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-surface border border-divider p-5 space-y-2 text-xs">
                <h2 className="text-sm font-semibold text-ink">12 Specialist Employee Templates</h2>
                <p className="text-ink-secondary">Pre-configured roles mapped strictly to real capabilities with safe Level 2 defaults.</p>
                <button type="button" onClick={() => setView("builder")} className="mt-2 rounded-lg bg-action hover:bg-action-hover text-on-action px-3.5 py-1.5 font-medium cursor-pointer">
                  Open Agent Builder
                </button>
              </div>
              <div className="rounded-xl bg-surface border border-divider p-5 space-y-2 text-xs">
                <h2 className="text-sm font-semibold text-ink">Governance &amp; Cost Safety</h2>
                <p className="text-ink-secondary">
                  {budgets?.billingNote || "Flat 1 credit/turn interactive billing and non-billable proactive policy preserved. Zero new fees."}
                </p>
                <div className="flex flex-wrap gap-2 pt-1 text-[10px] font-[family-name:var(--font-sx-mono)]">
                  <span className="px-2 py-0.5 rounded bg-raised border border-divider">Completed graphs: {obs?.totals?.completedGraphs ?? 0}</span>
                  <span className="px-2 py-0.5 rounded bg-raised border border-divider">Quarantined: {obs?.totals?.quarantinedGraphs ?? 0}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {view === "employees" && (
          <div className="space-y-5">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Versioned Digital Employees ({agents.length})</h2>
                {slots && (
                  <span className="text-[11px] font-[family-name:var(--font-sx-mono)] text-ink-secondary">
                    Plan {slots.planId}: {slots.customActiveCount}/{slots.customLimit} custom slots used
                  </span>
                )}
              </div>
              {agents.length === 0 ? (
                <p className="text-xs text-ink-muted py-4">No employees configured yet. Create one in the Agent Builder or deploy a template.</p>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {agents.map((a) => (
                    <div key={a.id} className="rounded-lg bg-canvas-alt border border-divider p-3.5 text-xs space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-ink truncate">{a.name}</p>
                          <p className="text-[10px] text-ink-muted">{a.role} · L{a.autonomyLevel} · {a.isLegacyCoreGrandfathered ? "Core (grandfathered)" : "Custom slot"}</p>
                        </div>
                        <span className="px-1.5 py-0.5 rounded bg-raised border border-divider font-[family-name:var(--font-sx-mono)] text-[10px] shrink-0">
                          {a.lifecycleState}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-secondary line-clamp-2">{a.description || a.systemPrompt}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {a.lifecycleState === "draft" && (
                          <button type="button" onClick={() => void callJson(`/api/workforce/agents/${a.id}/lifecycle`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "activate" }) }, `${a.name} activated.`)} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-action text-on-action text-[11px] cursor-pointer">
                            <Play className="w-3 h-3" /> Activate
                          </button>
                        )}
                        {a.lifecycleState === "active" && (
                          <button type="button" onClick={() => void callJson(`/api/workforce/agents/${a.id}/lifecycle`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "pause" }) }, `${a.name} paused.`)} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-raised border border-divider text-[11px] cursor-pointer">
                            <Pause className="w-3 h-3" /> Pause
                          </button>
                        )}
                        {a.lifecycleState === "paused" && (
                          <button type="button" onClick={() => void callJson(`/api/workforce/agents/${a.id}/lifecycle`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "activate" }) }, `${a.name} resumed.`)} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-selected-surface text-selected text-[11px] cursor-pointer">
                            <Play className="w-3 h-3" /> Resume
                          </button>
                        )}
                        <button type="button" onClick={() => void callJson(`/api/workforce/agents/${a.id}/lifecycle`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "duplicate" }) }, `Duplicated ${a.name} as draft.`)} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-raised border border-divider text-[11px] cursor-pointer">
                          <Copy className="w-3 h-3" /> Duplicate
                        </button>
                        <button type="button" onClick={() => void callJson(`/api/workforce/agents/${a.id}`, { method: "DELETE" }, `${a.name} archived.`)} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-state-error/15 text-state-error-ink text-[11px] cursor-pointer">
                          <Archive className="w-3 h-3" /> Archive
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {/* Reuse existing AgentsSection directly below so zero functionality is lost or duplicated! */}
            <div className="rounded-xl border border-divider overflow-hidden bg-surface p-2 sm:p-4">
              <AgentsSection />
            </div>
          </div>
        )}

        {view === "builder" && (
          <div className="space-y-4">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-ink">Natural-Language Agent Builder (Preview-First)</h2>
              <p className="text-ink-secondary">Describe responsibilities in plain English. Generated employees start safely as <strong>Draft (Level 2)</strong> and never auto-activate with unreviewed permissions.</p>
              <textarea
                rows={3}
                value={builderPrompt}
                onChange={(e) => setBuilderPrompt(e.target.value)}
                className="w-full rounded-lg bg-canvas-alt border border-control-border p-3 text-ink text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await callJson("/api/workforce/builder/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: builderPrompt }) }, "Draft preview generated (not activated).");
                    if (res?.data) setBuilderPreview(res.data);
                  }}
                  className="rounded-lg bg-action hover:bg-action-hover text-on-action px-4 py-2 font-medium cursor-pointer"
                >
                  Generate Preview
                </button>
                {builderPreview?.definition && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await callJson("/api/workforce/agents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ definition: builderPreview.definition }) }, "Agent saved as Draft (review & activate in AI Employees).");
                      if (res?.ok) setBuilderPreview(null);
                    }}
                    className="rounded-lg bg-selected-surface text-selected border border-selected/25 px-4 py-2 font-medium cursor-pointer"
                  >
                    Save as Draft Employee
                  </button>
                )}
              </div>
              {builderPreview && (
                <div className="rounded-lg bg-canvas-alt border border-selected/25 p-4 space-y-2">
                  <p className="font-semibold text-ink">{builderPreview.definition.name} ({builderPreview.definition.role} · L{builderPreview.definition.autonomyLevel})</p>
                  <p className="text-ink-secondary">Tools: {(builderPreview.definition.allowedTools || []).join(", ") || "none"}</p>
                  <p className="text-ink-secondary">Permissions: {(builderPreview.definition.permissions || []).join(", ")}</p>
                  {builderPreview.approvalWarnings?.length > 0 && (
                    <p className="text-selected">Approval notes: {builderPreview.approvalWarnings.join(" · ")}</p>
                  )}
                  {builderPreview.missingConnections?.length > 0 && (
                    <p className="text-state-error-ink">Missing connections: {builderPreview.missingConnections.join(", ")}</p>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-ink">12 Ready-to-Configure Specialist Templates</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {templates.specialists.map((tpl) => (
                  <div key={tpl.key} className="rounded-lg bg-canvas-alt border border-divider p-3.5 space-y-2">
                    <p className="font-semibold text-ink">{tpl.name}</p>
                    <p className="text-[11px] text-ink-secondary">{tpl.description}</p>
                    <button
                      type="button"
                      onClick={() =>
                        void callJson(
                          "/api/workforce/agents",
                          {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              definition: {
                                name: tpl.name,
                                description: tpl.description,
                                role: tpl.role,
                                departmentKey: tpl.departmentKey,
                                templateKey: tpl.key,
                                instructions: `${tpl.description}\n${tpl.responsibilities}`,
                                responsibilities: tpl.responsibilities,
                                permissions: tpl.permissions,
                                allowedTools: tpl.allowedTools,
                                prohibitedActions: tpl.prohibitedActions,
                                autonomyLevel: Math.min(2, tpl.recommendedAutonomy),
                                requireHumanApproval: true,
                              },
                            }),
                          },
                          `Added ${tpl.name} as draft.`
                        )
                      }
                      className="px-2.5 py-1 rounded bg-action text-on-action text-[11px] font-medium cursor-pointer"
                    >
                      Use Template (Draft)
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {view === "teams" && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink">Create Department / Multi-Agent Team</h2>
              <div className="flex flex-wrap gap-2">
                <input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="Team name (e.g. Sales & Ops)" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink flex-1 min-w-[200px]" />
                <input value={teamDept} onChange={(e) => setTeamDept(e.target.value)} placeholder="Department" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink w-40" />
                <button
                  type="button"
                  onClick={() => void callJson("/api/workforce/teams", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: teamName || "Sales & Ops Team", departmentKey: teamDept, supervisorAgentId: agents[0]?.id ?? null, memberAgentIds: agents.slice(0, 2).map((a, i) => ({ agentId: a.id, role: i === 0 ? "supervisor" : "specialist" })) }) }, "Team created.")}
                  className="rounded-lg bg-action text-on-action px-4 py-2 font-medium cursor-pointer"
                >
                  Create Team
                </button>
              </div>
            </div>
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink">Active Teams ({teams.length}) &amp; 12 Industry Blueprints</h2>
              {teams.length > 0 && (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pb-3 border-b border-divider">
                  {teams.map((t) => (
                    <div key={t.id} className="rounded-lg bg-canvas-alt border border-selected/25 p-3">
                      <p className="font-semibold text-ink">{t.name}</p>
                      <p className="text-[10px] text-ink-muted">{t.department_key || "general"} · max depth {t.max_delegation_depth} · {t.status}</p>
                    </div>
                  ))}
                </div>
              )}
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {templates.industryTeams.map((ind) => (
                  <div key={ind.key} className="rounded-lg bg-canvas-alt border border-divider p-3 space-y-1">
                    <p className="font-semibold text-ink">{ind.name}</p>
                    <p className="text-[10px] text-ink-secondary">{ind.safetyGuardrails?.[0]}</p>
                    {ind.isHealthcareAdminOnly && <p className="text-[10px] text-selected">Administrative only — zero medical decisions.</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {view === "tasks" && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Durable Task Graphs ({runs.length})</h2>
              <div className="flex gap-1">
                <button type="button" onClick={() => setTaskViewMode("visual")} aria-pressed={taskViewMode === "visual"} className={cn("inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] cursor-pointer", taskViewMode === "visual" ? "bg-selected-surface text-selected border-selected/25" : "bg-raised border-divider text-ink-secondary")}><LayoutGrid className="w-3 h-3" /> Visual</button>
                <button type="button" onClick={() => setTaskViewMode("list")} aria-pressed={taskViewMode === "list"} className={cn("inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] cursor-pointer", taskViewMode === "list" ? "bg-selected-surface text-selected border-selected/25" : "bg-raised border-divider text-ink-secondary")}><List className="w-3 h-3" /> List</button>
              </div>
            </div>
            {runs.length === 0 ? (
              <p className="text-ink-muted py-6">No task graphs executed yet. Create a team or run a cross-app workflow.</p>
            ) : taskViewMode === "visual" ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {runs.map((g) => (
                  <div key={g.id} className="rounded-lg bg-canvas-alt border border-divider p-3.5 space-y-2">
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-ink truncate">{g.title}</span>
                      <span className="font-[family-name:var(--font-sx-mono)] text-[10px] px-1.5 py-0.5 rounded bg-raised border border-divider">{g.state}</span>
                    </div>
                    <p className="text-[10px] text-ink-muted">Depth {g.delegation_depth}/{g.max_delegation_depth} · Messages {g.messages_count}</p>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => void callJson(`/api/workforce/runs/${g.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "pause" }) }, "Run paused.")} className="px-2 py-1 rounded bg-raised border border-divider text-[11px] cursor-pointer">Pause</button>
                      <button type="button" onClick={() => void callJson(`/api/workforce/runs/${g.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "cancel" }) }, "Run cancelled.")} className="px-2 py-1 rounded bg-state-error/15 text-state-error-ink text-[11px] cursor-pointer">Cancel</button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="border-b border-divider text-ink-muted"><tr><th className="py-2 pr-3">Title</th><th className="py-2 pr-3">State</th><th className="py-2 pr-3">Depth</th><th className="py-2">Trigger</th></tr></thead>
                  <tbody className="divide-y divide-divider">
                    {runs.map((g) => (
                      <tr key={g.id}><td className="py-2 pr-3">{g.title}</td><td className="py-2 pr-3 font-[family-name:var(--font-sx-mono)] text-[10px]">{g.state}</td><td className="py-2 pr-3">{g.delegation_depth}</td><td className="py-2 text-ink-secondary">{g.trigger_source}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {view === "workflows" && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink">Natural-Language Workflow Builder</h2>
              <div className="flex flex-col sm:flex-row gap-2">
                <input value={wfPrompt} onChange={(e) => setWfPrompt(e.target.value)} placeholder="e.g. When a new lead arrives, retrieve pricing, draft quote, check calendar, and create follow-up task" className="flex-1 rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await callJson("/api/workforce/workflows/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: wfPrompt }) }, "DAG workflow preview generated.");
                    if (res?.data) setWfPreview(res.data);
                  }}
                  className="rounded-lg bg-action text-on-action px-4 py-2 font-medium shrink-0 cursor-pointer"
                >
                  Preview Workflow
                </button>
              </div>
              {wfPreview && (
                <div className="rounded-lg bg-canvas-alt border border-selected/25 p-3 space-y-1.5">
                  <p className="font-semibold text-ink">{wfPreview.workflowName} · trigger={wfPreview.triggerType} · valid={String(wfPreview.validation?.valid)}</p>
                  <p className="text-ink-secondary">{(wfPreview.steps || []).map((s: any) => `${s.id} (${s.capabilityId})`).join(" → ")}</p>
                </div>
              )}
            </div>
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink">Cross-Application Business Workflows</h2>
              <div className="grid md:grid-cols-2 gap-3">
                {templates.crossAppWorkflows.map((wf) => (
                  <div key={wf.key} className="rounded-lg bg-canvas-alt border border-divider p-3.5 space-y-2">
                    <p className="font-semibold text-ink">{wf.title}</p>
                    <ul className="space-y-1 text-[11px] text-ink-secondary">
                      {wf.steps.map((s: any) => (
                        <li key={s.key} className="flex justify-between gap-2">
                          <span>{s.label}</span>
                          <span className="font-[family-name:var(--font-sx-mono)] text-[9px] text-ink-muted shrink-0">{s.availability}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {view === "apps" && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink">Connected Accounts &amp; External Applications</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {legacyAccounts.map((acc) => (
                  <div key={acc.id} className="rounded-lg bg-canvas-alt border border-selected/25 p-3">
                    <p className="font-semibold text-ink">{acc.provider}</p>
                    <p className="text-[10px] text-ink-secondary">{acc.account_identifier || acc.account_name || "Workspace link"} · {acc.status}</p>
                  </div>
                ))}
                {connections.map((conn) => (
                  <div key={conn.id} className="rounded-lg bg-canvas-alt border border-divider p-3 space-y-1.5">
                    <p className="font-semibold text-ink">{conn.instanceLabel} ({conn.providerKey})</p>
                    <p className="text-[10px] font-[family-name:var(--font-sx-mono)] text-ink-muted">{conn.status} · {conn.encryptionKeyVersion}</p>
                    <button type="button" onClick={() => void callJson(`/api/workforce/connections/${conn.id}`, { method: "DELETE" }, "Connection revoked.")} className="px-2 py-1 rounded bg-state-error/15 text-state-error-ink text-[10px] cursor-pointer">Revoke</button>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink">Integration Catalog (Honest D-03 Readiness States)</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {catalog.map((item) => (
                  <div key={item.providerKey} className="rounded-lg bg-canvas-alt border border-divider p-3 space-y-1">
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-ink">{item.displayName}</span>
                      <span className="text-[9px] font-[family-name:var(--font-sx-mono)] px-1.5 py-0.5 rounded bg-raised border border-divider shrink-0">{item.tier}</span>
                    </div>
                    <p className="text-[10px] font-[family-name:var(--font-sx-mono)] text-selected">{item.readiness?.state}</p>
                    <p className="text-[10px] text-ink-secondary">{item.readiness?.note}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {view === "tools" && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink">Register Remote HTTPS MCP Server (Streamable HTTP Only)</h2>
              <p className="text-ink-secondary">All discovered tools start quarantined until approved with pinned SHA-256 schema and description hashes. Local stdio, shell, and filesystem access are disabled.</p>
              <div className="grid sm:grid-cols-3 gap-2">
                <input value={mcpLabel} onChange={(e) => setMcpLabel(e.target.value)} placeholder="Label (e.g. Ops Tools)" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input value={mcpUrl} onChange={(e) => setMcpUrl(e.target.value)} placeholder="https://mcp.example.com/mcp" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input type="password" value={mcpToken} onChange={(e) => setMcpToken(e.target.value)} placeholder="Optional bearer token (enc:v2)" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
              </div>
              <button
                type="button"
                onClick={() => void callJson("/api/workforce/mcp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ instanceLabel: mcpLabel || "Remote MCP", endpointUrl: mcpUrl, bearerToken: mcpToken || undefined }) }, "Remote MCP server registered & discovered.")}
                className="rounded-lg bg-action text-on-action px-4 py-2 font-medium cursor-pointer"
              >
                Connect &amp; Discover Tools
              </button>
            </div>
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-2">
              <h2 className="text-sm font-semibold text-ink">Discovered MCP Tools ({mcpTools.length}) · Servers ({mcpServers.length})</h2>
              {mcpTools.length === 0 ? (
                <p className="text-ink-muted py-4">No remote MCP tools discovered yet.</p>
              ) : (
                mcpTools.map((t) => (
                  <div key={t.id} className="rounded-lg bg-canvas-alt border border-divider p-3 flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <p className="font-[family-name:var(--font-sx-mono)] text-[11px] text-ink">{t.capability_id} · {t.approval_state}</p>
                      <p className="text-[10px] text-ink-secondary">{t.description_sanitized} {t.injection_flagged ? "· FLAGGED" : ""}</p>
                    </div>
                    <div className="flex gap-1.5">
                      {!t.injection_flagged && !t.is_mutating_hint && (
                        <button type="button" onClick={() => void callJson(`/api/workforce/mcp/${t.mcp_server_id}/tools/${t.id}/approve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision: "approved_read" }) }, "Approved read tool.")} className="px-2 py-1 rounded bg-selected-surface text-selected text-[10px] cursor-pointer">Approve Read</button>
                      )}
                      {!t.injection_flagged && (
                        <button type="button" onClick={() => void callJson(`/api/workforce/mcp/${t.mcp_server_id}/tools/${t.id}/approve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision: "approved_write" }) }, "Approved write (Class C gated).")} className="px-2 py-1 rounded bg-action text-on-action text-[10px] cursor-pointer">Approve Write</button>
                      )}
                      <button type="button" onClick={() => void callJson(`/api/workforce/mcp/${t.mcp_server_id}/tools/${t.id}/approve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision: "revoked" }) }, "Tool revoked.")} className="px-2 py-1 rounded bg-state-error/15 text-state-error-ink text-[10px] cursor-pointer">Revoke</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {view === "memory" && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink">Add Scoped Agent Memory (Zero Secrets Allowed)</h2>
              <div className="grid sm:grid-cols-3 gap-2">
                <select value={memAgentId} onChange={(e) => setMemAgentId(e.target.value)} className="rounded-lg bg-canvas-alt border border-control-border px-2.5 py-2 text-ink">
                  {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
                <input value={memKey} onChange={(e) => setMemKey(e.target.value)} placeholder="Memory key" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
                <input value={memContent} onChange={(e) => setMemContent(e.target.value)} placeholder="Verified operational note" className="rounded-lg bg-canvas-alt border border-control-border px-3 py-2 text-ink" />
              </div>
              <button type="button" onClick={() => void callJson("/api/workforce/memory", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agentId: memAgentId, memoryKey: memKey, content: memContent }) }, "Scoped memory saved.")} className="rounded-lg bg-action text-on-action px-4 py-2 font-medium cursor-pointer">Save Memory</button>
            </div>
            <div className="rounded-xl bg-surface border border-divider p-5 space-y-2">
              <h2 className="text-sm font-semibold text-ink">Stored Memories ({memories.length})</h2>
              {memories.map((m) => (
                <div key={m.id} className="rounded-lg bg-canvas-alt border border-divider p-3 flex justify-between gap-2">
                  <div><p className="font-[family-name:var(--font-sx-mono)] text-[10px] text-selected">{m.memoryKey}</p><p className="text-ink-secondary">{m.content}</p></div>
                  <button type="button" onClick={() => void callJson(`/api/workforce/memory?id=${m.id}`, { method: "DELETE" }, "Memory deleted.")} className="text-state-error-ink text-[11px] cursor-pointer">Delete</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {(view === "activity" || view === "performance") && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-ink">{view === "activity" ? "Live Execution Activity" : "Workforce Performance & Evaluations"}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-lg bg-canvas-alt border border-divider p-3"><p className="text-ink-muted">Completed</p><p className="text-lg font-semibold tabular-nums">{obs?.totals?.completedGraphs ?? 0}</p></div>
              <div className="rounded-lg bg-canvas-alt border border-divider p-3"><p className="text-ink-muted">Failed</p><p className="text-lg font-semibold tabular-nums">{obs?.totals?.failedGraphs ?? 0}</p></div>
              <div className="rounded-lg bg-canvas-alt border border-divider p-3"><p className="text-ink-muted">Evals Passed</p><p className="text-lg font-semibold tabular-nums">{obs?.totals?.evalsPassed ?? 0}</p></div>
              <div className="rounded-lg bg-canvas-alt border border-divider p-3"><p className="text-ink-muted">Messages</p><p className="text-lg font-semibold tabular-nums">{obs?.totals?.messages ?? 0}</p></div>
            </div>
          </div>
        )}

        {view === "approvals" && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <h2 className="text-sm font-semibold text-ink">Bound Approvals ({approvals.length})</h2>
              <Link href="/dashboard/autopilot" className="text-selected hover:underline">Open full queue</Link>
            </div>
            {approvals.length === 0 ? <p className="text-ink-muted">No pending approvals.</p> : approvals.map((a) => (
              <div key={a.id} className="rounded-lg bg-canvas-alt border border-divider p-3 flex justify-between gap-2">
                <span className="font-[family-name:var(--font-sx-mono)]">{a.capability_id} ({a.status})</span>
                <span className="text-ink-muted">{a.risk_class}</span>
              </div>
            ))}
          </div>
        )}

        {(view === "schedules" || view === "objectives") && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <h2 className="text-sm font-semibold text-ink">{view === "schedules" ? "Schedules & Proactive Triggers" : `Active Objectives (${objectives.length})`}</h2>
              <Link href="/dashboard/autopilot" className="text-selected hover:underline">Manage in Autopilot</Link>
            </div>
            <p className="text-ink-secondary">Proactive schedules respect Level 2 safe defaults, fair round-robin scanning, cooldowns, and zero-work skip.</p>
          </div>
        )}

        {view === "impact" && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-ink">Workforce Impact Center</h2>
            <p className="text-ink-secondary">{impact?.methodology}</p>
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="rounded-lg bg-canvas-alt border border-divider p-3"><p className="text-ink-muted">Verified Graphs Completed</p><p className="text-xl font-semibold tabular-nums">{impact?.workforceVerified?.taskGraphsCompleted ?? 0}</p></div>
              <div className="rounded-lg bg-canvas-alt border border-divider p-3"><p className="text-ink-muted">Reliability</p><p className="text-xl font-semibold tabular-nums">{impact?.workforceVerified?.reliabilityPct !== null && impact?.workforceVerified?.reliabilityPct !== undefined ? `${impact.workforceVerified.reliabilityPct}%` : "—"}</p></div>
              <div className="rounded-lg bg-canvas-alt border border-divider p-3"><p className="text-ink-muted">Est. Minutes Saved (ESTIMATE)</p><p className="text-xl font-semibold tabular-nums">{impact?.labeledEstimates?.estimatedMinutesSavedTotal ?? 0}</p></div>
            </div>
          </div>
        )}

        {view === "budgets" && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-ink">Budgets, Slots &amp; Usage Attribution</h2>
            <p className="text-ink-secondary">{budgets?.billingNote}</p>
            <div className="grid sm:grid-cols-3 gap-2.5 font-[family-name:var(--font-sx-mono)] text-[11px]">
              <div className="rounded-lg bg-canvas-alt border border-divider p-3">Custom Slots: {slots?.customActiveCount ?? 0}/{slots?.customLimit ?? 1}</div>
              <div className="rounded-lg bg-canvas-alt border border-divider p-3">BG Credits: {budgets?.utilization?.orgUsedCredits ?? 0}/{budgets?.utilization?.orgLimitCredits ?? 500}</div>
              <div className="rounded-lg bg-canvas-alt border border-divider p-3">Tokens: {budgets?.utilization?.orgProviderTokensUsed ?? 0}/{budgets?.utilization?.orgProviderTokensLimit ?? 2000000}</div>
            </div>
          </div>
        )}

        {view === "settings" && (
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-2 text-xs">
            <h2 className="text-sm font-semibold text-ink">Workforce Governance Settings</h2>
            <p className="text-ink-secondary">Default autonomy remains Level 2 (Copilot). Class D actions are unconditionally blocked. Manage workspace autonomy ceilings and emergency pause in Autopilot Settings.</p>
            <Link href="/dashboard/autopilot" className="inline-flex items-center rounded-lg bg-action text-on-action px-3.5 py-1.5 font-medium">Open Autopilot Settings</Link>
          </div>
        )}
      </div>
    </div>
  );
}

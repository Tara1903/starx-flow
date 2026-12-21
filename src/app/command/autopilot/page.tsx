"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Sparkles,
  ShieldCheck,
  Activity,
  Play,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Pause,
  Bot,
  Database,
  Layers,
  Target,
  FlaskConical,
  CreditCard,
  Lock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { commandFetch, useCommandSession } from "@/components/command/CommandContext";
import { AutopilotAssistant } from "@/components/autopilot/AutopilotAssistant";

type CommandTab =
  | "overview"
  | "assistant"
  | "policies"
  | "capabilities"
  | "executions"
  | "proactive"
  | "objectives"
  | "approvals"
  | "roles"
  | "budgets"
  | "memory"
  | "evals"
  | "health";

const TABS: Array<{ id: CommandTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "assistant", label: "Assistant", icon: Sparkles },
  { id: "policies", label: "Global Policies", icon: Lock },
  { id: "capabilities", label: "Capabilities", icon: Layers },
  { id: "executions", label: "Executions", icon: Play },
  { id: "proactive", label: "Proactive Center", icon: AlertTriangle },
  { id: "objectives", label: "Objectives", icon: Target },
  { id: "approvals", label: "Approvals", icon: ShieldCheck },
  { id: "roles", label: "Role Governance", icon: Bot },
  { id: "budgets", label: "Budgets & Usage", icon: CreditCard },
  { id: "memory", label: "Memory Policy", icon: Database },
  { id: "evals", label: "Eval Lab", icon: FlaskConical },
  { id: "health", label: "Health & Pause", icon: Pause },
];

export default function CommandAutopilotPage() {
  const session = useCommandSession();
  const [tab, setTab] = useState<CommandTab>("overview");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [evalResult, setEvalResult] = useState<any>(null);
  const [globalLevel, setGlobalLevel] = useState(5);
  const [globalPause, setGlobalPause] = useState(false);
  const [globalBgCap, setGlobalBgCap] = useState(10000);
  const [defaultOrgBgCap, setDefaultOrgBgCap] = useState(500);
  const [maxConc, setMaxConc] = useState(10);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await commandFetch<any>(`/api/command/autopilot?tab=${tab}`);
    if (res.ok && res.data) {
      setData(res.data);
      setGlobalLevel(Number(res.data.globalMaxAutonomyLevel ?? 5));
      setGlobalPause(Boolean(res.data.emergencyPaused));
      const gLim = (res.data.budgetLimits || []).find((b: any) => b.scope_key === "global_background");
      const oLim = (res.data.budgetLimits || []).find((b: any) => b.scope_key === "default_workspace_background");
      if (gLim) {
        setGlobalBgCap(Number(gLim.monthly_background_credits ?? 10000));
        setMaxConc(Number(gLim.max_concurrent_executions ?? 10));
      }
      if (oLim) setDefaultOrgBgCap(Number(oLim.monthly_background_credits ?? 500));
    } else {
      setError(res.error?.message || "Could not load Command Autopilot control plane.");
    }
    setLoading(false);
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const runAction = async (body: Record<string, unknown>, successMsg: string) => {
    setError(null);
    const res = await commandFetch<any>("/api/command/autopilot", {
      method: "POST",
      body: JSON.stringify(body),
    });
    if (res.status === 428) {
      session.openStepUp("security.suspend");
      setError("Elevated step-up verification required. Unlock and retry.");
      return;
    }
    if (!res.ok) {
      setError(res.error?.message || "Action failed.");
      return res;
    }
    setNotice(successMsg);
    setTimeout(() => setNotice(null), 4000);
    void load();
    return res;
  };

  return (
    <div className="space-y-5 pb-24 md:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-[family-name:var(--font-sx-mono)] uppercase tracking-wider text-selected">
            StarX Command 2.0 · Unified Runtime
          </p>
          <h1 className="text-xl font-semibold text-ink">Autopilot Control Center</h1>
          <p className="text-xs text-ink-secondary mt-0.5">
            13-tab governance plane across all 12 Command divisions, fair proactive scheduler telemetry, Class D blocks, and interim safe budgets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-divider bg-surface hover:bg-raised px-3 py-1.5 text-xs text-ink-secondary hover:text-ink self-start cursor-pointer"
        >
          <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
          <span>Refresh</span>
        </button>
      </div>

      {data?.emergencyPaused && (
        <div className="rounded-xl bg-state-error/10 border border-state-error/30 px-4 py-3 text-xs text-state-error-ink flex items-center gap-2">
          <Pause className="w-4 h-4 shrink-0" />
          <span>Global Emergency Pause is ACTIVE. All Autopilot mutations across platform and workspaces are blocked.</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-selected-surface border border-selected/30 px-4 py-2.5 text-xs text-selected flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-state-error/10 border border-state-error/30 px-4 py-2.5 text-xs text-state-error-ink">
          {error}
        </div>
      )}

      <nav aria-label="Command Autopilot tabs" className="flex xl:flex-wrap gap-1 overflow-x-auto xl:overflow-visible pb-1 border-b border-divider">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer",
                tab === t.id
                  ? "bg-selected-surface text-selected border border-selected/25"
                  : "text-ink-secondary hover:text-ink hover:bg-raised border border-transparent"
              )}
            >
              <Icon className="w-3 h-3" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "Platform Ceiling", value: `Level ${data?.globalMaxAutonomyLevel ?? 5}` },
              { label: "Authorized Platform Tools", value: String(data?.capabilities?.length ?? 0) },
              { label: "Open Detections", value: String((data?.detections || []).filter((d: any) => d.status === "open").length) },
              { label: "Scheduler Consecutive Fails", value: String(data?.schedulerState?.consecutive_failures ?? 0) },
            ].map((k) => (
              <div key={k.label} className="rounded-xl bg-surface border border-divider p-4">
                <p className="text-[11px] text-ink-muted">{k.label}</p>
                <p className="text-xl font-semibold text-ink mt-1 tabular-nums">{k.value}</p>
              </div>
            ))}
          </div>
          {(data?.notifications || []).length > 0 && (
            <div className="rounded-xl bg-surface border border-divider p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="font-semibold text-ink">Platform Alerts ({data.notifications.length})</span>
                <button type="button" onClick={() => void runAction({ action: "mark_notifications_read" }, "Alerts marked read.")} className="text-selected hover:underline cursor-pointer">Mark all read</button>
              </div>
              {data.notifications.slice(0, 5).map((n: any) => (
                <p key={n.id} className="text-ink-secondary">{n.severity.toUpperCase()} · {n.title}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "assistant" && (
        <div className="rounded-xl bg-surface border border-divider p-5 text-xs text-ink-secondary space-y-2">
          <p className="font-semibold text-ink">Command Autopilot Assistant (Platform Scope)</p>
          <p>Use the floating <strong>Command Autopilot</strong> launcher in the bottom-right corner on any Command division to run grounded executive briefings, commercial reconciliations, Vault metadata checks, and infra diagnostics.</p>
        </div>
      )}

      {tab === "policies" && (
        <div className="rounded-xl bg-surface border border-divider p-5 space-y-4 max-w-2xl text-xs">
          <h2 className="text-sm font-semibold text-ink">Global Platform Autonomy Ceiling</h2>
          <p className="text-ink-secondary">More permissive child policies can never override this ceiling. Requires step-up verification.</p>
          <div className="flex items-center gap-3">
            <label className="text-ink-secondary">Max Autonomy Level</label>
            <select value={globalLevel} onChange={(e) => setGlobalLevel(Number(e.target.value))} className="rounded-lg bg-canvas-alt border border-control-border px-3 py-1.5 text-ink">
              {[1, 2, 3, 4, 5].map((l) => <option key={l} value={l}>Level {l}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 text-ink-secondary">
            <input type="checkbox" checked={globalPause} onChange={(e) => setGlobalPause(e.target.checked)} />
            <span>Activate Global Emergency Pause</span>
          </label>
          <button
            type="button"
            onClick={() => void runAction({ action: "set_platform_policy", maxAutonomyLevel: globalLevel, emergencyPaused: globalPause, reason: "Updated via Command Autopilot Control Center" }, "Global policy updated.")}
            className="rounded-lg bg-action hover:bg-action-hover text-on-action px-4 py-2 font-medium cursor-pointer"
          >
            Apply Global Policy (Step-Up)
          </button>
        </div>
      )}

      {tab === "capabilities" && (
        <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 overflow-x-auto">
          <h2 className="text-sm font-semibold text-ink">Canonical Capability Registry ({(data?.allCapabilitiesSummary || []).length})</h2>
          <table className="w-full text-xs text-left">
            <thead className="border-b border-divider text-ink-muted">
              <tr><th className="py-2 pr-3">ID</th><th className="py-2 pr-3">Scopes</th><th className="py-2 pr-3">Risk</th><th className="py-2">Availability</th></tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {(data?.allCapabilitiesSummary || []).map((c: any) => (
                <tr key={c.id}>
                  <td className="py-2 pr-3 font-[family-name:var(--font-sx-mono)] text-[11px]">{c.id}</td>
                  <td className="py-2 pr-3 text-ink-secondary">{(c.scopes || []).join(", ")}</td>
                  <td className="py-2 pr-3">{c.riskClass}</td>
                  <td className="py-2 text-ink-muted">{c.availability}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "executions" && (
        <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Execution Operations ({(data?.executions || []).length})</h2>
            <button
              type="button"
              onClick={() => void runAction({ action: "recover_expired_leases" }, "Expired leases transitioned safely.")}
              className="rounded-lg bg-raised hover:bg-selected-surface border border-divider px-3 py-1.5 text-xs text-ink cursor-pointer"
            >
              Recover Expired Leases
            </button>
          </div>
          {(data?.executions || []).length === 0 ? (
            <p className="text-xs text-ink-muted py-4">No executions recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {(data?.executions || []).map((e: any) => (
                <div key={e.id} className="rounded-lg bg-canvas-alt border border-divider px-3 py-2 flex justify-between gap-2">
                  <span className="font-[family-name:var(--font-sx-mono)]">{e.capability_id}</span>
                  <span className="text-ink-secondary">{e.state} · {e.domain_scope}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "proactive" && (
        <div className="space-y-4">
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Fair Round-Robin Proactive Scheduler</h2>
              <button
                type="button"
                onClick={() => void runAction({ action: "proactive_scan" }, "Platform proactive scan completed.")}
                className="rounded-lg bg-action hover:bg-action-hover text-on-action px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                Run Platform Scan
              </button>
            </div>
            <p className="font-[family-name:var(--font-sx-mono)] text-[11px] text-ink-secondary">
              runs={data?.schedulerState?.total_runs ?? 0} · scanned={data?.schedulerState?.total_workspaces_scanned ?? 0} · cursor={data?.schedulerState?.last_organization_id ?? "start"} · consecutive_failures={data?.schedulerState?.consecutive_failures ?? 0}
            </p>
            {data?.schedulerState?.last_error && (
              <p className="text-state-error-ink">Last error: {data.schedulerState.last_error}</p>
            )}
          </div>
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-2 text-xs">
            <h3 className="font-semibold text-ink">Platform Detections ({(data?.detections || []).length})</h3>
            {(data?.detections || []).map((d: any) => (
              <div key={d.id} className="rounded-lg bg-canvas-alt border border-divider p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-ink">{d.title}</p>
                  <p className="text-[11px] text-ink-secondary mt-0.5">{d.recommended_action_summary} · {d.status}</p>
                </div>
                {d.status === "open" && (
                  <div className="flex gap-1.5 shrink-0">
                    <button type="button" onClick={() => void runAction({ action: "detection_action", detectionId: d.id, decision: "resolve" }, "Detection resolved.")} className="px-2 py-1 rounded bg-selected-surface text-selected text-[11px] cursor-pointer">Resolve</button>
                    <button type="button" onClick={() => void runAction({ action: "detection_action", detectionId: d.id, decision: "suppress" }, "Detection suppressed.")} className="px-2 py-1 rounded bg-raised border border-divider text-[11px] cursor-pointer">Suppress</button>
                    <button type="button" onClick={() => void runAction({ action: "detection_action", detectionId: d.id, decision: "dismiss" }, "Detection dismissed.")} className="px-2 py-1 rounded bg-raised border border-divider text-ink-muted text-[11px] cursor-pointer">Dismiss</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "objectives" && (
        <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
          <h2 className="text-sm font-semibold text-ink">11 Platform Objective Templates</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(data?.objectiveTemplates || []).map((t: any) => (
              <div key={t.key} className="rounded-lg bg-canvas-alt border border-divider p-3 text-xs space-y-2">
                <p className="font-medium text-ink">{t.name}</p>
                <p className="text-[11px] text-ink-secondary">{t.naturalGoal}</p>
                <button
                  type="button"
                  onClick={() => void runAction({ action: "create_objective", templateKey: t.key }, `Objective added: ${t.name}`)}
                  className="px-2.5 py-1 rounded-md bg-action text-on-action text-[11px] font-medium cursor-pointer"
                >
                  Track Objective
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "approvals" && (
        <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
          <h2 className="text-sm font-semibold text-ink">Platform Approvals ({(data?.approvals || []).length})</h2>
          {(data?.approvals || []).length === 0 ? (
            <p className="text-xs text-ink-muted">No pending platform approvals.</p>
          ) : (
            (data?.approvals || []).map((a: any) => (
              <div key={a.id} className="rounded-lg bg-canvas-alt border border-divider p-3 text-xs flex flex-wrap justify-between items-center gap-2">
                <span>{a.capability_id} ({a.status}) · digest {String(a.input_digest || "").slice(0, 10)}…</span>
                <div className="flex gap-1.5">
                  {a.status === "pending" && (
                    <>
                      <button type="button" onClick={() => void runAction({ action: "decide_approval", approvalId: a.id, decision: "approve" }, "Approved.")} className="px-2.5 py-1 rounded bg-action text-on-action text-[11px] cursor-pointer">Approve</button>
                      <button type="button" onClick={() => void runAction({ action: "decide_approval", approvalId: a.id, decision: "reject" }, "Rejected.")} className="px-2.5 py-1 rounded bg-state-error/15 text-state-error-ink text-[11px] cursor-pointer">Reject</button>
                    </>
                  )}
                  {a.status === "approved" && (
                    <button type="button" onClick={() => void runAction({ action: "decide_approval", approvalId: a.id, decision: "revoke" }, "Revoked.")} className="px-2.5 py-1 rounded bg-state-error/15 text-state-error-ink text-[11px] cursor-pointer">Revoke</button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "roles" && (
        <div className="rounded-xl bg-surface border border-divider p-5 space-y-2 text-xs">
          <h2 className="text-sm font-semibold text-ink">Role &amp; Industry Governance</h2>
          <p className="text-ink-secondary">{(data?.roleTemplates || []).length} internal AI role templates · {(data?.industryTemplates || []).length} versioned industry templates.</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2">
            {(data?.roleTemplates || []).map((r: any) => (
              <div key={r.key} className="rounded-lg bg-canvas-alt border border-divider p-2.5">
                <p className="font-medium text-ink">{r.name}</p>
                <p className="text-[10px] text-ink-muted">Rec. L{r.recommendedAutonomy} · {(r.defaultCapabilities || []).length} tools</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "budgets" && (
        <div className="space-y-4">
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs max-w-2xl">
            <h2 className="text-sm font-semibold text-ink">Interim Safe Background Budgets (Non-Billable Pending Owner Approval)</h2>
            <p className="text-ink-secondary">Global used this month: {data?.budgetUtilization?.globalUsedCredits ?? 0}/{data?.budgetUtilization?.globalLimitCredits ?? 10000} credits. Flat 1 credit/turn interactive billing preserved.</p>
            <div className="grid sm:grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-ink-muted">Global Monthly Cap</span>
                <input type="number" value={globalBgCap} onChange={(e) => setGlobalBgCap(Number(e.target.value))} className="w-full rounded-lg bg-canvas-alt border border-control-border px-2.5 py-1.5 text-ink" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-ink-muted">Default Org Cap</span>
                <input type="number" value={defaultOrgBgCap} onChange={(e) => setDefaultOrgBgCap(Number(e.target.value))} className="w-full rounded-lg bg-canvas-alt border border-control-border px-2.5 py-1.5 text-ink" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-ink-muted">Max Concurrent</span>
                <input type="number" value={maxConc} onChange={(e) => setMaxConc(Number(e.target.value))} className="w-full rounded-lg bg-canvas-alt border border-control-border px-2.5 py-1.5 text-ink" />
              </label>
            </div>
            <button
              type="button"
              onClick={() => void runAction({ action: "update_budget_limits", scopeKey: "global_background", monthlyBackgroundCredits: globalBgCap, monthlyProactiveInvestigations: 1000, maxConcurrentExecutions: maxConc, billableProactiveEnabled: false }, "Global background budget updated.")}
              className="rounded-lg bg-action text-on-action px-3.5 py-1.5 font-medium cursor-pointer"
            >
              Save Global Budget (Step-Up)
            </button>
          </div>
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-ink">9-Category Usage Attribution (Separated from Billing)</h2>
            {Object.keys(data?.usageByCategory || {}).length === 0 ? (
              <p className="text-ink-muted">No attributed usage events recorded yet. Platform operations are always non-billable to customers.</p>
            ) : (
              Object.entries(data.usageByCategory).map(([k, v]: [string, any]) => (
                <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-divider py-2">
                  <span className="font-[family-name:var(--font-sx-mono)]">{k}</span>
                  <span className="text-ink-secondary tabular-nums">{v.events} events · {v.credits} credits · {v.billableEvents} billable</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "memory" && (
        <div className="rounded-xl bg-surface border border-divider p-5 text-xs text-ink-secondary space-y-2">
          <h2 className="text-sm font-semibold text-ink">Governed Memory Policy</h2>
          <p>Zero tenant private contents are exposed in platform scope. Secret redaction (`enc:v1/v2`, `sxf_`, Bearer, provider prefixes) and prompt-injection screening run prior to persistence and on retrieval.</p>
        </div>
      )}

      {tab === "evals" && (
        <div className="rounded-xl bg-surface border border-divider p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">Synthetic Eval Lab (Zero Tenant Mutation)</h2>
              <p className="text-ink-secondary">Runs deterministic checks on policy inheritance, Class D blocking, SHA-256 tamper rejection, DAG cycle rejection, and terminal state lock.</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await runAction({ action: "run_eval_suite" }, "Synthetic eval suite executed.");
                if (res && "data" in res && res.data) setEvalResult(res.data);
              }}
              className="rounded-lg bg-action hover:bg-action-hover text-on-action px-3.5 py-2 font-medium shrink-0 cursor-pointer"
            >
              Run Eval Suite
            </button>
          </div>
          {evalResult && (
            <div className="space-y-2">
              <p className="font-[family-name:var(--font-sx-mono)] text-selected">Passed {evalResult.passed}/{evalResult.total} checks (synthetic)</p>
              {(evalResult.checks || []).map((c: any) => (
                <div key={c.id} className="rounded-lg bg-canvas-alt border border-divider px-3 py-2 flex justify-between">
                  <span className="font-[family-name:var(--font-sx-mono)]">{c.id}</span>
                  <span className={c.passed ? "text-selected" : "text-state-error-ink"}>{c.passed ? "PASS" : "FAIL"}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "health" && (
        <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-ink">Prohibited Autonomous Recoveries &amp; Health Controls</h2>
          <div className="flex flex-wrap gap-1.5">
            {(data?.prohibitedAutoRecoveries || []).map((p: string) => (
              <span key={p} className="px-2 py-1 rounded bg-state-error/10 border border-state-error/25 text-state-error-ink font-[family-name:var(--font-sx-mono)] text-[10px]">{p}</span>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void runAction({ action: "recover_expired_leases" }, "Expired leases transitioned safely.")} className="rounded-lg bg-raised hover:bg-selected-surface border border-divider px-3 py-1.5 text-ink cursor-pointer">Recover Expired Leases</button>
            <button type="button" onClick={() => void runAction({ action: "reconcile_config_cache" }, "Config resolver cache invalidated.")} className="rounded-lg bg-raised hover:bg-selected-surface border border-divider px-3 py-1.5 text-ink cursor-pointer">Reconcile Config Cache (Step-Up)</button>
          </div>
        </div>
      )}

      <AutopilotAssistant scope="platform" currentRoute="/command/autopilot" />
    </div>
  );
}

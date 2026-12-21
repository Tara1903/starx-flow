"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Activity,
  Bot,
  Users,
  Plug,
  ShieldCheck,
  CreditCard,
  RefreshCw,
  Pause,
  CheckCircle2,
  AlertTriangle,
  Layers,
  FlaskConical,
  KeyRound,
  ArrowUpRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { commandFetch, useCommandSession } from "@/components/command/CommandContext";

type ModTab =
  | "overview"
  | "founder_workforce"
  | "customer_fleet"
  | "teams_templates"
  | "integrations_mcp"
  | "executions"
  | "budgets"
  | "governance";

const MOD_TABS: Array<{ id: ModTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "overview", label: "Overview & 12 Divisions", icon: Activity },
  { id: "founder_workforce", label: "Founder Workforce (12)", icon: Bot },
  { id: "customer_fleet", label: "Customer Fleet (Metadata)", icon: Users },
  { id: "teams_templates", label: "Teams & Templates", icon: Layers },
  { id: "integrations_mcp", label: "Integrations & MCP", icon: Plug },
  { id: "executions", label: "Executions & Durable Jobs", icon: FlaskConical },
  { id: "budgets", label: "Budgets & Secrets Status", icon: CreditCard },
  { id: "governance", label: "Emergency & Approvals", icon: ShieldCheck },
];

export default function CommandWorkforcePage() {
  const session = useCommandSession();
  const [tab, setTab] = useState<ModTab>("overview");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await commandFetch<any>("/api/command/workforce");
    if (res.ok && res.data) setData(res.data);
    else setError(res.error?.message || "Could not load Command Workforce Control Center.");
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runAction = async (body: Record<string, unknown>, okText: string) => {
    setError(null);
    const res = await commandFetch<any>("/api/command/workforce", {
      method: "POST",
      body: JSON.stringify(body),
    });
    if (res.status === 428) {
      session.openStepUp("security.suspend");
      setError("Elevated step-up verification required.");
      return;
    }
    if (!res.ok) {
      setError(res.error?.message || "Action failed.");
      return;
    }
    setNotice(okText);
    setTimeout(() => setNotice(null), 4000);
    void load();
  };

  return (
    <div className="space-y-5 pb-24 md:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-[family-name:var(--font-sx-mono)] uppercase tracking-wider text-selected">
            StarX Command 2.0 · Unified Workforce Control Center
          </p>
          <h1 className="text-xl font-semibold text-ink">Agentic Workforce Control Plane</h1>
          <p className="text-xs text-ink-secondary mt-0.5">{data?.privacyNotice || "Strict platform/customer scope separation. Zero raw customer chats or secret values exposed."}</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-divider bg-surface hover:bg-raised px-3 py-1.5 text-xs text-ink-secondary self-start cursor-pointer"
        >
          <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
          <span>Refresh</span>
        </button>
      </div>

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

      <nav aria-label="Command Workforce modules" className="flex xl:flex-wrap gap-1 overflow-x-auto pb-1.5 border-b border-divider">
        {MOD_TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer",
                tab === t.id ? "bg-selected-surface text-selected border border-selected/25" : "text-ink-secondary hover:text-ink hover:bg-raised border border-transparent"
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "Platform Agents", value: data?.platformAgents?.length ?? 0 },
              { label: "Customer Agents (Meta)", value: data?.customerFleetMeta?.length ?? 0 },
              { label: "MCP Servers", value: data?.mcpServers?.length ?? 0 },
              { label: "Active Pauses", value: data?.pausedScopes?.length ?? 0 },
            ].map((k) => (
              <div key={k.label} className="rounded-xl bg-surface border border-divider p-4">
                <p className="text-[11px] text-ink-muted">{k.label}</p>
                <p className="text-2xl font-semibold text-ink mt-1 tabular-nums">{k.value}</p>
              </div>
            ))}
          </div>
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-ink">Integration Across All 12 Command Divisions</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(data?.divisionLinks || []).map((d: any) => (
                <Link key={d.num} href={d.href} className="rounded-lg bg-canvas-alt border border-divider hover:border-selected/40 p-3 space-y-1 transition-colors">
                  <div className="flex justify-between items-center gap-2">
                    <span className="font-semibold text-ink"><span className="font-[family-name:var(--font-sx-mono)] text-selected mr-1">{d.num}</span>{d.name}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                  </div>
                  <p className="text-[10px] text-ink-secondary">{d.workforceRole}</p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "founder_workforce" && (
        <div className="space-y-4 text-xs">
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
            <h2 className="text-sm font-semibold text-ink">Active Internal Founder Employees ({data?.platformAgents?.length ?? 0})</h2>
            <p className="text-ink-secondary">Non-revenue internal scope — never creates fake subscriptions. Growth Agent keeps outbound sales paused. DevOps Agent is strictly read-only.</p>
            {(data?.platformAgents || []).length === 0 ? (
              <p className="text-ink-muted">No internal founder agents created yet. Deploy any template below as Draft.</p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {data.platformAgents.map((a: any) => (
                  <div key={a.id} className="rounded-lg bg-canvas-alt border border-selected/25 p-3">
                    <p className="font-semibold text-ink">{a.name}</p>
                    <p className="text-[10px] text-ink-muted">{a.departmentKey} · {a.lifecycleState} · L{a.autonomyLevel}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-3">
            <h2 className="text-sm font-semibold text-ink">12 Internal StarX Flow AI Employee Templates</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(data?.founderTemplates || []).map((tpl: any) => (
                <div key={tpl.key} className="rounded-lg bg-canvas-alt border border-divider p-3 space-y-2">
                  <p className="font-semibold text-ink">{tpl.name}</p>
                  <p className="text-[11px] text-ink-secondary">{tpl.description}</p>
                  <button type="button" onClick={() => void runAction({ action: "create_founder_agent", templateKey: tpl.key }, `Added founder draft: ${tpl.name}`)} className="px-2.5 py-1 rounded bg-action text-on-action text-[11px] cursor-pointer">Deploy Draft</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "customer_fleet" && (
        <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs overflow-x-auto">
          <h2 className="text-sm font-semibold text-ink">Customer Agent Fleet (Privacy-Minimized Metadata Only)</h2>
          <table className="w-full text-left">
            <thead className="border-b border-divider text-ink-muted"><tr><th className="py-2 pr-3">Org</th><th className="py-2 pr-3">Role</th><th className="py-2 pr-3">State</th><th className="py-2 pr-3">Level</th><th className="py-2">Slot</th></tr></thead>
            <tbody className="divide-y divide-divider">
              {(data?.customerFleetMeta || []).map((a: any) => (
                <tr key={a.id}><td className="py-2 pr-3 font-[family-name:var(--font-sx-mono)] text-[10px]">{String(a.organization_id || "").slice(0, 8)}…</td><td className="py-2 pr-3">{a.role}</td><td className="py-2 pr-3">{a.lifecycle_state}</td><td className="py-2 pr-3">L{a.autonomy_level}</td><td className="py-2 text-ink-muted">{a.is_legacy_core_grandfathered ? "core" : "custom"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "teams_templates" && (
        <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-ink">Teams ({data?.teams?.length ?? 0}) &amp; Industry Templates ({data?.industryTemplates?.length ?? 0})</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {(data?.industryTemplates || []).map((t: any) => (
              <div key={t.key} className="rounded-lg bg-canvas-alt border border-divider p-3">
                <p className="font-semibold text-ink">{t.name}</p>
                <p className="text-[10px] text-ink-muted">{t.key} · v{t.version}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "integrations_mcp" && (
        <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-ink">Integration Catalog ({data?.integrationCatalog?.length ?? 0}) &amp; MCP Registry ({data?.mcpServers?.length ?? 0})</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {(data?.integrationCatalog || []).map((c: any) => (
              <div key={c.providerKey} className="rounded-lg bg-canvas-alt border border-divider p-3">
                <p className="font-semibold text-ink">{c.displayName}</p>
                <p className="text-[10px] font-[family-name:var(--font-sx-mono)] text-selected">{c.readiness?.state}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "executions" && (
        <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
          <div className="flex justify-between items-center gap-2">
            <h2 className="text-sm font-semibold text-ink">Durable Fleet Jobs (canonical receptionist_jobs · F-01 fixed)</h2>
            <button type="button" onClick={() => void runAction({ action: "quarantine_expired_leases" }, "Expired leases quarantined/reclaimed safely.")} className="px-3 py-1.5 rounded bg-raised border border-divider text-[11px] cursor-pointer">Sweep Expired Leases</button>
          </div>
          {(data?.durableFleetJobs || []).length === 0 ? <p className="text-ink-muted">No agent_execution jobs recorded.</p> : (
            <div className="space-y-1.5">
              {data.durableFleetJobs.slice(0, 20).map((j: any) => (
                <div key={j.id} className="rounded bg-canvas-alt border border-divider px-3 py-2 flex justify-between font-[family-name:var(--font-sx-mono)] text-[10px]">
                  <span>{String(j.id).slice(0, 8)}… · {j.fleet_trigger || "manual"}</span>
                  <span>{j.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "budgets" && (
        <div className="space-y-4 text-xs">
          <div className="rounded-xl bg-surface border border-divider p-5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink"><KeyRound className="w-4 h-4 text-selected" /> Tier 2 Root Secrets Status (F-11 Honest Reporting)</div>
            <div className="space-y-1.5">
              {(data?.tier2SecretsStatus || []).map((s: any) => (
                <div key={s.key} className="rounded bg-canvas-alt border border-divider px-3 py-2 flex flex-wrap justify-between gap-2">
                  <span className="font-[family-name:var(--font-sx-mono)] text-[10px]">{s.key} ({s.store})</span>
                  <span className={cn("font-[family-name:var(--font-sx-mono)] text-[10px]", s.availability === "verified_present" ? "text-selected" : s.availability === "unknown_external_store" ? "text-ink-secondary" : "text-state-error-ink")}>{s.availability}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "governance" && (
        <div className="rounded-xl bg-surface border border-divider p-5 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-ink">Platform-Wide Emergency Workforce Controls (Step-Up Required)</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void runAction({ action: "set_scope_pause", scopeKind: "global", scopeRef: "global", paused: true, reason: "Founder global pause" }, "Global Workforce pause enabled.")} className="inline-flex items-center gap-1.5 rounded-lg bg-state-error/15 text-state-error-ink px-3.5 py-2 font-medium cursor-pointer"><Pause className="w-3.5 h-3.5" /> Pause Global Workforce</button>
            <button type="button" onClick={() => void runAction({ action: "set_scope_pause", scopeKind: "global", scopeRef: "global", paused: false }, "Global Workforce pause lifted.")} className="inline-flex items-center gap-1.5 rounded-lg bg-selected-surface text-selected border border-selected/25 px-3.5 py-2 font-medium cursor-pointer">Resume Global Workforce</button>
          </div>
          <p className="text-ink-muted">Active paused scopes: {data?.pausedScopes?.length ?? 0}</p>
        </div>
      )}
    </div>
  );
}

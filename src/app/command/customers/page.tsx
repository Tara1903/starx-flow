"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Users, Building2, Key, RefreshCw, Search, ShieldOff, ShieldCheck } from "lucide-react";
import {
  CONSOLE_BADGE_DANGER,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_WARN,
  CONSOLE_BTN_DANGER,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_INPUT,
  CONSOLE_PANEL,
} from "@/lib/consoleSurface";
import { cn } from "@/lib/utils";
import { commandFetch, useCommandSession } from "@/components/command/CommandContext";
import { CommandError, CommandPageHeader, CommandUnavailable } from "@/components/command/CommandStates";

interface CustomerRow {
  id: string;
  email: string;
  owner_name: string | null;
  business_name: string | null;
  role: string;
  onboardingHealth: string;
  created_at: string;
  workspaces: Array<{ id: string; name: string; plan: string; status: string }>;
}

interface WorkspaceRow {
  id: string;
  name: string;
  plan: string;
  status: string;
  memberCount: number;
  suspension_reason?: string | null;
  subscription?: { plan_id: string; status: string; billing_cycle: string } | null;
}

interface GrantRow {
  id: string;
  target_organization_id: string;
  access_mode: string;
  reason: string;
  expires_at: string;
  revoked_at: string | null;
}

export default function CustomersAndWorkspacesPage() {
  const session = useCommandSession();
  const [tab, setTab] = useState<"customers" | "workspaces" | "grants">("customers");
  const [q, setQ] = useState("");
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceRow[]>([]);
  const [grants, setGrants] = useState<GrantRow[]>([]);
  const [grantsUnavailable, setGrantsUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const enc = encodeURIComponent(q.trim());
    if (tab === "customers") {
      const r = await commandFetch<{ customers: CustomerRow[] }>(`/api/command/customers?q=${enc}`);
      if (!r.ok) setErr(r.error?.message || "Failed to load customers.");
      else setCustomers(r.data?.customers || []);
    } else if (tab === "workspaces") {
      const r = await commandFetch<{ workspaces: WorkspaceRow[] }>(`/api/command/workspaces?q=${enc}`);
      if (!r.ok) setErr(r.error?.message || "Failed to load workspaces.");
      else setWorkspaces(r.data?.workspaces || []);
    } else {
      const r = await commandFetch<{ grants: GrantRow[]; unavailable?: boolean }>("/api/command/support-grants");
      if (!r.ok) setErr(r.error?.message || "Failed to load support grants.");
      else {
        setGrants(r.data?.grants || []);
        setGrantsUnavailable(Boolean(r.data?.unavailable));
      }
    }
    setLoading(false);
  }, [tab, q]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSuspendToggle = async (ws: WorkspaceRow) => {
    const action = ws.status === "suspended" ? "restore" : "suspend";
    const reason = `${action === "suspend" ? "Operational hold" : "Hold lifted"} via StarX Command 2.0`;
    const r = await commandFetch("/api/command/workspaces", {
      method: "POST",
      body: JSON.stringify(
        action === "suspend"
          ? { action, organizationId: ws.id, reason, scope: { blockLogin: false, blockApi: true, blockAi: true, blockJobs: true, blockIntegrations: false } }
          : { action, organizationId: ws.id, reason }
      ),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || `workspaces.${action}`, () => void handleSuspendToggle(ws));
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Action failed.");
    else {
      setFeedback(`Workspace ${ws.name} ${action}d (customer data preserved).`);
      void load();
    }
  };

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 06 · Customer & Workspace"
        title="Customer Lifecycle & Tenant Workspaces"
        description="Authoritative customer identities, workspace ownership, non-destructive suspension/restore controls, evidence-based onboarding health, and reason-bound TTL support grants."
        freshness="realtime"
        actions={
          <button type="button" onClick={() => void load()} className={CONSOLE_BTN_SECONDARY}>
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
          </button>
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-canvas-alt border border-divider p-1 gap-1">
          {[
            { id: "customers", label: "Customers", icon: Users },
            { id: "workspaces", label: "Workspaces", icon: Building2 },
            { id: "grants", label: "Support Grants", icon: Key },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs cursor-pointer",
                  tab === t.id ? "bg-surface text-ink font-medium border border-divider" : "text-ink-secondary hover:text-ink"
                )}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        {tab !== "grants" && (
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={`Search ${tab}…`}
              className={cn(CONSOLE_INPUT, "w-full pl-8 pr-3 py-1.5 text-xs")}
            />
          </div>
        )}
      </div>

      {err && <CommandError message={err} onRetry={() => void load()} />}
      {feedback && (
        <div className="rounded-lg border border-selected/30 bg-selected-surface px-3 py-2 text-xs text-ink">
          {feedback}
        </div>
      )}

      {tab === "customers" && (
        <div className={cn(CONSOLE_PANEL, "p-0 overflow-hidden")}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-canvas-alt border-b border-divider text-ink-muted text-left">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Customer</th>
                  <th className="px-4 py-2.5 font-medium">Workspaces</th>
                  <th className="px-4 py-2.5 font-medium">Onboarding</th>
                  <th className="px-4 py-2.5 font-medium">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-raised/60">
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{c.owner_name || c.business_name || "Customer"}</p>
                      <p className="text-[11px] text-ink-muted font-[family-name:var(--font-sx-mono)]">{c.email}</p>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-ink-secondary">
                      {c.workspaces.length} ({c.workspaces.map((w) => w.plan).join(", ") || "none"})
                    </td>
                    <td className="px-4 py-3">
                      <span className={c.onboardingHealth === "completed" ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_WARN}>
                        {c.onboardingHealth}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ink-muted font-[family-name:var(--font-sx-mono)] tabular-nums">
                      {c.created_at?.slice(0, 10)}
                    </td>
                  </tr>
                ))}
                {!loading && customers.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-ink-muted">No matching customers.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "workspaces" && (
        <div className={cn(CONSOLE_PANEL, "p-0 overflow-hidden")}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-canvas-alt border-b border-divider text-ink-muted text-left">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Workspace</th>
                  <th className="px-4 py-2.5 font-medium">Plan / Sub</th>
                  <th className="px-4 py-2.5 font-medium">Members</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {workspaces.map((ws) => (
                  <tr key={ws.id} className="hover:bg-raised/60">
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{ws.name}</p>
                      <p className="text-[10px] font-[family-name:var(--font-sx-mono)] text-ink-muted">{ws.id}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-secondary">
                      {ws.subscription?.plan_id || ws.plan} · {ws.subscription?.status || "default"}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-ink-secondary">{ws.memberCount}</td>
                    <td className="px-4 py-3">
                      <span className={ws.status === "suspended" ? CONSOLE_BADGE_DANGER : ws.status === "archived" ? CONSOLE_BADGE_MUTED : CONSOLE_BADGE_LIVE}>
                        {ws.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {session.hasPermission(ws.status === "suspended" ? "workspaces.restore" : "workspaces.suspend") && (
                        <button
                          type="button"
                          onClick={() => void handleSuspendToggle(ws)}
                          className={ws.status === "suspended" ? CONSOLE_BTN_PRIMARY : CONSOLE_BTN_DANGER}
                        >
                          {ws.status === "suspended" ? <><ShieldCheck className="w-3.5 h-3.5" /> Restore</> : <><ShieldOff className="w-3.5 h-3.5" /> Suspend</>}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "grants" && (
        grantsUnavailable ? (
          <CommandUnavailable title="Support grants table pending migration" reason="Apply 20261220010000_starx_command_v2_foundation.sql to enable audited TTL support grants." />
        ) : (
          <div className={cn(CONSOLE_PANEL, "divide-y divide-divider")}>
            {grants.length === 0 && <p className="text-xs text-ink-muted py-6 text-center">No support access grants issued.</p>}
            {grants.map((g) => (
              <div key={g.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="text-ink font-medium">{g.reason}</p>
                  <p className="text-[11px] font-[family-name:var(--font-sx-mono)] text-ink-muted">
                    Org {g.target_organization_id.slice(0, 8)} · {g.access_mode} · expires {g.expires_at.slice(0, 16)}
                  </p>
                </div>
                <span className={g.revoked_at ? CONSOLE_BADGE_MUTED : CONSOLE_BADGE_WARN}>
                  {g.revoked_at ? "revoked" : "active"}
                </span>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}

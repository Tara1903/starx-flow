"use client";

import React, { useState, useMemo } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import {
  Users,
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
  Eye,
  Trash2,
  Mail,
  Calendar,
  Clock,
  Shield,
  X,
  Download,
} from "lucide-react";
import {
  CONSOLE_PANEL,
  CONSOLE_PANEL_FLUSH,
  CONSOLE_SUBCARD,
  CONSOLE_INPUT,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_BTN_DANGER,
  CONSOLE_HEADING,
  CONSOLE_SECTION_TITLE,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_INFO,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_DANGER,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";
import { formatIndustryDisplayLabel } from "../../lib/industries/search";
import { escapeCsvCell } from "@/lib/command/csv";
import type { Client } from "../../store/adminStore";

const STATUS_BADGE: Record<string, string> = {
  Active: CONSOLE_BADGE_LIVE,
  Trial: CONSOLE_BADGE_INFO,
  Inactive: CONSOLE_BADGE_MUTED,
  Churned: CONSOLE_BADGE_DANGER,
};

const STATUS_DOT: Record<string, string> = {
  Active: "bg-selected",
  Trial: "bg-sky-400",
  Inactive: "bg-ink-muted",
  Churned: "bg-state-error",
};

type SortKey = "businessName" | "signupDate" | "totalExecutions" | "totalWorkflows" | "status";

interface AdminClientsViewProps {
  clients: Client[];
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onBillingChange: (id: string, organizationId: string, change: { plan?: string; status?: string }) => Promise<string | null>;
  onDeleteClient: (id: string) => void;
  onRefresh: () => void;
}

export function AdminClientsView({
  clients,
  searchQuery,
  onSearchChange,
  onBillingChange,
  onDeleteClient,
}: AdminClientsViewProps) {
  const prefersReduced = useReducedMotion();
  const [filterStatus, setFilterStatus] = useState<string>("All");
  const [filterPlan, setFilterPlan] = useState<string>("All");
  const [sortKey, setSortKey] = useState<SortKey>("signupDate");
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [workspaceId, setWorkspaceId] = useState("");
  const [billingSaving, setBillingSaving] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const selectedClient = clients.find((client) => client.id === selectedClientId);
  const workspaces = selectedClient?.billingWorkspaces || [];
  const workspace = workspaces.length === 1 ? workspaces[0] : workspaces.find((item) => item.id === workspaceId);

  function selectClient(client: Client | null) {
    setSelectedClientId(client?.id || null);
    setWorkspaceId("");
    setBillingError(null);
  }

  async function updateBilling(change: { plan?: string; status?: string }) {
    if (!selectedClient || !workspace) return;
    setBillingSaving(true);
    setBillingError(await onBillingChange(selectedClient.id, workspace.id, change));
    setBillingSaving(false);
  }
  const [showFilters, setShowFilters] = useState(false);

  const filteredClients = useMemo(() => {
    let result = [...clients];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (c) =>
          c.businessName?.toLowerCase().includes(q) ||
          c.ownerName?.toLowerCase().includes(q) ||
          c.email?.toLowerCase().includes(q) ||
          c.businessType?.toLowerCase().includes(q)
      );
    }

    if (filterStatus !== "All") {
      result = result.filter((c) => c.status === filterStatus);
    }

    if (filterPlan !== "All") {
      result = result.filter((c) => {
        if (filterPlan === "Free Trial") return c.plan === "Free Trial" || c.status === "Trial";
        if (filterPlan === "Pro") return c.plan === "Pro" || c.plan === "Professional";
        return c.plan === filterPlan;
      });
    }

    result.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "businessName":
          cmp = (a.businessName || "").localeCompare(b.businessName || "");
          break;
        case "signupDate":
          cmp = (a.signupDate || "").localeCompare(b.signupDate || "");
          break;
        case "totalExecutions":
          cmp = (a.totalExecutions || 0) - (b.totalExecutions || 0);
          break;
        case "totalWorkflows":
          cmp = (a.totalWorkflows || 0) - (b.totalWorkflows || 0);
          break;
        case "status":
          cmp = (a.status || "").localeCompare(b.status || "");
          break;
      }
      return sortAsc ? cmp : -cmp;
    });

    return result;
  }, [clients, searchQuery, filterStatus, filterPlan, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const SortIndicator = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ChevronDown className="w-3 h-3 opacity-35" />;
    return sortAsc ? (
      <ChevronUp className="w-3 h-3 text-action-hover" />
    ) : (
      <ChevronDown className="w-3 h-3 text-action-hover" />
    );
  };

  const exportCSV = () => {
    const headers = ["Business Name,Owner,Email,Type,Status,Plan,Workflows,Executions,Signup Date"];
    const rows = filteredClients.map((c) =>
      [
        c.businessName,
        c.ownerName,
        c.email,
        c.businessType,
        c.status,
        c.plan,
        c.totalWorkflows,
        c.totalExecutions,
        c.signupDate,
      ]
        .map((v) => escapeCsvCell(v))
        .join(",")
    );
    const blob = new Blob([[...headers, ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `starx-clients-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 select-none">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className={CONSOLE_HEADING}>Client directory</h1>
            <span className={CONSOLE_BADGE_MUTED}>{clients.length} total</span>
          </div>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Manage authenticated accounts, plan tiers, and workspace execution counts
          </p>
        </div>

        <button type="button" onClick={exportCSV} className={CONSOLE_BTN_SECONDARY}>
          <Download className="w-3.5 h-3.5 text-ink-secondary" strokeWidth={1.65} />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className={cn(CONSOLE_PANEL, "p-4 space-y-3")}>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted"
              strokeWidth={1.65}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by business, owner, or email"
              className={cn(CONSOLE_INPUT, "w-full pl-9 pr-4 py-2 text-sm")}
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={cn(
              CONSOLE_BTN_SECONDARY,
              "px-4",
              showFilters && "border-action-hover/35 text-ink"
            )}
          >
            <Filter className="w-3.5 h-3.5 text-ink-secondary" strokeWidth={1.65} />
            <span>Filters</span>
            <ChevronDown
              className={cn(
                "w-3.5 h-3.5 text-ink-muted transition-transform duration-150",
                showFilters && "rotate-180"
              )}
            />
          </button>
        </div>

        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.18 }}
              className="overflow-hidden"
            >
              <div className="pt-3 border-t border-divider grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-medium text-ink-secondary mb-2">Account status</p>
                  <div className="flex flex-wrap gap-1.5">
                    {["All", "Active", "Trial", "Inactive", "Churned"].map((st) => (
                      <button
                        type="button"
                        key={st}
                        onClick={() => setFilterStatus(st)}
                        className={cn(
                          "px-2.5 py-1 rounded-md text-xs font-medium transition-colors border cursor-pointer",
                          filterStatus === st
                            ? "bg-raised text-ink border-action-hover/35"
                            : "bg-surface text-ink-muted border-divider hover:text-ink"
                        )}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-ink-secondary mb-2">Subscription tier</p>
                  <div className="flex flex-wrap gap-1.5">
                    {["All", "Free Trial", "Starter", "Growth", "Pro", "Enterprise"].map((pl) => (
                      <button
                        type="button"
                        key={pl}
                        onClick={() => setFilterPlan(pl)}
                        className={cn(
                          "px-2.5 py-1 rounded-md text-xs font-medium transition-colors border cursor-pointer",
                          filterPlan === pl
                            ? "bg-raised text-ink border-action-hover/35"
                            : "bg-surface text-ink-muted border-divider hover:text-ink"
                        )}
                      >
                        {pl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Clients Table */}
      <div className={cn(CONSOLE_PANEL_FLUSH, "tabular-nums")}>
        <div className="hidden lg:grid grid-cols-12 gap-4 px-5 py-3 border-b border-divider bg-surface text-xs font-medium text-ink-muted">
          <button
            type="button"
            onClick={() => handleSort("businessName")}
            className="col-span-4 flex items-center gap-1.5 hover:text-ink transition-colors text-left cursor-pointer"
          >
            Business & owner
            <SortIndicator col="businessName" />
          </button>
          <div className="col-span-2">Contact</div>
          <button
            type="button"
            onClick={() => handleSort("status")}
            className="col-span-2 flex items-center gap-1.5 hover:text-ink transition-colors text-left cursor-pointer"
          >
            Status & tier
            <SortIndicator col="status" />
          </button>
          <button
            type="button"
            onClick={() => handleSort("totalWorkflows")}
            className="col-span-1 flex items-center gap-1.5 hover:text-ink transition-colors text-left cursor-pointer"
          >
            Flows
            <SortIndicator col="totalWorkflows" />
          </button>
          <button
            type="button"
            onClick={() => handleSort("totalExecutions")}
            className="col-span-1 flex items-center gap-1.5 hover:text-ink transition-colors text-left cursor-pointer"
          >
            Runs
            <SortIndicator col="totalExecutions" />
          </button>
          <button
            type="button"
            onClick={() => handleSort("signupDate")}
            className="col-span-1 flex items-center gap-1.5 hover:text-ink transition-colors text-left cursor-pointer"
          >
            Joined
            <SortIndicator col="signupDate" />
          </button>
          <div className="col-span-1 text-right">Details</div>
        </div>

        <div className="divide-y divide-divider">
          {filteredClients.length === 0 ? (
            <div className="py-14 text-center">
              <Users className="w-8 h-8 text-ink-muted mx-auto mb-2.5" strokeWidth={1.5} />
              <p className="text-sm font-medium text-ink">No clients found</p>
              <p className="text-xs text-ink-muted mt-1 max-w-sm mx-auto">
                No registered accounts match your active filters or search term
              </p>
            </div>
          ) : (
            filteredClients.map((client) => {
              const badgeCls = STATUS_BADGE[client.status] || CONSOLE_BADGE_INFO;
              const dotCls = STATUS_DOT[client.status] || "bg-ink-muted";

              return (
                <div
                  key={client.id}
                  onClick={() => selectClient(client)}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 px-5 py-3.5 hover:bg-raised/60 cursor-pointer transition-colors duration-150 items-center"
                >
                  <div className="lg:col-span-4 flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-raised border border-divider flex items-center justify-center text-ink font-medium text-sm flex-shrink-0">
                      {client.businessName ? client.businessName.charAt(0).toUpperCase() : "C"}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink truncate">
                        {client.businessName}
                      </p>
                      <p className="text-xs text-ink-muted truncate">
                        {client.ownerName} · {formatIndustryDisplayLabel(client.businessType).label}
                      </p>
                    </div>
                  </div>

                  <div className="lg:col-span-2 min-w-0">
                    <p className="text-xs text-ink-secondary truncate">{client.email || "—"}</p>
                    <p className="text-[11px] font-mono text-ink-muted truncate">
                      {client.id.slice(0, 8)}
                    </p>
                  </div>

                  <div className="lg:col-span-2 flex flex-wrap items-center gap-1.5">
                    <span className={badgeCls}>
                      <span className={cn("w-1.5 h-1.5 rounded-full", dotCls)} />
                      {client.status}
                    </span>
                    <span className={CONSOLE_BADGE_MUTED}>{client.plan}</span>
                  </div>

                  <div className="lg:col-span-1 text-xs font-medium text-ink">
                    {client.totalWorkflows || 0}
                    <span className="text-ink-muted lg:hidden ml-1 font-normal">flows</span>
                  </div>

                  <div className="lg:col-span-1 text-xs font-medium text-selected">
                    {(client.totalExecutions || 0).toLocaleString()}
                  </div>

                  <div className="lg:col-span-1 text-xs text-ink-muted">
                    {client.signupDate || "—"}
                  </div>

                  <div className="lg:col-span-1 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        selectClient(client);
                      }}
                      aria-label={`Inspect ${client.businessName}`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-raised transition-colors cursor-pointer"
                    >
                      <Eye className="w-4 h-4" strokeWidth={1.65} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Breakdown Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className={cn(CONSOLE_PANEL, "space-y-4")}>
          <div className="flex items-center justify-between">
            <h2 className={CONSOLE_SECTION_TITLE}>Plan tier breakdown</h2>
            <span className="text-xs text-ink-muted">Active share</span>
          </div>

          <div className="space-y-3">
            {["Enterprise", "Pro", "Growth", "Starter", "Free Trial"].map((tier) => {
              const count = clients.filter((c) => {
                if (tier === "Pro") return c.plan === "Pro" || c.plan === "Professional";
                if (tier === "Free Trial") return c.plan === "Free Trial" || c.status === "Trial";
                return c.plan === tier;
              }).length;
              const pct = clients.length > 0 ? Math.round((count / clients.length) * 100) : 0;

              return (
                <div key={tier} className="space-y-1.5 tabular-nums">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-secondary font-medium">{tier}</span>
                    <span className="text-ink font-medium">
                      {count} <span className="text-ink-muted font-normal">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 bg-surface rounded-full overflow-hidden border border-divider">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-action-hover"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className={cn(CONSOLE_PANEL, "space-y-4")}>
          <div className="flex items-center justify-between">
            <h2 className={CONSOLE_SECTION_TITLE}>Account status summary</h2>
            <span className="text-xs text-ink-muted">Current roster</span>
          </div>

          <div className="grid grid-cols-2 gap-3 tabular-nums">
            {["Active", "Trial", "Inactive", "Churned"].map((st) => {
              const count = clients.filter((c) => c.status === st).length;
              const pct = clients.length > 0 ? Math.round((count / clients.length) * 100) : 0;

              return (
                <div key={st} className={cn(CONSOLE_SUBCARD, "p-3.5")}>
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <span className={cn("w-1.5 h-1.5 rounded-full", STATUS_DOT[st] || "bg-ink-muted")} />
                    <span className="text-xs font-medium text-ink-secondary">{st}</span>
                  </div>
                  <p className="text-xl font-semibold text-ink">{count}</p>
                  <p className="text-[11px] text-ink-muted mt-0.5">{pct}% of user base</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Client Detail Modal */}
      <AnimatePresence>
        {selectedClient && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) selectClient(null);
            }}
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          >
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { scale: 0.97, y: 8, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { scale: 0.97, y: 8, opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-lg rounded-2xl bg-canvas-alt border border-divider/12 shadow-[0_24px_64px_rgba(0,0,0,0.75)] overflow-hidden"
            >
              <div className="flex items-center justify-between p-5 border-b border-divider">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-raised border border-divider flex items-center justify-center text-ink font-semibold text-base">
                    {selectedClient.businessName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-ink">
                      {selectedClient.businessName}
                    </h3>
                    <p className="text-xs text-ink-muted">
                      {selectedClient.ownerName} · {formatIndustryDisplayLabel(selectedClient.businessType).label}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => selectClient(null)}
                  aria-label="Close modal"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-ink hover:bg-raised transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-5 tabular-nums">
                <div className="grid grid-cols-2 gap-4 text-xs text-ink-secondary">
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-ink-muted" />
                      <span className="truncate">{selectedClient.email || "—"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-ink-muted" />
                      <span>Joined {selectedClient.signupDate}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-ink-muted" />
                      <span>Last active {selectedClient.lastActive}</span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-ink-muted" />
                      <span>Role: {selectedClient.role}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "w-1.5 h-1.5 rounded-full",
                          STATUS_DOT[selectedClient.status] || "bg-ink-muted"
                        )}
                      />
                      <span>Status: {selectedClient.status}</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className={cn(CONSOLE_SUBCARD, "p-3.5 text-center")}>
                    <p className="text-xl font-semibold text-ink">
                      {selectedClient.totalWorkflows}
                    </p>
                    <p className="text-xs text-ink-muted mt-0.5">Active workflows</p>
                  </div>
                  <div className={cn(CONSOLE_SUBCARD, "p-3.5 text-center")}>
                    <p className="text-xl font-semibold text-selected">
                      {selectedClient.totalExecutions.toLocaleString()}
                    </p>
                    <p className="text-xs text-ink-muted mt-0.5">Total executions</p>
                  </div>
                </div>

                <div className="pt-4 border-t border-divider space-y-4">
                  <p className="text-xs font-medium text-ink-secondary">Account controls</p>

                  {workspaces.length > 1 && (
                    <label className="block space-y-1.5 text-xs text-ink-muted">
                      Billing workspace
                      <select
                        value={workspaceId}
                        onChange={(event) => { setWorkspaceId(event.target.value); setBillingError(null); }}
                        className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-xs")}
                        disabled={billingSaving}
                      >
                        <option value="">Select workspace</option>
                        {workspaces.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                      </select>
                    </label>
                  )}
                  {workspaces.length === 0 && <p className="text-xs text-ink-muted">No owned billing workspace.</p>}
                  {workspace?.providerManaged && (
                    <p className="text-xs text-ink-secondary">
                      {workspace.name} · {workspace.billingPlan} · {workspace.status}. Managed in Creem.
                    </p>
                  )}
                  {workspace && !workspace.providerManaged && (
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1.5 text-xs text-ink-muted">
                        Billing status
                        <select
                          value={workspace.status}
                          onChange={(event) => void updateBilling({ status: event.target.value })}
                          disabled={billingSaving}
                          className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-xs")}
                        >
                          <option value="Active">Active</option>
                          <option value="Inactive">Inactive</option>
                          <option value="Trial">Trial</option>
                          <option value="Churned">Churned</option>
                        </select>
                      </label>
                      <label className="block space-y-1.5 text-xs text-ink-muted">
                        Plan tier
                        <select
                          value={workspace.billingPlan}
                          onChange={(event) => void updateBilling({ plan: event.target.value })}
                          disabled={billingSaving}
                          className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-xs")}
                        >
                          <option value="Free Trial">Free Trial ($0/mo)</option>
                          <option value="Starter">Starter ($29/mo)</option>
                          <option value="Growth">Growth ($59/mo)</option>
                          <option value="Pro">Pro ($99/mo)</option>
                        </select>
                      </label>
                    </div>
                  )}
                  {billingError && <p role="alert" className="text-xs text-red-400">{billingError}</p>}

                  <div className="pt-2 flex justify-between items-center">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteClient(selectedClient.id);
                        selectClient(null);
                      }}
                      className={CONSOLE_BTN_DANGER}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove account</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => selectClient(null)}
                      className={CONSOLE_BTN_SECONDARY}
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

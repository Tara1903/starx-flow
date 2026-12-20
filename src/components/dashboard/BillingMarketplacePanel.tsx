"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  CreditCard,
  ExternalLink,
  Layers,
  Lock,
  Package,
  RefreshCw,
  Search,
  Sparkles,
  Wallet,
} from "lucide-react";
import { ADDON_PRODUCTS, PLATFORM_CHANNEL_LABELS, type PaidPlanTier, type PlatformChannel } from "@/lib/plans";
import { checkAddonEligibility, quoteAddonCart } from "@/lib/entitlements/upgradeRecommender";
import { evaluateUsageThreshold } from "@/lib/entitlements/entitlementEngine";
import { useEntitlements } from "@/components/commercial/useEntitlements";

type TabId = "overview" | "usage" | "wallet" | "addons" | "features" | "invoices";

function formatCountdown(targetIso: string | null): string | null {
  if (!targetIso) return null;
  const diffMs = new Date(targetIso).getTime() - Date.now();
  if (diffMs <= 0) return "Expired";
  const days = Math.floor(diffMs / 86_400_000);
  const hours = Math.floor((diffMs % 86_400_000) / 3_600_000);
  return `${days}d ${hours}h remaining`;
}

export function BillingMarketplacePanel() {
  const { snapshot, loading, refresh } = useEntitlements();
  const [tab, setTab] = useState<TabId>("overview");
  const [invoices, setInvoices] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<"consumption_pack" | "recurring_capacity">("consumption_pack");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/billing/invoices", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (Array.isArray(j?.invoices)) setInvoices(j.invoices);
      })
      .catch(() => {});
  }, []);

  const data = snapshot?.entitlements ?? null;
  const sub = snapshot?.subscriptionDetails ?? null;
  const wallet = snapshot?.creditWallet ?? null;
  const usage = snapshot?.liveUsage ?? {};
  const purchasedAddons = snapshot?.purchasedAddons ?? [];

  const planId = (data?.planId || "trial") as PaidPlanTier | "trial";
  const filteredAddons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ADDON_PRODUCTS.filter((p) => {
      if (p.kind !== kind) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [kind, search]);

  const cartLines = useMemo(
    () => Object.entries(cart).filter(([, qty]) => qty > 0).map(([productId, quantity]) => ({ productId, quantity })),
    [cart],
  );

  const quote = useMemo(
    () => quoteAddonCart(cartLines, planId, data?.selectedPlatform ?? null, Boolean(data?.isReadOnly)),
    [cartLines, planId, data],
  );

  const openPortal = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/billing/portal", { method: "POST", credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (json?.url) {
        window.open(json.url, "_blank", "noopener,noreferrer");
      } else {
        setStatusMsg(json?.error || "Billing portal is available after activating a Creem subscription.");
      }
    } finally {
      setBusy(false);
    }
  };

  const usageCategories = useMemo(() => {
    if (!data) return [];
    const l = data.limits;
    return [
      {
        title: "AI & Knowledge",
        items: [
          { label: "AI Credits (monthly)", used: usage.ai_credits_per_month ?? 0, limit: l.ai_credits_per_month, cadence: planId === "trial" ? "Trial lifetime" : "Monthly" },
          { label: "AI Workforce Agents", used: usage.ai_agents ?? 0, limit: l.ai_agents, cadence: "Persistent" },
          { label: "Concurrent AI Jobs (max)", used: null, limit: l.concurrent_ai_jobs, cadence: "Rolling" },
          { label: "AI Requests / min", used: null, limit: l.ai_requests_per_min, cadence: "Rolling / min" },
          { label: "AI Knowledge Sources", used: usage.ai_knowledge_sources ?? 0, limit: l.ai_knowledge_sources, cadence: "Persistent" },
          { label: "Knowledge Base Storage (MB)", used: usage.kb_storage_mb ?? 0, limit: l.kb_storage_mb, cadence: "Persistent" },
        ],
      },
      {
        title: "Communication",
        items: [
          { label: "Connected Accounts", used: usage.connected_accounts ?? 0, limit: l.connected_accounts, cadence: "Persistent" },
          { label: "Automated Outbound Messages", used: usage.automated_outbound_messages_per_month ?? 0, limit: l.automated_outbound_messages_per_month, cadence: planId === "trial" ? "Trial lifetime" : "Monthly" },
          { label: "Platform-Funded Emails", used: usage.platform_funded_emails_per_month ?? 0, limit: l.platform_funded_emails_per_month, cadence: planId === "trial" ? "Trial lifetime" : "Monthly" },
          { label: "Campaigns / month", used: null, limit: l.campaigns_per_month, cadence: "Monthly" },
          { label: "Saved Reply Templates", used: null, limit: l.saved_reply_templates, cadence: "Persistent" },
          { label: "Web Chat Widgets", used: null, limit: l.web_chat_widgets, cadence: "Persistent" },
          { label: "Allowed Widget Domains", used: null, limit: l.web_chat_allowed_domains, cadence: "Persistent" },
        ],
      },
      {
        title: "CRM & Business OS",
        items: [
          { label: "CRM Contacts", used: usage.crm_contacts ?? 0, limit: l.crm_contacts, cadence: "Persistent" },
          { label: "Custom CRM Fields", used: null, limit: l.custom_fields, cadence: "Persistent" },
          { label: "CRM Pipelines", used: null, limit: l.crm_pipelines, cadence: "Persistent" },
          { label: "Active CRM Sequences", used: null, limit: l.active_crm_sequences, cadence: "Persistent" },
          { label: "Orders / month", used: usage.orders_per_month ?? 0, limit: l.orders_per_month, cadence: "Monthly" },
          { label: "Active Internal Tasks", used: usage.active_internal_tasks ?? 0, limit: l.active_internal_tasks, cadence: "Persistent" },
        ],
      },
      {
        title: "Calendar & Automation",
        items: [
          { label: "Appointments / month", used: usage.appointments_per_month ?? 0, limit: l.appointments_per_month, cadence: "Monthly" },
          { label: "Connected Calendars", used: null, limit: l.connected_calendars, cadence: "Persistent" },
          { label: "Active Workflows", used: usage.active_workflows ?? 0, limit: l.active_workflows, cadence: "Persistent" },
          { label: "Automation Executions", used: usage.automation_executions_per_month ?? 0, limit: l.automation_executions_per_month, cadence: planId === "trial" ? "Trial lifetime" : "Monthly" },
          { label: "Max Steps / Workflow", used: null, limit: l.max_workflow_steps, cadence: "Technical cap" },
        ],
      },
      {
        title: "Infrastructure & Team",
        items: [
          { label: "Total File Storage (MB)", used: usage.kb_storage_mb ?? 0, limit: l.total_storage_mb, cadence: "Persistent" },
          { label: "Monthly Bandwidth (MB)", used: null, limit: l.monthly_bandwidth_mb, cadence: "Monthly" },
          { label: "Team Members", used: usage.team_members ?? 0, limit: l.team_members, cadence: "Persistent" },
          { label: "Workspaces", used: null, limit: l.workspaces, cadence: "Persistent" },
          { label: "Custom Team Roles", used: null, limit: l.custom_roles, cadence: "Persistent" },
          { label: "API Keys", used: null, limit: l.api_keys, cadence: "Persistent" },
          { label: "API Requests / min", used: null, limit: l.api_requests_per_min, cadence: "Rolling / min" },
        ],
      },
    ];
  }, [data, usage, planId]);

  const featureMatrix = useMemo(() => {
    if (!data) return [];
    const f = data.featureFlags;
    return [
      { name: "AI Workforce & Playground", enabled: f.ai_workforce, req: "All plans" },
      { name: "Unified Cross-Channel Inbox", enabled: f.unified_cross_channel_inbox, req: "Starter or higher" },
      { name: "Cross-Platform Automation", enabled: f.cross_platform_automation, req: "Starter or higher" },
      { name: "Digital Waivers & Health Intake", enabled: f.digital_waivers, req: "Starter or higher" },
      { name: "Multiple Workspaces", enabled: f.multiple_workspaces, req: "Growth or Pro" },
      { name: "Advanced Analytics", enabled: f.advanced_analytics, req: "Growth or Pro" },
      { name: "Advanced Permission Policies", enabled: f.advanced_permission_policies, req: "Growth or Pro" },
      { name: "Custom Reporting", enabled: f.custom_reporting, req: "Pro" },
      { name: "Priority Support Queue", enabled: f.priority_support_queue, req: "Growth or Pro" },
    ];
  }, [data]);

  const trialCountdown = sub?.planId === "trial" ? formatCountdown(sub.trialEndsAt) : null;

  return (
    <div className="space-y-6 rounded-2xl border border-divider bg-surface p-6 text-ink" id="billing">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-divider pb-4">
        <div>
          <h3 className="text-lg font-semibold text-ink">Subscription &amp; Usage Center</h3>
          <p className="text-xs text-ink-secondary mt-0.5">
            Plan: <strong className="text-selected">{sub?.planName || (loading ? "Loading..." : "7-Day Free Trial")}</strong> · State:{" "}
            <span className="font-mono">{sub?.lifecycleState || "trialing"}</span>
            {sub?.selectedPlatform
              ? ` · Channel: ${PLATFORM_CHANNEL_LABELS[sub.selectedPlatform as PlatformChannel] || sub.selectedPlatform}`
              : ""}
            {trialCountdown ? ` · Trial: ${trialCountdown}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refresh()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-divider text-xs text-ink-secondary hover:text-ink cursor-pointer"
          >
            <RefreshCw size={13} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openPortal}
            disabled={busy}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-selected-surface border border-selected/35 text-xs font-medium text-selected hover:bg-action/20 cursor-pointer"
          >
            <CreditCard size={14} />
            <span>Manage Billing &amp; Invoices</span>
            <ExternalLink size={12} />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-divider pb-3">
        {(
          [
            ["overview", "Overview"],
            ["usage", "All Resource Quotas"],
            ["wallet", "AI Credit Wallet"],
            ["addons", `Add-ons (${purchasedAddons.length}) & Store`],
            ["features", "Feature Entitlements"],
            ["invoices", `Invoices (${invoices.length})`],
          ] as [TabId, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              tab === id ? "bg-selected-surface text-selected border border-selected/35" : "text-ink-secondary hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {statusMsg && <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">{statusMsg}</div>}

      {/* TAB: OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-divider bg-canvas-alt p-4 space-y-1">
              <div className="text-[11px] text-ink-secondary">Current Subscription</div>
              <div className="text-base font-semibold text-ink">{sub?.planName || "7-Day Free Trial"}</div>
              <div className="text-xs font-mono text-selected">
                ${sub?.basePriceUsd ?? 0} / {sub?.billingCycle === "annual" ? "year" : "month"}
              </div>
            </div>
            <div className="rounded-xl border border-divider bg-canvas-alt p-4 space-y-1">
              <div className="text-[11px] text-ink-secondary">Recurring Add-ons</div>
              <div className="text-base font-semibold text-ink font-mono">
                ${(sub?.recurringAddonsMonthlyUsd ?? 0).toFixed(2)} / mo
              </div>
              <div className="text-xs text-ink-secondary">{purchasedAddons.filter((a) => a.status === "active").length} active add-ons</div>
            </div>
            <div className="rounded-xl border border-divider bg-canvas-alt p-4 space-y-1">
              <div className="text-[11px] text-ink-secondary">Renewal / Reset Date</div>
              <div className="text-xs font-mono text-ink">
                {sub?.planId === "trial"
                  ? "No monthly reset (7-day trial)"
                  : sub?.nextResetAt
                    ? `Reset: ${new Date(sub.nextResetAt).toLocaleDateString()}`
                    : "Active"}
              </div>
              {sub?.currentPeriodEnd && (
                <div className="text-[11px] text-ink-secondary">
                  Period ends: {new Date(sub.currentPeriodEnd).toLocaleDateString()}
                </div>
              )}
            </div>
            <div className="rounded-xl border border-divider bg-canvas-alt p-4 space-y-1">
              <div className="text-[11px] text-ink-secondary">AI Credits Available</div>
              <div className="text-base font-semibold text-selected font-mono">
                {(wallet?.availableTotal ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-ink-secondary">
                Included: {wallet?.includedRemaining ?? 0} · Packs: {wallet?.purchasedRemaining ?? 0}
              </div>
            </div>
          </div>

          {sub?.cancelAtPeriodEnd && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-center gap-2">
              <Clock size={14} />
              <span>Subscription scheduled for cancellation at period end. Existing data remains preserved.</span>
            </div>
          )}
        </div>
      )}

      {/* TAB: ALL RESOURCE QUOTAS */}
      {tab === "usage" && (
        <div className="space-y-5">
          {usageCategories.map((cat) => (
            <div key={cat.title} className="space-y-2.5">
              <h4 className="text-xs font-mono uppercase tracking-wider text-selected flex items-center gap-1.5">
                <Layers size={13} />
                <span>{cat.title}</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {cat.items.map((item) => {
                  const hasCount = item.used !== null && item.used !== undefined;
                  const threshold = hasCount ? evaluateUsageThreshold(item.used!, item.limit) : "normal";
                  const pct = hasCount && item.limit > 0 ? Math.min(100, Math.round((item.used! / item.limit) * 100)) : 0;
                  return (
                    <div key={item.label} className="rounded-lg border border-divider bg-canvas-alt p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-ink">{item.label}</span>
                        <span className="text-[10px] font-mono text-ink-muted">{item.cadence}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs font-mono text-ink">
                        <span>{hasCount ? `${item.used!.toLocaleString()} / ${item.limit.toLocaleString()}` : `Limit: ${item.limit.toLocaleString()}`}</span>
                        {threshold !== "normal" && <AlertTriangle size={12} className="text-amber-400" />}
                      </div>
                      {hasCount && (
                        <div className="h-1 w-full rounded-full bg-raised overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              threshold === "exhausted_100"
                                ? "bg-rose-500"
                                : threshold === "warning_90" || threshold === "warning_80"
                                  ? "bg-amber-400"
                                  : "bg-action"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB: AI CREDIT WALLET */}
      {tab === "wallet" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div className="rounded-xl border border-divider bg-canvas-alt p-3">
              <div className="text-ink-secondary">Included Monthly</div>
              <div className="text-base font-mono text-ink mt-1">{(wallet?.includedTotal ?? 0).toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-divider bg-canvas-alt p-3">
              <div className="text-ink-secondary">Consumed</div>
              <div className="text-base font-mono text-ink mt-1">{(wallet?.includedUsed ?? 0).toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-divider bg-canvas-alt p-3">
              <div className="text-ink-secondary">Purchased Packs</div>
              <div className="text-base font-mono text-selected mt-1">{(wallet?.purchasedRemaining ?? 0).toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-divider bg-canvas-alt p-3">
              <div className="text-ink-secondary">Reserved (In-Flight)</div>
              <div className="text-base font-mono text-amber-300 mt-1">{(wallet?.reservedCredits ?? 0).toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-divider bg-canvas-alt p-3">
              <div className="text-ink-secondary">Net Available</div>
              <div className="text-base font-mono text-selected mt-1">{(wallet?.availableTotal ?? 0).toLocaleString()}</div>
            </div>
          </div>

          <div className="rounded-xl border border-divider bg-canvas-alt p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-ink">
              <Wallet size={14} className="text-selected" />
              <span>Recent AI Credit Reservations &amp; Settlements ($0.001 reference cost/credit)</span>
            </div>
            {wallet?.recentTransactions?.length ? (
              <div className="space-y-1.5 text-xs">
                {wallet.recentTransactions.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between border-t border-divider pt-1.5">
                    <span className="font-mono text-ink">{tx.modelId}</span>
                    <span className="text-ink-secondary">{tx.status}</span>
                    <span className="font-mono text-selected">{tx.settledCredits ?? tx.reservedCredits} credits</span>
                    <span className="text-ink-muted">{new Date(tx.createdAt).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-ink-muted">No AI credit reservation ledger entries yet for this billing cycle.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB: ADD-ONS & MARKETPLACE */}
      {tab === "addons" && (
        <div className="space-y-4">
          {purchasedAddons.length > 0 && (
            <div className="rounded-xl border border-divider bg-canvas-alt p-4 space-y-2">
              <h4 className="text-xs font-mono uppercase tracking-wider text-selected">Purchased Add-ons</h4>
              <div className="space-y-2 text-xs">
                {purchasedAddons.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-divider pt-2">
                    <span className="font-medium text-ink">{a.name}</span>
                    <span className="font-mono text-selected">Remaining: {a.remainingQuantity.toLocaleString()} / {a.initialQuantity.toLocaleString()}</span>
                    <span className="text-ink-secondary">{a.status}{a.expiresAt ? ` · Expires ${new Date(a.expiresAt).toLocaleDateString()}` : ""}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-medium text-ink">
              <Package size={15} className="text-selected" />
              <span>Add-on Marketplace ({ADDON_PRODUCTS.length} products)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-secondary" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter add-ons..."
                  className="pl-8 pr-3 py-1.5 rounded-lg bg-canvas-alt border border-divider text-xs text-ink"
                />
              </div>
              <button
                type="button"
                onClick={() => setKind("consumption_pack")}
                className={`px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                  kind === "consumption_pack" ? "bg-selected-surface text-selected" : "text-ink-secondary"
                }`}
              >
                Packs
              </button>
              <button
                type="button"
                onClick={() => setKind("recurring_capacity")}
                className={`px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                  kind === "recurring_capacity" ? "bg-selected-surface text-selected" : "text-ink-secondary"
                }`}
              >
                Capacity
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
            {filteredAddons.map((prod) => {
              const elig = checkAddonEligibility(prod, planId, data?.selectedPlatform ?? null, Boolean(data?.isReadOnly), 1);
              const qty = cart[prod.id] ?? 0;
              return (
                <div key={prod.id} className="rounded-lg border border-divider bg-canvas-alt p-3 flex flex-col justify-between gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-ink">{prod.name}</span>
                    <span className="text-xs font-mono text-selected">${prod.priceUsd}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    {elig.eligible ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCart((c) => ({ ...c, [prod.id]: Math.max(0, (c[prod.id] ?? 0) - 1) }))}
                          className="px-2 py-0.5 rounded border border-control-border text-xs cursor-pointer"
                        >
                          -
                        </button>
                        <span className="text-xs font-mono">{qty}</span>
                        <button
                          type="button"
                          onClick={() => setCart((c) => ({ ...c, [prod.id]: (c[prod.id] ?? 0) + 1 }))}
                          className="px-2 py-0.5 rounded border border-selected/50 text-xs cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-ink-muted">{elig.reason}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {cartLines.length > 0 && (
            <div className="rounded-xl border border-selected/30 bg-selected-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div>
                  One-time: <strong className="font-mono">${(quote.oneTimeCents / 100).toFixed(2)}</strong> · Recurring:{" "}
                  <strong className="font-mono">${(quote.recurringMonthlyCents / 100).toFixed(2)}/mo</strong>
                </div>
                {quote.recommendation && (
                  <div className="flex items-center gap-1.5 text-selected">
                    <Sparkles size={13} />
                    <span>{quote.recommendation.reason}</span>
                  </div>
                )}
                {!quote.valid && quote.errors[0] && <div className="text-amber-300">{quote.errors[0]}</div>}
              </div>
              <button
                type="button"
                disabled={busy || !quote.valid || cartLines.length !== 1}
                onClick={async () => {
                  setBusy(true);
                  setStatusMsg(null);
                  try {
                    const res = await fetch("/api/addons/checkout", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      credentials: "include",
                      body: JSON.stringify({ lines: cartLines }),
                    });
                    const json = await res.json().catch(() => ({}));
                    if (res.ok && json?.url) {
                      window.location.href = json.url;
                    } else {
                      setStatusMsg(json?.error || "Could not start add-on checkout.");
                    }
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-action hover:bg-action-hover text-on-action font-medium cursor-pointer disabled:opacity-50"
              >
                {busy ? "Opening Checkout..." : `Checkout ($${(quote.totalCents / 100).toFixed(2)})`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB: FEATURE ENTITLEMENTS */}
      {tab === "features" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {featureMatrix.map((f) => (
            <div key={f.name} className="rounded-lg border border-divider bg-canvas-alt p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {f.enabled ? <Check size={14} className="text-selected" /> : <Lock size={14} className="text-ink-muted" />}
                <span className={f.enabled ? "text-ink" : "text-ink-secondary"}>{f.name}</span>
              </div>
              <span className="text-[10px] font-mono text-ink-muted">{f.enabled ? "Available" : f.req}</span>
            </div>
          ))}
        </div>
      )}

      {/* TAB: INVOICES */}
      {tab === "invoices" && (
        <div className="space-y-2 text-xs">
          {invoices.length > 0 ? (
            invoices.map((inv: any) => (
              <div key={inv.id} className="flex justify-between items-center rounded-lg border border-divider bg-canvas-alt p-3 text-ink">
                <span className="font-mono">{inv.id}</span>
                <span className="font-mono text-selected tabular-nums">
                  ${typeof inv.amount === "number" ? inv.amount.toFixed(2) : ((inv.total_minor || 0) / 100).toFixed(2)} {String(inv.currency || "USD").toUpperCase()}
                </span>
              </div>
            ))
          ) : (
            <p className="text-ink-muted">No paid Creem invoices recorded for this workspace yet.</p>
          )}
        </div>
      )}
    </div>
  );
}

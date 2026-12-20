"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  DollarSign,
  Download,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Plus,
  Layers,
  Tag,
  Receipt,
  CreditCard,
  Sliders,
} from "lucide-react";
import {
  CONSOLE_BADGE_DANGER,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_WARN,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_INPUT,
  CONSOLE_PANEL,
} from "@/lib/consoleSurface";
import { cn } from "@/lib/utils";
import { commandFetch, useCommandSession } from "@/components/command/CommandContext";
import { CommandError, CommandPageHeader, CommandUnavailable } from "@/components/command/CommandStates";

type TabId = "overview" | "subscriptions" | "invoices" | "catalog" | "offers" | "entitlements" | "reconcile";

interface FinancialsData {
  mrr: { plansUsd: number; addonsUsd: number; totalUsd: number; arrUsd: number; currency: string };
  subscriptions: {
    total: number;
    statusCounts: Record<string, number>;
    planBreakdown: Record<string, { count: number; monthly: number; annual: number; mrrUsd: number }>;
    unavailable?: boolean;
  };
  invoices: { paidCount: number; grossPaidUsd: number; refundedUsd: number; disputedCount: number; unavailable?: boolean };
  latestReconciliation: { id: string; status: string; mismatches_count: number; started_at: string } | null;
  aiCostTelemetry: {
    note: string;
    sampleSize: number;
    pricedLogs: number;
    unpricedLogs: number;
    estimatedUsd: number;
    unavailable?: boolean;
  };
  historicalSeriesReason: string;
}

interface SubRow {
  id: string;
  organization_id: string;
  plan_id: string;
  billing_cycle: string;
  selected_platform?: string | null;
  status: string;
  billing_provider: string;
  current_period_end?: string | null;
  organizations?: { name?: string } | Array<{ name?: string }> | null;
}

interface InvoiceRow {
  id: string;
  organization_id: string | null;
  billing_provider: string | null;
  provider_order_id: string | null;
  amount: number;
  currency: string;
  status: string;
  paid_at: string | null;
  created_at: string;
  organizations?: { name?: string } | Array<{ name?: string }> | null;
}

interface CatalogData {
  plans: Array<{ id: string; name: string; priceMonthlyUsd: number; priceAnnualUsd: number }>;
  addons: Array<{ id: string; name: string; kind: string; priceUsd: number; annualPriceUsd: number | null; enabled: boolean; creemProductIdConfigured: boolean }>;
  versions: Array<{ id: string; item_type: string; item_key: string; version_tag: string; monthly_cents: number; status: string; created_at: string }>;
  versionsUnavailable?: boolean;
}

interface OfferRow {
  id: string;
  code: string;
  name: string;
  offer_type: string;
  discount_type: string;
  discount_value: number;
  max_redemptions: number | null;
  current_redemptions: number;
  status: string;
}

interface OverrideRow {
  id: string;
  organization_id: string;
  resource: string;
  override_value: number;
  reason: string;
  expires_at: string | null;
  revoked_at: string | null;
  organizations?: { name?: string } | Array<{ name?: string }> | null;
}

interface ReconRun {
  id?: string;
  status: string;
  checked_subscriptions?: number;
  checked_invoices?: number;
  mismatches_count: number;
  summary_json?: { issues?: Array<{ kind: string; id: string; detail: string }> };
  started_at?: string;
}

function orgNameOf(rel: { name?: string } | Array<{ name?: string }> | null | undefined, fallback?: string | null) {
  const rec = Array.isArray(rel) ? rel[0] : rel;
  return rec?.name || fallback || "—";
}

export default function CommercialDivisionPage() {
  const session = useCommandSession();
  const [tab, setTab] = useState<TabId>("overview");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [financials, setFinancials] = useState<FinancialsData | null>(null);
  const [subs, setSubs] = useState<SubRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [offersUnavailable, setOffersUnavailable] = useState(false);
  const [overrides, setOverrides] = useState<OverrideRow[]>([]);
  const [overridesUnavailable, setOverridesUnavailable] = useState(false);
  const [reconRuns, setReconRuns] = useState<ReconRun[]>([]);
  const [reconUnavailable, setReconUnavailable] = useState(false);

  const [offerCode, setOfferCode] = useState("");
  const [offerName, setOfferName] = useState("");
  const [offerValue, setOfferValue] = useState("20");

  const [overrideOrg, setOverrideOrg] = useState("");
  const [overrideResource, setOverrideResource] = useState("ai_credits_per_month");
  const [overrideVal, setOverrideVal] = useState("5000");
  const [overrideReason, setOverrideReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    if (tab === "overview") {
      const r = await commandFetch<FinancialsData>("/api/command/commercial/financials");
      if (!r.ok) setErr(r.error?.message || "Failed to load financials.");
      else setFinancials(r.data || null);
    } else if (tab === "subscriptions") {
      const r = await commandFetch<{ subscriptions: SubRow[] }>("/api/command/commercial/subscriptions");
      if (!r.ok) setErr(r.error?.message || "Failed to load subscriptions.");
      else setSubs(r.data?.subscriptions || []);
    } else if (tab === "invoices") {
      const r = await commandFetch<{ invoices: InvoiceRow[] }>("/api/command/commercial/invoices");
      if (!r.ok) setErr(r.error?.message || "Failed to load invoices.");
      else setInvoices(r.data?.invoices || []);
    } else if (tab === "catalog") {
      const r = await commandFetch<CatalogData>("/api/command/commercial/catalog");
      if (!r.ok) setErr(r.error?.message || "Failed to load catalog.");
      else setCatalog(r.data || null);
    } else if (tab === "offers") {
      const r = await commandFetch<{ offers: OfferRow[]; unavailable?: boolean }>("/api/command/commercial/offers");
      if (!r.ok) setErr(r.error?.message || "Failed to load offers.");
      else {
        setOffers(r.data?.offers || []);
        setOffersUnavailable(Boolean(r.data?.unavailable));
      }
    } else if (tab === "entitlements") {
      const r = await commandFetch<{ overrides: OverrideRow[]; unavailable?: boolean }>("/api/command/commercial/entitlements");
      if (!r.ok) setErr(r.error?.message || "Failed to load entitlement overrides.");
      else {
        setOverrides(r.data?.overrides || []);
        setOverridesUnavailable(Boolean(r.data?.unavailable));
      }
    } else if (tab === "reconcile") {
      const r = await commandFetch<{ runs: ReconRun[]; unavailable?: boolean }>("/api/command/commercial/reconcile");
      if (!r.ok) setErr(r.error?.message || "Failed to load reconciliation runs.");
      else {
        setReconRuns(r.data?.runs || []);
        setReconUnavailable(Boolean(r.data?.unavailable));
      }
    }
    setLoading(false);
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRunReconcile = async () => {
    setFeedback(null);
    setErr(null);
    const r = await commandFetch<{ run: ReconRun; persisted: boolean }>("/api/command/commercial/reconcile", { method: "POST" });
    if (!r.ok) {
      setErr(r.error?.message || "Reconciliation check failed.");
      return;
    }
    setFeedback(`Read-only drift check completed: ${r.data?.run.mismatches_count ?? 0} mismatch(es) found.`);
    void load();
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setFeedback(null);
    const r = await commandFetch("/api/command/commercial/offers", {
      method: "POST",
      body: JSON.stringify({ code: offerCode, name: offerName, discountType: "percent", discountValue: Number(offerValue) }),
    });
    if (!r.ok) {
      setErr(r.error?.message || "Could not create offer.");
      return;
    }
    setOfferCode("");
    setOfferName("");
    setFeedback("Draft offer created.");
    void load();
  };

  const handleToggleOfferStatus = async (offer: OfferRow, nextStatus: "active" | "paused") => {
    const r = await commandFetch("/api/command/commercial/offers", {
      method: "PATCH",
      body: JSON.stringify({ id: offer.id, status: nextStatus }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "commercial.offer_status", () => void handleToggleOfferStatus(offer, nextStatus));
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Failed to update offer status.");
    else {
      setFeedback(`Offer ${offer.code} set to ${nextStatus}.`);
      void load();
    }
  };

  const handleCreateOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await commandFetch("/api/command/commercial/entitlements", {
      method: "POST",
      body: JSON.stringify({
        organizationId: overrideOrg.trim(),
        resource: overrideResource.trim(),
        value: Number(overrideVal),
        reason: overrideReason.trim(),
      }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "commercial.entitlement_override", () => void handleCreateOverride(e));
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Failed to create override.");
    else {
      setOverrideOrg("");
      setOverrideReason("");
      setFeedback("Entitlement override granted and logged to immutable audit trail.");
      void load();
    }
  };

  const handleRevokeOverride = async (id: string) => {
    const r = await commandFetch("/api/command/commercial/entitlements", {
      method: "PATCH",
      body: JSON.stringify({ id }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "commercial.entitlement_override", () => void handleRevokeOverride(id));
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Failed to revoke override.");
    else {
      setFeedback("Override revoked.");
      void load();
    }
  };

  const tabs: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "overview", label: "Revenue", icon: DollarSign },
    { id: "subscriptions", label: "Subscriptions", icon: CreditCard },
    { id: "invoices", label: "Invoices", icon: Receipt },
    { id: "catalog", label: "Catalog", icon: Layers },
    { id: "offers", label: "Offers", icon: Tag },
    { id: "entitlements", label: "Overrides", icon: Sliders },
    { id: "reconcile", label: "Reconcile", icon: ShieldCheck },
  ];

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 05 · Commercial & Financial"
        title="Revenue, Billing & Entitlement Control"
        description="Creem Merchant of Record ledger totals, canonical plan & add-on catalog, promo offers, audited entitlement overrides, and read-only reconciliation. Customer billing remains flat 1 credit/turn."
        freshness="realtime"
        actions={
          <button type="button" onClick={() => void load()} className={CONSOLE_BTN_SECONDARY}>
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
          </button>
        }
      />

      <div className="flex flex-wrap gap-1.5 border-b border-divider pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer",
                active ? "bg-raised text-ink border-action-hover/40" : "bg-transparent text-ink-muted border-transparent hover:text-ink"
              )}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {err && <CommandError message={err} />}
      {feedback && (
        <div className="rounded-xl border border-action-hover/35 bg-surface px-4 py-2.5 text-xs text-selected">
          {feedback}
        </div>
      )}

      {tab === "overview" && financials && (
        <div className="space-y-5 tabular-nums">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className={CONSOLE_PANEL}>
              <p className="text-xs text-ink-muted">Total MRR (Plans + Add-ons)</p>
              <p className="text-2xl font-semibold text-ink mt-1">${financials.mrr.totalUsd.toLocaleString()}</p>
              <p className="text-[11px] text-ink-muted mt-1">
                Plans ${financials.mrr.plansUsd} · Add-ons ${financials.mrr.addonsUsd}
              </p>
            </div>
            <div className={CONSOLE_PANEL}>
              <p className="text-xs text-ink-muted">Run-Rate ARR</p>
              <p className="text-2xl font-semibold text-selected mt-1">${financials.mrr.arrUsd.toLocaleString()}</p>
              <p className="text-[11px] text-ink-muted mt-1">{financials.subscriptions.total} subscriptions tracked</p>
            </div>
            <div className={CONSOLE_PANEL}>
              <p className="text-xs text-ink-muted">Settled Invoices</p>
              <p className="text-2xl font-semibold text-ink mt-1">${financials.invoices.grossPaidUsd.toLocaleString()}</p>
              <p className="text-[11px] text-ink-muted mt-1">
                {financials.invoices.paidCount} paid · ${financials.invoices.refundedUsd} refunded · {financials.invoices.disputedCount} disputed
              </p>
            </div>
            <div className={CONSOLE_PANEL}>
              <p className="text-xs text-ink-muted">Internal AI Ref Cost (Telemetry)</p>
              <p className="text-2xl font-semibold text-ink mt-1">${financials.aiCostTelemetry.estimatedUsd.toFixed(4)}</p>
              <p className="text-[11px] text-ink-muted mt-1">
                {financials.aiCostTelemetry.pricedLogs} priced / {financials.aiCostTelemetry.unpricedLogs} unpriced
              </p>
            </div>
          </div>

          <div className={CONSOLE_PANEL}>
            <h2 className="text-sm font-medium text-ink mb-3">Plan distribution (active + historical)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              {Object.entries(financials.subscriptions.planBreakdown).map(([plan, stats]) => (
                <div key={plan} className="rounded-lg border border-divider bg-surface p-3">
                  <p className="text-xs font-medium text-ink capitalize">{plan.replace(/_/g, " ")}</p>
                  <p className="text-lg font-semibold text-ink mt-1">{stats.count}</p>
                  <p className="text-[11px] text-ink-muted">
                    {stats.monthly}mo / {stats.annual}yr · ${stats.mrrUsd} MRR
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className={CONSOLE_PANEL}>
            <div className="flex items-center gap-2 text-xs text-ink-secondary">
              <AlertTriangle className="w-4 h-4 text-ink-muted" />
              <span>{financials.historicalSeriesReason}</span>
            </div>
            <p className="text-[11px] text-ink-muted mt-2">{financials.aiCostTelemetry.note}</p>
          </div>
        </div>
      )}

      {tab === "subscriptions" && (
        <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="border-b border-divider text-ink-muted">
              <tr>
                <th className="py-2 pr-3">Workspace</th>
                <th className="py-2 pr-3">Plan</th>
                <th className="py-2 pr-3">Cycle</th>
                <th className="py-2 pr-3">Channel</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Provider</th>
                <th className="py-2">Period End</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {subs.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-3 font-medium text-ink">{orgNameOf(s.organizations, s.organization_id)}</td>
                  <td className="py-2.5 pr-3 capitalize">{s.plan_id.replace(/_/g, " ")}</td>
                  <td className="py-2.5 pr-3 capitalize">{s.billing_cycle}</td>
                  <td className="py-2.5 pr-3">{s.selected_platform || "all"}</td>
                  <td className="py-2.5 pr-3">
                    <span className={s.status === "active" ? CONSOLE_BADGE_LIVE : s.status === "past_due" ? CONSOLE_BADGE_WARN : CONSOLE_BADGE_MUTED}>
                      {s.status}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3">{s.billing_provider}</td>
                  <td className="py-2.5 text-ink-muted">{s.current_period_end ? s.current_period_end.slice(0, 10) : "—"}</td>
                </tr>
              ))}
              {!loading && subs.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-ink-muted">No subscriptions found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "invoices" && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <a href="/api/command/commercial/invoices?format=csv" className={CONSOLE_BTN_SECONDARY}>
              <Download className="w-3.5 h-3.5" /> Export formula-safe CSV
            </a>
          </div>
          <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-divider text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Workspace</th>
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Provider</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-2.5 pr-3 font-medium text-ink">{orgNameOf(inv.organizations, inv.organization_id)}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px]">{inv.provider_order_id || inv.id.slice(0, 8)}</td>
                    <td className="py-2.5 pr-3">${Number(inv.amount).toFixed(2)} {inv.currency}</td>
                    <td className="py-2.5 pr-3">
                      <span className={inv.status === "paid" ? CONSOLE_BADGE_LIVE : inv.status === "disputed" ? CONSOLE_BADGE_DANGER : CONSOLE_BADGE_MUTED}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">{inv.billing_provider || "creem"}</td>
                    <td className="py-2.5 text-ink-muted">{(inv.paid_at || inv.created_at).slice(0, 10)}</td>
                  </tr>
                ))}
                {!loading && invoices.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-ink-muted">No invoices recorded yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "catalog" && catalog && (
        <div className="space-y-4">
          <div className={CONSOLE_PANEL}>
            <h2 className="text-sm font-medium text-ink mb-3">Canonical Plans</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
              {catalog.plans.map((p) => (
                <div key={p.id} className="rounded-lg border border-divider bg-surface p-3">
                  <p className="text-xs font-semibold text-ink">{p.name}</p>
                  <p className="text-lg font-semibold text-selected mt-1">${p.priceMonthlyUsd}/mo</p>
                  <p className="text-[11px] text-ink-muted">${p.priceAnnualUsd}/yr</p>
                </div>
              ))}
            </div>
          </div>
          <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
            <h2 className="text-sm font-medium text-ink mb-3">Add-on Catalog ({catalog.addons.length} items)</h2>
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-divider text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Kind</th>
                  <th className="py-2 pr-3">Price</th>
                  <th className="py-2 pr-3">Enabled</th>
                  <th className="py-2">Creem Product</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {catalog.addons.slice(0, 30).map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 pr-3 font-mono text-[11px]">{a.id}</td>
                    <td className="py-2 pr-3 text-ink">{a.name}</td>
                    <td className="py-2 pr-3">{a.kind.replace(/_/g, " ")}</td>
                    <td className="py-2 pr-3">${a.priceUsd}{a.annualPriceUsd ? ` ($${a.annualPriceUsd}/yr)` : ""}</td>
                    <td className="py-2 pr-3">{a.enabled ? <span className={CONSOLE_BADGE_LIVE}>Enabled</span> : <span className={CONSOLE_BADGE_MUTED}>Off</span>}</td>
                    <td className="py-2">{a.creemProductIdConfigured ? "Mapped" : "Pending"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "offers" && (
        <div className="space-y-4">
          {offersUnavailable ? (
            <CommandUnavailable title="Commercial offers table pending migration" reason="Apply migration 20261220030000_starx_command_v2_commercial.sql to activate persisted offers." />
          ) : (
            <>
              <form onSubmit={handleCreateOffer} className={cn(CONSOLE_PANEL, "flex flex-wrap items-end gap-3")}>
                <div className="space-y-1">
                  <label className="text-[11px] text-ink-muted">Code</label>
                  <input value={offerCode} onChange={(e) => setOfferCode(e.target.value)} placeholder="FOUNDING20" className={cn(CONSOLE_INPUT, "px-3 py-1.5 text-xs")} required />
                </div>
                <div className="space-y-1 flex-1 min-w-[180px]">
                  <label className="text-[11px] text-ink-muted">Name</label>
                  <input value={offerName} onChange={(e) => setOfferName(e.target.value)} placeholder="Founding cohort 20% discount" className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs")} required />
                </div>
                <div className="space-y-1 w-24">
                  <label className="text-[11px] text-ink-muted">Percent %</label>
                  <input type="number" min="1" max="100" value={offerValue} onChange={(e) => setOfferValue(e.target.value)} className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs")} required />
                </div>
                <button type="submit" className={CONSOLE_BTN_PRIMARY}>
                  <Plus className="w-3.5 h-3.5" /> Create draft
                </button>
              </form>
              <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-divider text-ink-muted">
                    <tr>
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 pr-3">Name</th>
                      <th className="py-2 pr-3">Discount</th>
                      <th className="py-2 pr-3">Redemptions</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider">
                    {offers.map((o) => (
                      <tr key={o.id}>
                        <td className="py-2 pr-3 font-mono font-medium text-ink">{o.code}</td>
                        <td className="py-2 pr-3">{o.name}</td>
                        <td className="py-2 pr-3">{o.discount_type === "percent" ? `${o.discount_value}%` : `$${(o.discount_value / 100).toFixed(2)}`}</td>
                        <td className="py-2 pr-3">{o.current_redemptions}{o.max_redemptions ? ` / ${o.max_redemptions}` : ""}</td>
                        <td className="py-2 pr-3"><span className={o.status === "active" ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>{o.status}</span></td>
                        <td className="py-2">
                          <button type="button" onClick={() => void handleToggleOfferStatus(o, o.status === "active" ? "paused" : "active")} className={CONSOLE_BTN_SECONDARY}>
                            {o.status === "active" ? "Pause" : "Activate"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {tab === "entitlements" && (
        <div className="space-y-4">
          {overridesUnavailable ? (
            <CommandUnavailable title="Entitlement overrides pending migration" reason="Apply migration 20261220030000_starx_command_v2_commercial.sql to activate audited overrides." />
          ) : (
            <>
              <form onSubmit={handleCreateOverride} className={cn(CONSOLE_PANEL, "grid grid-cols-1 md:grid-cols-5 gap-3 items-end")}>
                <div className="space-y-1">
                  <label className="text-[11px] text-ink-muted">Workspace UUID</label>
                  <input value={overrideOrg} onChange={(e) => setOverrideOrg(e.target.value)} placeholder="uuid" className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs")} required />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-ink-muted">Resource</label>
                  <input value={overrideResource} onChange={(e) => setOverrideResource(e.target.value)} className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs")} required />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-ink-muted">Override Value</label>
                  <input type="number" min="0" value={overrideVal} onChange={(e) => setOverrideVal(e.target.value)} className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs")} required />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-ink-muted">Justification</label>
                  <input value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} placeholder="Min 5 chars" className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs")} required />
                </div>
                <button type="submit" className={CONSOLE_BTN_PRIMARY}>Grant override</button>
              </form>
              <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-divider text-ink-muted">
                    <tr>
                      <th className="py-2 pr-3">Workspace</th>
                      <th className="py-2 pr-3">Resource</th>
                      <th className="py-2 pr-3">Value</th>
                      <th className="py-2 pr-3">Reason</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider">
                    {overrides.map((ov) => (
                      <tr key={ov.id}>
                        <td className="py-2 pr-3 font-medium text-ink">{orgNameOf(ov.organizations, ov.organization_id)}</td>
                        <td className="py-2 pr-3 font-mono text-[11px]">{ov.resource}</td>
                        <td className="py-2 pr-3">{ov.override_value}</td>
                        <td className="py-2 pr-3">{ov.reason}</td>
                        <td className="py-2 pr-3"><span className={ov.revoked_at ? CONSOLE_BADGE_MUTED : CONSOLE_BADGE_LIVE}>{ov.revoked_at ? "Revoked" : "Active"}</span></td>
                        <td className="py-2">
                          {!ov.revoked_at && (
                            <button type="button" onClick={() => void handleRevokeOverride(ov.id)} className={CONSOLE_BTN_SECONDARY}>
                              Revoke
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {tab === "reconcile" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-ink-muted">Read-only drift inspection across subscriptions, invoices, and add-ons (never triggers charges or refunds).</p>
            <button type="button" onClick={() => void handleRunReconcile()} className={CONSOLE_BTN_PRIMARY}>
              <ShieldCheck className="w-3.5 h-3.5" /> Run drift check
            </button>
          </div>
          {reconUnavailable ? (
            <CommandUnavailable title="Reconciliation history pending migration" reason="Apply migration 20261220030000_starx_command_v2_commercial.sql to persist reconciliation runs." />
          ) : (
            <div className={cn(CONSOLE_PANEL, "space-y-3")}>
              {reconRuns.map((run, idx) => (
                <div key={run.id || idx} className="rounded-lg border border-divider bg-surface p-3 text-xs tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className={run.status === "clean" ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_WARN}>
                      {run.status} · {run.mismatches_count} mismatch(es)
                    </span>
                    <span className="text-ink-muted">{run.started_at ? run.started_at.slice(0, 19).replace("T", " ") : "Latest"}</span>
                  </div>
                  {(run.summary_json?.issues || []).slice(0, 5).map((issue, i) => (
                    <p key={i} className="text-[11px] text-ink-secondary mt-1">
                      <span className="font-mono text-ink-muted">[{issue.kind}]</span> {issue.detail}
                    </p>
                  ))}
                </div>
              ))}
              {!loading && reconRuns.length === 0 && <p className="text-xs text-ink-muted text-center py-6">No reconciliation runs yet.</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

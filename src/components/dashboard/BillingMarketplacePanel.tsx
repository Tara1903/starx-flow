"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CreditCard, ExternalLink, Package, Search, Sparkles } from "lucide-react";
import { ADDON_PRODUCTS, CANONICAL_PLANS, type PaidPlanTier, type PlatformChannel } from "@/lib/plans";
import { checkAddonEligibility, quoteAddonCart } from "@/lib/entitlements/upgradeRecommender";
import { evaluateUsageThreshold } from "@/lib/entitlements/entitlementEngine";

interface EntitlementsResponse {
  entitlements?: {
    organizationId: string;
    planId: string;
    planName: string;
    selectedPlatform: PlatformChannel | null;
    lifecycleState: string;
    isReadOnly: boolean;
    canPurchaseAddons: boolean;
    limits: Record<string, number>;
    consumptionPacks: Record<string, number>;
  };
}

export function BillingMarketplacePanel() {
  const [data, setData] = useState<EntitlementsResponse["entitlements"] | null>(null);
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [invoices, setInvoices] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<"consumption_pack" | "recurring_capacity">("consumption_pack");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/entitlements", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.entitlements) setData(j.entitlements);
      })
      .catch(() => {});

    fetch("/api/usage/summary", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.summary?.metrics) {
          const map: Record<string, number> = {};
          for (const [k, v] of Object.entries(j.summary.metrics as Record<string, any>)) {
            map[k] = Number(v?.used || 0);
          }
          setUsage(map);
        }
      })
      .catch(() => {});

    fetch("/api/billing/invoices", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (Array.isArray(j?.invoices)) setInvoices(j.invoices);
      })
      .catch(() => {});
  }, []);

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

  const meters = [
    { label: "AI Credits", used: usage.ai_requests || 0, limit: data?.limits?.ai_credits_per_month || 100 },
    { label: "Automation Runs", used: usage.workflow_executions || 0, limit: data?.limits?.automation_executions_per_month || 100 },
    { label: "CRM Contacts", used: usage.contacts || 0, limit: data?.limits?.crm_contacts || 100 },
    { label: "Storage (MB)", used: usage.knowledge_ingestion_mb || 0, limit: data?.limits?.total_storage_mb || 100 },
  ];

  return (
    <div className="space-y-6 rounded-2xl border border-white/10 bg-[#04140D] p-6 text-[#E3F3E8]" id="billing">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h3 className="text-lg font-semibold text-white">Subscription &amp; Add-on Marketplace</h3>
          <p className="text-xs text-[#A4C7B5] mt-0.5">
            Plan: <strong className="text-[#34D399]">{data?.planName || "7-Day Free Trial"}</strong> · State:{" "}
            <span className="font-mono">{data?.lifecycleState || "trialing"}</span>
            {data?.selectedPlatform ? ` · Channel: ${data.selectedPlatform}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={openPortal}
          disabled={busy}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#10B981]/20 border border-[#34D399]/40 text-xs font-medium text-[#D6F7E8] hover:bg-[#10B981]/30 cursor-pointer"
        >
          <CreditCard size={14} />
          <span>Manage Billing &amp; Invoices</span>
          <ExternalLink size={12} />
        </button>
      </div>

      {statusMsg && <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">{statusMsg}</div>}

      {/* Usage Meters with 80/90/100% Warnings */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {meters.map((m) => {
          const threshold = evaluateUsageThreshold(m.used, m.limit);
          const pct = m.limit > 0 ? Math.min(100, Math.round((m.used / m.limit) * 100)) : 0;
          return (
            <div key={m.label} className="rounded-xl border border-white/10 bg-[#02110A] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#A4C7B5]">{m.label}</span>
                {threshold !== "normal" && <AlertTriangle size={13} className="text-amber-400" />}
              </div>
              <div className="text-sm font-mono text-white">
                {m.used.toLocaleString()} / {m.limit.toLocaleString()}
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    threshold === "exhausted_100"
                      ? "bg-rose-500"
                      : threshold === "warning_90" || threshold === "warning_80"
                        ? "bg-amber-400"
                        : "bg-[#10B981]"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Add-on Marketplace Search & Filter */}
      <div className="space-y-3 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            <Package size={15} className="text-[#34D399]" />
            <span>Add-on Marketplace ({ADDON_PRODUCTS.length} products)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#A4C7B5]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter add-ons..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-[#02110A] border border-white/10 text-xs text-white"
              />
            </div>
            <button
              type="button"
              onClick={() => setKind("consumption_pack")}
              className={`px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                kind === "consumption_pack" ? "bg-[#10B981]/20 text-[#D6F7E8]" : "text-[#A4C7B5]"
              }`}
            >
              Packs
            </button>
            <button
              type="button"
              onClick={() => setKind("recurring_capacity")}
              className={`px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                kind === "recurring_capacity" ? "bg-[#10B981]/20 text-[#D6F7E8]" : "text-[#A4C7B5]"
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
              <div key={prod.id} className="rounded-lg border border-white/10 bg-[#02110A] p-3 flex flex-col justify-between gap-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium text-white">{prod.name}</span>
                  <span className="text-xs font-mono text-[#34D399]">${prod.priceUsd}</span>
                </div>
                <div className="flex items-center justify-between">
                  {elig.eligible ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCart((c) => ({ ...c, [prod.id]: Math.max(0, (c[prod.id] ?? 0) - 1) }))}
                        className="px-2 py-0.5 rounded border border-white/15 text-xs cursor-pointer"
                      >
                        -
                      </button>
                      <span className="text-xs font-mono">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setCart((c) => ({ ...c, [prod.id]: (c[prod.id] ?? 0) + 1 }))}
                        className="px-2 py-0.5 rounded border border-[#34D399]/50 text-xs cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#6D9481]">{elig.reason}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {cartLines.length > 0 && (
          <div className="rounded-xl border border-[#34D399]/30 bg-[#071D13] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-1">
              <div>
                One-time: <strong className="font-mono">${(quote.oneTimeCents / 100).toFixed(2)}</strong> · Recurring:{" "}
                <strong className="font-mono">${(quote.recurringMonthlyCents / 100).toFixed(2)}/mo</strong>
              </div>
              {quote.recommendation && (
                <div className="flex items-center gap-1.5 text-[#34D399]">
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
              className="px-4 py-2 rounded-lg bg-[#10B981] text-[#010B06] font-medium cursor-pointer disabled:opacity-50"
            >
              {busy ? "Opening Checkout..." : `Checkout ($${(quote.totalCents / 100).toFixed(2)})`}
            </button>
          </div>
        )}
      </div>

      {/* Invoices */}
      {invoices.length > 0 && (
        <div className="pt-2 border-t border-white/10">
          <h4 className="text-xs font-mono uppercase tracking-wider text-[#A4C7B5] mb-2">Recent Invoices</h4>
          <div className="space-y-1 text-xs">
            {invoices.slice(0, 5).map((inv: any) => (
              <div key={inv.id} className="flex justify-between text-[#E3F3E8]">
                <span>{inv.id}</span>
                <span className="font-mono">${((inv.total_minor || 0) / 100).toFixed(2)} USD</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

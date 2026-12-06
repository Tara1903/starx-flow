"use client";

import React, { useState } from "react";
import { Check, CheckCircle2, ShieldAlert, Users } from "lucide-react";
import {
  CONSOLE_PANEL,
  CONSOLE_PANEL_LG,
  CONSOLE_HEADING,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";
import type { Client } from "../../store/adminStore";
import { ADDON_PRODUCTS, CANONICAL_PLANS, normalizePlanId } from "@/lib/plans";
import { ANDROID_RELEASE } from "@/lib/androidRelease";

interface AdminPlansViewProps {
  clients: Client[];
}

interface PlanTier {
  id: string;
  name: string;
  price: string;
  cadence: string;
  badge: string;
  popular?: boolean;
  description: string;
  features: string[];
  activePlanKey: string;
}

export function AdminPlansView({ clients }: AdminPlansViewProps) {
  const [overrideOrgId, setOverrideOrgId] = useState("");
  const [overrideResource, setOverrideResource] = useState("ai_credits_per_month");
  const [overrideValue, setOverrideValue] = useState("5000");
  const [overrideReason, setOverrideReason] = useState("");
  const [overrideMsg, setOverrideMsg] = useState<string | null>(null);

  const handleGrantOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setOverrideMsg(null);
    const token = typeof window !== "undefined" ? localStorage.getItem("sb-iotuxpcqewdzvqzncpad-auth-token") : null;
    let bearer = "";
    try {
      bearer = token ? JSON.parse(token)?.access_token || "" : "";
    } catch {}
    const res = await fetch("/api/admin/commercial", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: JSON.stringify({
        action: "grant_override",
        organizationId: overrideOrgId.trim(),
        resource: overrideResource.trim(),
        overrideValue: Number(overrideValue),
        reason: overrideReason.trim(),
        expiresInDays: 30,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setOverrideMsg(res.ok ? "Audited entitlement override saved." : json?.error || "Failed to save override.");
  };
  const tiers: PlanTier[] = [
    {
      id: "free",
      name: CANONICAL_PLANS.trial.name,
      price: `$${CANONICAL_PLANS.trial.price}`,
      cadence: "7-day trial",
      badge: "Evaluation",
      description: CANONICAL_PLANS.trial.description,
      features: CANONICAL_PLANS.trial.features,
      activePlanKey: "trial",
    },
    {
      id: "single_platform",
      name: CANONICAL_PLANS.single_platform.name,
      price: `$${CANONICAL_PLANS.single_platform.price}`,
      cadence: "per month",
      badge: "Single channel",
      description: CANONICAL_PLANS.single_platform.description,
      features: CANONICAL_PLANS.single_platform.features,
      activePlanKey: "single_platform",
    },
    {
      id: "starter",
      name: CANONICAL_PLANS.starter.name,
      price: `$${CANONICAL_PLANS.starter.price}`,
      cadence: "per month",
      badge: "Solo practices",
      description: CANONICAL_PLANS.starter.description,
      features: CANONICAL_PLANS.starter.features,
      activePlanKey: "starter",
    },
    {
      id: "growth",
      name: CANONICAL_PLANS.growth.name,
      price: `$${CANONICAL_PLANS.growth.price}`,
      cadence: "per month",
      badge: "Most popular",
      popular: true,
      description: CANONICAL_PLANS.growth.description,
      features: CANONICAL_PLANS.growth.features,
      activePlanKey: "growth",
    },
    {
      id: "pro",
      name: CANONICAL_PLANS.pro.name,
      price: `$${CANONICAL_PLANS.pro.price}`,
      cadence: "per month",
      badge: "Multi-provider",
      description: CANONICAL_PLANS.pro.description,
      features: CANONICAL_PLANS.pro.features,
      activePlanKey: "pro",
    },
    {
      id: "enterprise",
      name: "Enterprise",
      price: "Custom",
      cadence: "annual contract",
      badge: "Custom SLA",
      description: "Dedicated infrastructure, private cluster nodes, and custom tuning.",
      features: [
        "Unlimited AI receptionists",
        "Dedicated isolated VPC nodes",
        "Custom uptime targets",
        "Dedicated technical account manager",
        "Custom fine-tuned agent models",
        "Row Level Security & encrypted data storage",
      ],
      activePlanKey: "enterprise",
    },
  ];

  const freeTrialCount = clients.filter(
    (c) => normalizePlanId(c.plan) === "trial" || c.status?.toLowerCase() === "trial"
  ).length;
  const enabledAddonsCount = ADDON_PRODUCTS.filter((a) => a.enabled).length;
  void enabledAddonsCount;
  const starterCount = clients.filter(
    (c) => normalizePlanId(c.plan) === "starter" && c.status?.toLowerCase() !== "trial"
  ).length;
  const growthCount = clients.filter(
    (c) => normalizePlanId(c.plan) === "growth" && c.status?.toLowerCase() !== "trial"
  ).length;
  const proCount = clients.filter(
    (c) => normalizePlanId(c.plan) === "pro" && c.status?.toLowerCase() !== "trial"
  ).length;
  const enterpriseCount = clients.filter(
    (c) => c.plan?.toLowerCase() === "enterprise" && c.status?.toLowerCase() !== "trial"
  ).length;

  const actualMRR =
    starterCount * CANONICAL_PLANS.starter.price +
    growthCount * CANONICAL_PLANS.growth.price +
    proCount * CANONICAL_PLANS.pro.price +
    enterpriseCount * 299;

  const annualARR = actualMRR * 12;
  const activePaidCount = starterCount + growthCount + proCount + enterpriseCount;
  const arpu = activePaidCount > 0 ? Math.round(actualMRR / activePaidCount) : 0;

  const getTierCount = (tierKey: string) => {
    switch (tierKey) {
      case "free":
        return freeTrialCount;
      case "starter":
        return starterCount;
      case "growth":
        return growthCount;
      case "pro":
        return proCount;
      case "enterprise":
        return enterpriseCount;
      default:
        return 0;
    }
  };

  return (
    <div className="space-y-6 select-none tabular-nums">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className={CONSOLE_HEADING}>Subscription plans</h1>
            <span className={CONSOLE_BADGE_MUTED}>{tiers.length} active tiers</span>
          </div>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Synced with Creem Merchant of Record products and workspace tier limits
          </p>
        </div>
      </div>

      {/* 4 Summary Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={CONSOLE_PANEL}>
          <p className="text-xs font-medium text-ink-secondary">Total clients</p>
          <p className="text-[28px] font-semibold text-ink tracking-[-0.02em] mt-2 leading-none">
            {clients.length}
          </p>
          <p className="text-xs text-ink-muted mt-2">Across all tiers</p>
        </div>

        <div className={CONSOLE_PANEL}>
          <p className="text-xs font-medium text-ink-secondary">Monthly MRR</p>
          <p className="text-[28px] font-semibold text-ink tracking-[-0.02em] mt-2 leading-none">
            ${actualMRR.toLocaleString()}
          </p>
          <p className="text-xs text-ink-muted mt-2">${annualARR.toLocaleString()} ARR run-rate</p>
        </div>

        <div className={CONSOLE_PANEL}>
          <p className="text-xs font-medium text-ink-secondary">Paid subscriptions</p>
          <p className="text-[28px] font-semibold text-ink tracking-[-0.02em] mt-2 leading-none">
            {activePaidCount}
          </p>
          <p className="text-xs text-ink-muted mt-2">{freeTrialCount} in 7-day trials</p>
        </div>

        <div className={CONSOLE_PANEL}>
          <p className="text-xs font-medium text-ink-secondary">Average ARPU</p>
          <p className="text-[28px] font-semibold text-selected tracking-[-0.02em] mt-2 leading-none">
            ${arpu}
          </p>
          <p className="text-xs text-ink-muted mt-2">Per paid workspace</p>
        </div>
      </div>

      {/* Plan Tier Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {tiers.map((tier) => {
          const subscriberCount = getTierCount(tier.activePlanKey);
          const percentAllocation =
            clients.length > 0 ? Math.round((subscriberCount / clients.length) * 100) : 0;

          return (
            <div
              key={tier.id}
              className={cn(
                CONSOLE_PANEL_LG,
                "flex flex-col justify-between transition-colors",
                tier.popular && "border-action-hover/35"
              )}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className={tier.popular ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>
                    {tier.badge}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
                    <Users className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.65} />
                    {subscriberCount} client{subscriberCount === 1 ? "" : "s"}
                  </span>
                </div>

                <h2 className="text-base font-semibold text-ink">{tier.name}</h2>
                <p className="text-xs text-ink-muted mt-1 mb-4 leading-relaxed">
                  {tier.description}
                </p>

                <div className="flex items-baseline gap-1.5 pb-4 border-b border-divider">
                  <span className="text-[28px] font-semibold text-ink tracking-[-0.02em]">
                    {tier.price}
                  </span>
                  <span className="text-xs text-ink-muted">/ {tier.cadence}</span>
                </div>

                <div className="py-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-muted">Client share</span>
                    <span className="text-ink font-medium">
                      {percentAllocation}% ({subscriberCount})
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-surface border border-divider rounded-full overflow-hidden">
                    <div
                      className="h-full bg-action-hover rounded-full"
                      style={{ width: `${percentAllocation}%` }}
                    />
                  </div>
                </div>

                <ul className="space-y-2 text-xs text-ink-secondary">
                  {tier.features.map((feat, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-selected flex-shrink-0 mt-0.5" strokeWidth={1.75} />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-4 border-t border-divider flex items-center justify-between text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-selected" strokeWidth={1.65} />
                  Creem billing synced
                </span>
                <span className="font-mono text-[11px]">{tier.id}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add-ons v1.0 & Infrastructure Capacity Governance */}
      <div className={cn(CONSOLE_PANEL_LG, "p-6 space-y-4")}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Add-on Marketplace Catalog ({ADDON_PRODUCTS.length} products)
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Selective launch activation: {ADDON_PRODUCTS.filter((a) => a.enabled).length} initial launch products enabled; demand &amp; infra-dependent products remain gated.
            </p>
          </div>
          <span className={CONSOLE_BADGE_MUTED}>Version 1.0.0</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-divider text-ink-muted">
                <th className="py-2 pr-4">Product</th>
                <th className="py-2 pr-4">Type</th>
                <th className="py-2 pr-4">Price</th>
                <th className="py-2 pr-4">Launch Tier</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {ADDON_PRODUCTS.slice(0, 18).map((item) => (
                <tr key={item.id}>
                  <td className="py-2 pr-4 font-medium text-ink">{item.name}</td>
                  <td className="py-2 pr-4 text-ink-secondary">{item.kind === "consumption_pack" ? "One-time (12m)" : "Recurring"}</td>
                  <td className="py-2 pr-4 font-mono text-ink">${item.priceUsd}</td>
                  <td className="py-2 pr-4 font-mono text-ink-muted">{item.launchTier}</td>
                  <td className="py-2">
                    <span className={item.enabled ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>
                      {item.enabled ? "Enabled" : "Gated"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {/* Audited Entitlement Overrides */}
      <div className={cn(CONSOLE_PANEL_LG, "p-6 space-y-4")}>
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-selected" />
          <h2 className="text-base font-semibold text-ink">Grant Audited Entitlement Override</h2>
        </div>
        <form onSubmit={handleGrantOverride} className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
          <input
            type="text"
            required
            placeholder="Organization UUID"
            value={overrideOrgId}
            onChange={(e) => setOverrideOrgId(e.target.value)}
            className="px-3 py-2 rounded-lg bg-surface border border-divider text-ink"
          />
          <input
            type="text"
            required
            placeholder="Resource key"
            value={overrideResource}
            onChange={(e) => setOverrideResource(e.target.value)}
            className="px-3 py-2 rounded-lg bg-surface border border-divider text-ink"
          />
          <input
            type="number"
            required
            min={0}
            value={overrideValue}
            onChange={(e) => setOverrideValue(e.target.value)}
            className="px-3 py-2 rounded-lg bg-surface border border-divider text-ink"
          />
          <input
            type="text"
            required
            placeholder="Audit reason"
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
            className="px-3 py-2 rounded-lg bg-surface border border-divider text-ink"
          />
          <button type="submit" className="px-3 py-2 rounded-lg bg-action-hover text-white font-medium cursor-pointer">
            Grant Override (30d)
          </button>
        </form>
        {overrideMsg && <p className="text-xs text-ink-secondary">{overrideMsg}</p>}
      </div>

      {/* Application Release Management */}
      <div className={cn(CONSOLE_PANEL_LG, "p-6 space-y-4")}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink">Application Release Management (Android)</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Canonical release manifest for com.starxflow.mobile synced with /api/mobile/v1/releases/latest and /api/downloads/android.
            </p>
          </div>
          <span className={CONSOLE_BADGE_LIVE}>{ANDROID_RELEASE.approvalStatus}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-surface border border-divider">
            <div className="text-ink-muted">Published Release</div>
            <div className="font-mono font-semibold text-ink mt-1">
              v{ANDROID_RELEASE.version} (build {ANDROID_RELEASE.versionCode})
            </div>
          </div>
          <div className="p-3 rounded-lg bg-surface border border-divider">
            <div className="text-ink-muted">Update Policy</div>
            <div className="font-mono text-ink mt-1">
              {ANDROID_RELEASE.updatePolicy} · min build {ANDROID_RELEASE.minSupportedVersionCode}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-surface border border-divider">
            <div className="text-ink-muted">Artifact Size</div>
            <div className="font-mono text-ink mt-1">{ANDROID_RELEASE.bytes.toLocaleString()} bytes</div>
          </div>
          <div className="p-3 rounded-lg bg-surface border border-divider">
            <div className="text-ink-muted">Approved SHA-256</div>
            <div className="font-mono text-[11px] text-ink truncate mt-1" title={ANDROID_RELEASE.sha256}>
              {ANDROID_RELEASE.sha256}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

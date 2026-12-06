"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, Lock, Sparkles } from "lucide-react";
import { useEntitlements } from "./useEntitlements";
import { evaluateUsageThreshold } from "@/lib/entitlements/entitlementEngine";
import type { PlanFeatureFlags, PlanLimits } from "@/lib/plans";

interface ContextualQuotaBannerProps {
  resource: keyof PlanLimits;
  label: string;
  usedOverride?: number;
  unit?: string;
}

export function ContextualQuotaBanner({
  resource,
  label,
  usedOverride,
  unit = "",
}: ContextualQuotaBannerProps) {
  const { snapshot, loading } = useEntitlements();
  if (loading || !snapshot) return null;

  const limit = Number(snapshot.entitlements.limits[resource] ?? 0);
  const used = usedOverride ?? Number(snapshot.liveUsage[resource as string] ?? 0);
  const threshold = evaluateUsageThreshold(used, limit);
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const isReadOnly = snapshot.entitlements.isReadOnly;

  return (
    <div className="rounded-xl border border-divider bg-surface px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex items-center gap-2.5">
        {(threshold !== "normal" || isReadOnly) && (
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        )}
        <span className="font-medium text-ink">{label}:</span>
        <span className="font-mono text-ink-secondary">
          {used.toLocaleString()} / {limit.toLocaleString()}
          {unit ? ` ${unit}` : ""} ({pct}%)
        </span>
        {resource === "ai_credits_per_month" && snapshot.creditWallet.purchasedRemaining > 0 && (
          <span className="text-[11px] font-mono text-[#34D399]">
            +{snapshot.creditWallet.purchasedRemaining.toLocaleString()} purchased
          </span>
        )}
      </div>
      <div className="flex items-center gap-3">
        <div className="w-24 h-1.5 rounded-full bg-white/10 overflow-hidden hidden sm:block">
          <div
            className={`h-full rounded-full ${
              threshold === "exhausted_100" || isReadOnly
                ? "bg-rose-500"
                : threshold === "warning_90" || threshold === "warning_80"
                  ? "bg-amber-400"
                  : "bg-[#10B981]"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <Link
          href="/dashboard?section=settings#billing"
          className="text-[11px] font-medium text-[#34D399] hover:underline whitespace-nowrap"
        >
          {isReadOnly
            ? "Reactivate plan"
            : threshold === "exhausted_100"
              ? "Top up or upgrade"
              : `${snapshot.entitlements.planName}`}
        </Link>
      </div>
    </div>
  );
}

interface FeatureLockGateProps {
  feature: keyof PlanFeatureFlags;
  title: string;
  requiredPlanLabel?: string;
  providerPendingReason?: string;
  children: React.ReactNode;
}

export function FeatureLockGate({
  feature,
  title,
  requiredPlanLabel = "an eligible subscription",
  providerPendingReason,
  children,
}: FeatureLockGateProps) {
  const { snapshot, loading } = useEntitlements();
  if (loading || !snapshot) return <>{children}</>;

  if (providerPendingReason) {
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-2 text-xs text-ink-secondary">
        <div className="flex items-center gap-2 text-amber-300 font-medium">
          <AlertTriangle className="w-4 h-4" />
          <span>{title} — Pending provider approval</span>
        </div>
        <p>{providerPendingReason}</p>
      </div>
    );
  }

  const unlocked = Boolean(snapshot.entitlements.featureFlags[feature]);
  if (unlocked) return <>{children}</>;

  return (
    <div className="rounded-xl border border-divider bg-surface p-6 space-y-3 text-xs">
      <div className="flex items-center gap-2 text-ink font-semibold text-sm">
        <Lock className="w-4 h-4 text-[#34D399]" />
        <span>{title} requires {requiredPlanLabel}</span>
      </div>
      <p className="text-ink-muted">
        Your current plan ({snapshot.entitlements.planName}) does not include {title.toLowerCase()}. Existing records remain preserved; upgrade when you need this capability.
      </p>
      <Link
        href="/dashboard?section=settings#billing"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10B981]/20 border border-[#34D399]/40 text-[#D6F7E8] font-medium"
      >
        <Sparkles className="w-3.5 h-3.5" />
        <span>View upgrade options</span>
      </Link>
    </div>
  );
}

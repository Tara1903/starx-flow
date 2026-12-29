"use client";

import { useCallback, useEffect, useState } from "react";
import type { PlanFeatureFlags, PlanLimits, PlanTier, PlatformChannel } from "@/lib/plans";
import { useOptionalWorkspaceContext } from "@/components/workspace/WorkspaceContextProvider";

export interface EntitlementSnapshot {
  entitlements: {
    organizationId: string;
    planId: PlanTier;
    planName: string;
    selectedPlatform: PlatformChannel | null;
    lifecycleState: string;
    isReadOnly: boolean;
    canPurchaseAddons: boolean;
    isReviewerProtected: boolean;
    limits: PlanLimits;
    featureFlags: PlanFeatureFlags;
    consumptionPacks: Record<string, number>;
  };
  subscriptionDetails: {
    planId: PlanTier;
    planName: string;
    status: string;
    lifecycleState: string;
    billingCycle: "monthly" | "annual";
    basePriceUsd: number;
    recurringAddonsMonthlyUsd: number;
    selectedPlatform: PlatformChannel | null;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    nextResetAt: string | null;
    trialStartedAt: string | null;
    trialEndsAt: string | null;
    cancelAtPeriodEnd: boolean;
    gracePeriodEndsAt: string | null;
    readOnlySince: string | null;
    dataRecoveryUntil: string | null;
  };
  creditWallet: {
    includedTotal: number;
    includedUsed: number;
    includedRemaining: number;
    purchasedRemaining: number;
    reservedCredits: number;
    availableTotal: number;
    recentTransactions: Array<{
      id: string;
      modelId: string;
      reservedCredits: number;
      settledCredits: number | null;
      status: string;
      createdAt: string;
      settledAt: string | null;
    }>;
  };
  purchasedAddons: Array<{
    id: string;
    addonId: string;
    name: string;
    kind: string;
    resource: string;
    initialQuantity: number;
    remainingQuantity: number;
    consumedQuantity: number;
    unitPriceUsd: number;
    billingInterval: string | null;
    status: string;
    purchasedAt: string;
    expiresAt: string | null;
  }>;
  liveUsage: Record<string, number>;
}

const REFRESH_EVENT = "starx:entitlements-refresh";

export function broadcastEntitlementsRefresh() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
  }
}

export function useEntitlements() {
  const workspaceCtx = useOptionalWorkspaceContext();
  const [snapshot, setSnapshot] = useState<EntitlementSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (workspaceCtx) {
      await workspaceCtx.refreshEntitlements();
      return;
    }
    try {
      const res = await fetch("/api/entitlements", { credentials: "include" });
      if (res.ok) {
        const json = await res.json();
        if (json?.entitlements) setSnapshot(json);
      }
    } catch {
      // Non-fatal network interruption
    } finally {
      setLoading(false);
    }
  }, [workspaceCtx]);

  useEffect(() => {
    if (workspaceCtx) return;
    refresh();
    const handler = () => {
      refresh();
    };
    window.addEventListener(REFRESH_EVENT, handler);
    return () => window.removeEventListener(REFRESH_EVENT, handler);
  }, [refresh, workspaceCtx]);

  if (workspaceCtx) {
    return {
      snapshot: workspaceCtx.entitlements,
      loading: workspaceCtx.loading,
      refresh: workspaceCtx.refreshEntitlements,
    };
  }

  return { snapshot, loading, refresh };
}

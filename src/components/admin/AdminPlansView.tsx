"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, Check, CheckCircle2, ShieldAlert, UploadCloud, Users } from "lucide-react";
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
import {
  ANDROID_RELEASE,
  ANDROID_RELEASE_HISTORY,
  type AndroidReleaseAuditEntry,
  type AndroidReleaseManifestEntry,
  type ReleaseUpdatePolicy,
} from "@/lib/androidRelease";

interface AdminReleaseStatePayload {
  publishedRelease: AndroidReleaseManifestEntry | null;
  history: AndroidReleaseManifestEntry[];
  auditLogs: AndroidReleaseAuditEntry[];
  envApprovedShaConfigured: boolean;
  envApprovedShaMatchesActive: boolean;
  fcmConfigured: boolean;
  registeredAndroidDevicesCount: number;
}

function getAdminBearerToken(): string {
  if (typeof window === "undefined") return "";
  try {
    const authKey = Object.keys(localStorage).find((k) => /^sb-[a-z0-9]+-auth-token$/i.test(k));
    if (!authKey) return "";
    const token = localStorage.getItem(authKey);
    return token ? JSON.parse(token)?.access_token || "" : "";
  } catch {
    return "";
  }
}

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

  const [releaseState, setReleaseState] = useState<AdminReleaseStatePayload>({
    publishedRelease: ANDROID_RELEASE,
    history: ANDROID_RELEASE_HISTORY,
    auditLogs: [],
    envApprovedShaConfigured: true,
    envApprovedShaMatchesActive: true,
    fcmConfigured: false,
    registeredAndroidDevicesCount: 0,
  });
  const [releaseBusy, setReleaseBusy] = useState(false);
  const [releaseFeedback, setReleaseFeedback] = useState<string | null>(null);
  const [notesDrafts, setNotesDrafts] = useState<Record<number, string>>({});
  const [policyDrafts, setPolicyDrafts] = useState<Record<number, ReleaseUpdatePolicy>>({});
  const [minBuildDrafts, setMinBuildDrafts] = useState<Record<number, string>>({});
  const [newVersionName, setNewVersionName] = useState("1.0.1");
  const [newVersionCode, setNewVersionCode] = useState("9");
  const [newBytes, setNewBytes] = useState("4322902");
  const [newSha256, setNewSha256] = useState("");
  const [newFilename, setNewFilename] = useState("StarX-Flow-1.0.1.apk");
  const [newPolicy, setNewPolicy] = useState<ReleaseUpdatePolicy>("optional");
  const [newMinBuild, setNewMinBuild] = useState("6");
  const [newNotes, setNewNotes] = useState(
    "Added Subscription & Usage Center, background update discovery, and verified in-app APK updater.",
  );

  const syncDraftsFromHistory = useCallback((history: AndroidReleaseManifestEntry[]) => {
    setNotesDrafts((prev) => {
      const next = { ...prev };
      for (const r of history) {
        if (next[r.versionCode] === undefined) next[r.versionCode] = r.releaseNotes.join("\n");
      }
      return next;
    });
    setPolicyDrafts((prev) => {
      const next = { ...prev };
      for (const r of history) {
        if (next[r.versionCode] === undefined) next[r.versionCode] = r.updatePolicy;
      }
      return next;
    });
    setMinBuildDrafts((prev) => {
      const next = { ...prev };
      for (const r of history) {
        if (next[r.versionCode] === undefined) next[r.versionCode] = String(r.minSupportedVersionCode);
      }
      return next;
    });
  }, []);

  const loadReleaseState = useCallback(async () => {
    const bearer = getAdminBearerToken();
    if (!bearer) return;
    try {
      const res = await fetch("/api/admin/releases", {
        headers: { Authorization: `Bearer ${bearer}` },
      });
      if (!res.ok) return;
      const payload = (await res.json()) as AdminReleaseStatePayload & { success?: boolean };
      if (payload.success) {
        setReleaseState({
          publishedRelease: payload.publishedRelease,
          history: payload.history,
          auditLogs: payload.auditLogs ?? [],
          envApprovedShaConfigured: payload.envApprovedShaConfigured,
          envApprovedShaMatchesActive: payload.envApprovedShaMatchesActive,
          fcmConfigured: payload.fcmConfigured,
          registeredAndroidDevicesCount: payload.registeredAndroidDevicesCount ?? 0,
        });
        syncDraftsFromHistory(payload.history);
      }
    } catch {
      // Keep UI fallback state on transient fetch error
    }
  }, [syncDraftsFromHistory]);

  useEffect(() => {
    void loadReleaseState();
  }, [loadReleaseState]);

  const postReleaseAction = async (body: Record<string, unknown>, successMessage: string) => {
    setReleaseBusy(true);
    setReleaseFeedback(null);
    try {
      const bearer = getAdminBearerToken();
      const res = await fetch("/api/admin/releases", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        },
        body: JSON.stringify(body),
      });
      const payload = (await res.json().catch(() => ({}))) as Partial<AdminReleaseStatePayload> & {
        error?: string;
        announcement?: { delivered: number; attempted: number };
      };
      if (payload.history) {
        setReleaseState((prev) => ({
          publishedRelease: payload.publishedRelease ?? prev.publishedRelease,
          history: payload.history ?? prev.history,
          auditLogs: payload.auditLogs ?? prev.auditLogs,
          envApprovedShaConfigured: payload.envApprovedShaConfigured ?? prev.envApprovedShaConfigured,
          envApprovedShaMatchesActive: payload.envApprovedShaMatchesActive ?? prev.envApprovedShaMatchesActive,
          fcmConfigured: payload.fcmConfigured ?? prev.fcmConfigured,
          registeredAndroidDevicesCount: payload.registeredAndroidDevicesCount ?? prev.registeredAndroidDevicesCount,
        }));
        syncDraftsFromHistory(payload.history);
      }
      if (!res.ok) {
        setReleaseFeedback(payload.error || "Release action failed.");
      } else if (payload.announcement) {
        setReleaseFeedback(
          `${successMessage} (${payload.announcement.delivered}/${payload.announcement.attempted} Android devices notified)`,
        );
      } else {
        setReleaseFeedback(successMessage);
      }
    } finally {
      setReleaseBusy(false);
    }
  };

  const handleGrantOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setOverrideMsg(null);
    const bearer = getAdminBearerToken();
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
          <button type="submit" className="px-3 py-2 rounded-lg bg-action hover:bg-action-hover text-on-action font-medium cursor-pointer">
            Grant Override (30d)
          </button>
        </form>
        {overrideMsg && <p className="text-xs text-ink-secondary">{overrideMsg}</p>}
      </div>

      {/* Application Release Management */}
      <div className={cn(CONSOLE_PANEL_LG, "p-6 space-y-5")}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink">Application Release Management (Android)</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Canonical release controls for com.starxflow.mobile synced with /api/mobile/v1/releases/latest, /api/downloads/android, /app, and FCM announcements.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={releaseState.publishedRelease ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>
              {releaseState.publishedRelease?.approvalStatus ?? "withdrawn"}
            </span>
            <span className={releaseState.envApprovedShaMatchesActive ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>
              {releaseState.envApprovedShaMatchesActive ? "SHA-256 Env Synced" : "Env SHA Pending"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-surface border border-divider">
            <div className="text-ink-muted">Published Release</div>
            <div className="font-mono font-semibold text-ink mt-1">
              {releaseState.publishedRelease
                ? `v${releaseState.publishedRelease.version} (build ${releaseState.publishedRelease.versionCode})`
                : "None active (disabled)"}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-surface border border-divider">
            <div className="text-ink-muted">Update Policy</div>
            <div className="font-mono text-ink mt-1">
              {releaseState.publishedRelease
                ? `${releaseState.publishedRelease.updatePolicy} · min build ${releaseState.publishedRelease.minSupportedVersionCode}`
                : "—"}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-surface border border-divider">
            <div className="text-ink-muted">Artifact & Push Fleet</div>
            <div className="font-mono text-ink mt-1">
              {releaseState.publishedRelease ? `${releaseState.publishedRelease.bytes.toLocaleString()} B` : "—"} · {releaseState.registeredAndroidDevicesCount} devices
            </div>
          </div>
          <div className="p-3 rounded-lg bg-surface border border-divider">
            <div className="text-ink-muted">Active SHA-256</div>
            <div className="font-mono text-[11px] text-ink truncate mt-1" title={releaseState.publishedRelease?.sha256}>
              {releaseState.publishedRelease?.sha256 || "—"}
            </div>
          </div>
        </div>

        {releaseFeedback && (
          <div className="px-3 py-2 rounded-lg bg-surface border border-divider text-xs text-ink-secondary">
            {releaseFeedback}
          </div>
        )}

        {/* Register Signed Release Candidate */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void postReleaseAction(
              {
                action: "register",
                versionName: newVersionName.trim(),
                versionCode: Number(newVersionCode),
                bytes: Number(newBytes),
                sha256: newSha256.trim().toLowerCase(),
                filename: newFilename.trim(),
                updatePolicy: newPolicy,
                minSupportedVersionCode: Number(newMinBuild),
                releaseNotes: newNotes
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean),
              },
              `Registered candidate v${newVersionName} (build ${newVersionCode}).`,
            );
          }}
          className="p-4 rounded-xl bg-surface border border-divider space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-ink">
            <UploadCloud className="w-4 h-4 text-accent" />
            Register Signed Android Release Candidate
          </div>
          <div className="grid grid-cols-1 md:grid-cols-6 gap-2 text-xs">
            <input
              value={newVersionName}
              onChange={(e) => setNewVersionName(e.target.value)}
              placeholder="Version (1.0.1)"
              required
              className="px-2.5 py-2 rounded-lg bg-elevated border border-divider text-ink"
            />
            <input
              type="number"
              value={newVersionCode}
              onChange={(e) => setNewVersionCode(e.target.value)}
              placeholder="Build Code"
              required
              className="px-2.5 py-2 rounded-lg bg-elevated border border-divider text-ink"
            />
            <input
              type="number"
              value={newBytes}
              onChange={(e) => setNewBytes(e.target.value)}
              placeholder="APK Bytes"
              required
              className="px-2.5 py-2 rounded-lg bg-elevated border border-divider text-ink"
            />
            <input
              value={newFilename}
              onChange={(e) => setNewFilename(e.target.value)}
              placeholder="StarX-Flow-1.0.1.apk"
              required
              className="px-2.5 py-2 rounded-lg bg-elevated border border-divider text-ink"
            />
            <select
              value={newPolicy}
              onChange={(e) => setNewPolicy(e.target.value as ReleaseUpdatePolicy)}
              className="px-2.5 py-2 rounded-lg bg-elevated border border-divider text-ink"
            >
              <option value="optional">optional</option>
              <option value="mandatory">mandatory</option>
            </select>
            <input
              type="number"
              value={newMinBuild}
              onChange={(e) => setNewMinBuild(e.target.value)}
              placeholder="Min Build"
              required
              className="px-2.5 py-2 rounded-lg bg-elevated border border-divider text-ink"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
            <input
              value={newSha256}
              onChange={(e) => setNewSha256(e.target.value)}
              placeholder="Verified 64-char SHA-256 hex digest"
              required
              className="px-2.5 py-2 rounded-lg bg-elevated border border-divider text-ink font-mono md:col-span-2"
            />
            <button
              type="submit"
              disabled={releaseBusy}
              className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold disabled:opacity-50"
            >
              Stage Candidate
            </button>
          </div>
          <textarea
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            rows={2}
            placeholder="One release note per line"
            className="w-full px-2.5 py-2 rounded-lg bg-elevated border border-divider text-xs text-ink"
          />
        </form>

        {/* Release History & Controls */}
        <div className="space-y-3">
          <div className="text-xs font-semibold text-ink">Release History & Lifecycle Controls</div>
          {releaseState.history.map((rel) => {
            const draftNotes = notesDrafts[rel.versionCode] ?? rel.releaseNotes.join("\n");
            const draftPolicy = policyDrafts[rel.versionCode] ?? rel.updatePolicy;
            const draftMinBuild = minBuildDrafts[rel.versionCode] ?? String(rel.minSupportedVersionCode);
            return (
              <div key={rel.versionCode} className="p-4 rounded-xl bg-surface border border-divider space-y-3 text-xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="font-mono font-semibold text-ink">
                      v{rel.version} (build {rel.versionCode}) · {rel.filename} ({rel.bytes.toLocaleString()} bytes)
                    </div>
                    <div className="font-mono text-[11px] text-ink-muted break-all">SHA-256: {rel.sha256}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={rel.approvalStatus === "approved" ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>
                      {rel.approvalStatus}
                    </span>
                    {rel.isActive && <span className={CONSOLE_BADGE_LIVE}>Active Public</span>}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                  <select
                    value={draftPolicy}
                    onChange={(e) =>
                      setPolicyDrafts((p) => ({ ...p, [rel.versionCode]: e.target.value as ReleaseUpdatePolicy }))
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-elevated border border-divider text-ink"
                  >
                    <option value="optional">optional update</option>
                    <option value="mandatory">mandatory update</option>
                  </select>
                  <input
                    type="number"
                    value={draftMinBuild}
                    onChange={(e) => setMinBuildDrafts((p) => ({ ...p, [rel.versionCode]: e.target.value }))}
                    placeholder="Min supported build"
                    className="px-2.5 py-1.5 rounded-lg bg-elevated border border-divider text-ink"
                  />
                  <button
                    type="button"
                    disabled={releaseBusy}
                    onClick={() =>
                      void postReleaseAction(
                        {
                          action: "update_metadata",
                          versionCode: rel.versionCode,
                          updatePolicy: draftPolicy,
                          minSupportedVersionCode: Number(draftMinBuild),
                          releaseNotes: draftNotes
                            .split("\n")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        },
                        `Saved policy and notes for build ${rel.versionCode}.`,
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-elevated hover:bg-surface border border-divider font-medium text-ink disabled:opacity-50"
                  >
                    Save Policy & Notes
                  </button>
                  <div className="flex flex-wrap gap-1.5">
                    {!rel.isActive && (
                      <button
                        type="button"
                        disabled={releaseBusy}
                        onClick={() =>
                          void postReleaseAction(
                            {
                              action: "approve_publish",
                              versionCode: rel.versionCode,
                              updatePolicy: draftPolicy,
                              minSupportedVersionCode: Number(draftMinBuild),
                            },
                            `Approved & published v${rel.version} (build ${rel.versionCode}).`,
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold disabled:opacity-50"
                      >
                        Approve & Publish
                      </button>
                    )}
                    {rel.approvalStatus !== "withdrawn" && (
                      <button
                        type="button"
                        disabled={releaseBusy}
                        onClick={() =>
                          void postReleaseAction(
                            { action: "withdraw", versionCode: rel.versionCode, reason: "Withdrawn by administrator" },
                            `Withdrew build ${rel.versionCode}.`,
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-rose-700/80 hover:bg-rose-600 text-white font-semibold disabled:opacity-50"
                      >
                        Withdraw
                      </button>
                    )}
                    {rel.approvalStatus === "approved" && (
                      <button
                        type="button"
                        disabled={releaseBusy || !releaseState.fcmConfigured}
                        onClick={() =>
                          void postReleaseAction(
                            { action: "announce_fcm", versionCode: rel.versionCode },
                            `Dispatched Firebase app_update notice for v${rel.version}`,
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-elevated border border-divider text-ink hover:border-emerald-500/60 disabled:opacity-50"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        Announce FCM
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  value={draftNotes}
                  onChange={(e) => setNotesDrafts((p) => ({ ...p, [rel.versionCode]: e.target.value }))}
                  rows={2}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-elevated border border-divider text-ink"
                />
              </div>
            );
          })}
        </div>

        {/* Audit Logs */}
        {releaseState.auditLogs.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-divider">
            <div className="text-xs font-semibold text-ink">Release Audit Trail</div>
            <div className="space-y-1 max-h-40 overflow-y-auto text-[11px] font-mono text-ink-muted">
              {releaseState.auditLogs.map((log) => (
                <div key={log.id} className="flex justify-between gap-3 py-1 border-b border-divider/40">
                  <span className="text-ink-secondary">{log.action}: {log.summary}</span>
                  <span>{log.createdAt.slice(0, 19).replace("T", " ")}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

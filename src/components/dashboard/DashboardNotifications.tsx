"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, AlertTriangle, Info, ArrowRight, X } from "lucide-react";
import { useDashboardStore } from "../../store/dashboardStore";
import { crmFetch } from "../../lib/crm/crmApi";
import type { SmartChecklistState } from "../../lib/onboarding/smartChecklistService";
import type { KnowledgeCompletenessReport } from "../../lib/industries/types";
import { CONSOLE_PANEL } from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

export function DashboardNotifications() {
  const setActiveSection = useDashboardStore((s) => s.setActiveSection);

  const [checklist, setChecklist] = useState<SmartChecklistState | null>(null);
  const [completeness, setCompleteness] = useState<KnowledgeCompletenessReport | null>(null);
  const [openGapsCount, setOpenGapsCount] = useState(0);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [kbDismissed, setKbDismissed] = useState(false);
  const [gapsDismissed, setGapsDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      crmFetch<{ success: boolean; checklist?: SmartChecklistState }>("/api/onboarding/checklist", { cache: "no-store" }),
      crmFetch<{ success: boolean; completeness?: KnowledgeCompletenessReport }>("/api/industries/intelligence", { cache: "no-store" }),
      crmFetch<{ success: boolean; openCount?: number }>("/api/knowledge/gaps?status=open", { cache: "no-store" }),
    ])
      .then(([chk, intel, gap]) => {
        if (!active) return;
        if (chk.ok && chk.data?.checklist) setChecklist(chk.data.checklist);
        if (intel.ok && intel.data?.completeness) setCompleteness(intel.data.completeness);
        if (gap.ok && typeof gap.data?.openCount === "number") setOpenGapsCount(gap.data.openCount);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const showOnboarding = Boolean(
    checklist && !checklist.checklistDismissed && !checklist.isAllDone && !onboardingDismissed
  );
  const showKnowledgeCard = Boolean(completeness && !kbDismissed);
  const showGapCard = openGapsCount > 0 && !gapsDismissed;

  const percent = checklist?.progressPercent ?? 0;
  const completedCount = checklist?.completedCount ?? 0;
  const totalCount = checklist?.totalSteps ?? 0;
  const activeCount = 1 + (showOnboarding ? 1 : 0) + (showKnowledgeCard ? 1 : 0) + (showGapCard ? 1 : 0);

  const gridClass =
    activeCount >= 4
      ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
      : activeCount === 3
        ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"
        : activeCount === 2
          ? "grid-cols-1 sm:grid-cols-2"
          : "grid-cols-1";

  return (
    <div className={cn("flex flex-nowrap overflow-x-auto snap-x snap-mandatory gap-3 pb-1 scrollbar-none sm:grid select-none tabular-nums", gridClass)}>
      {/* Security & credentials */}
      <div className={cn(CONSOLE_PANEL, "min-w-[245px] max-w-[82vw] shrink-0 snap-start sm:min-w-0 sm:max-w-none p-3.5 sm:p-4 flex flex-col justify-between min-h-[96px] sm:min-h-[104px]")}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-selected flex-shrink-0" strokeWidth={1.65} />
            <h2 className="text-xs font-medium text-ink truncate">Workspace isolation</h2>
          </div>
          <span className="w-1.5 h-1.5 rounded-full bg-selected flex-shrink-0" aria-hidden="true" />
        </div>

        <p className="text-xs text-ink-secondary my-2 line-clamp-1">
          Tenant row security and channel guards active
        </p>

        <div className="flex items-center justify-between pt-2 border-t border-divider text-xs">
          <span className="text-selected">Protected</span>
          <button
            type="button"
            onClick={() => setActiveSection("settings")}
            className="inline-flex items-center gap-1 text-ink hover:text-selected transition-colors cursor-pointer font-medium"
          >
            <span>Settings</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Derived Smart Setup Progress */}
      {showOnboarding && checklist && (
        <div className={cn(CONSOLE_PANEL, "min-w-[245px] max-w-[82vw] shrink-0 snap-start sm:min-w-0 sm:max-w-none p-3.5 sm:p-4 flex flex-col justify-between min-h-[96px] sm:min-h-[104px]")}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-300 flex-shrink-0" strokeWidth={1.65} />
              <h2 className="text-xs font-medium text-ink truncate">
                Workspace setup ({percent}%)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setOnboardingDismissed(true)}
              className="text-ink-muted hover:text-ink p-0.5 rounded transition-colors cursor-pointer"
              aria-label="Hide setup summary card"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-xs text-ink-secondary my-2 line-clamp-1">
            {completedCount} of {totalCount} steps verified
          </p>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-divider">
            <div className="h-1 flex-1 max-w-[96px] rounded-full bg-surface overflow-hidden">
              <div
                style={{ width: `${Math.max(percent, 6)}%` }}
                className="h-full rounded-full bg-amber-300"
              />
            </div>
            <button
              type="button"
              onClick={() => setActiveSection((checklist.steps.find((s) => s.status === "pending")?.targetSection as any) || "settings")}
              className="inline-flex items-center gap-1 text-xs text-amber-300 hover:underline cursor-pointer font-medium"
            >
              <span>Continue</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Real Knowledge Foundation Status */}
      {showKnowledgeCard && completeness && (
        <div className={cn(CONSOLE_PANEL, "min-w-[245px] max-w-[82vw] shrink-0 snap-start sm:min-w-0 sm:max-w-none p-3.5 sm:p-4 flex flex-col justify-between min-h-[96px] sm:min-h-[104px]")}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Info className="w-4 h-4 text-sky-300 flex-shrink-0" strokeWidth={1.65} />
              <h2 className="text-xs font-medium text-ink truncate">Knowledge foundation</h2>
            </div>
            <button
              type="button"
              onClick={() => setKbDismissed(true)}
              className="text-ink-muted hover:text-ink p-0.5 rounded transition-colors cursor-pointer"
              aria-label="Dismiss knowledge foundation card"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-xs text-ink-secondary my-2 line-clamp-1">
            {completeness.status.knowledgeDocsCount} KB doc(s) · {completeness.industryLabel}
          </p>

          <div className="flex items-center justify-between pt-2 border-t border-divider text-xs">
            <span className="text-sky-300">
              {completeness.completedChecks}/{completeness.totalChecks} checks ready
            </span>
            <button
              type="button"
              onClick={() => setActiveSection("knowledge")}
              className="inline-flex items-center gap-1 text-ink hover:text-selected transition-colors cursor-pointer font-medium"
            >
              <span>Manage KB</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Real Unanswered Knowledge Gaps Alert */}
      {showGapCard && (
        <div className={cn(CONSOLE_PANEL, "min-w-[245px] max-w-[82vw] shrink-0 snap-start sm:min-w-0 sm:max-w-none p-3.5 sm:p-4 flex flex-col justify-between min-h-[96px] sm:min-h-[104px]")}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-300 flex-shrink-0" strokeWidth={1.65} />
              <h2 className="text-xs font-medium text-ink truncate">Detected knowledge gaps</h2>
            </div>
            <button
              type="button"
              onClick={() => setGapsDismissed(true)}
              className="text-ink-muted hover:text-ink p-0.5 rounded transition-colors cursor-pointer"
              aria-label="Dismiss knowledge gap alert"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-xs text-ink-secondary my-2 line-clamp-1">
            {openGapsCount} customer question topic{openGapsCount === 1 ? "" : "s"} need verified facts
          </p>

          <div className="flex items-center justify-between pt-2 border-t border-divider text-xs">
            <span className="text-amber-300">{openGapsCount} open</span>
            <button
              type="button"
              onClick={() => setActiveSection("knowledge")}
              className="inline-flex items-center gap-1 text-ink hover:text-selected transition-colors cursor-pointer font-medium"
            >
              <span>Resolve</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

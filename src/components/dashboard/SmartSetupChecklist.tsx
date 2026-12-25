"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  SkipForward,
  Sparkles,
  X,
} from "lucide-react";
import { crmFetch } from "../../lib/crm/crmApi";
import { useDashboardStore, type DashboardSection } from "../../store/dashboardStore";
import type { SmartChecklistState, SmartChecklistStep } from "../../lib/onboarding/smartChecklistService";
import {
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_WARN,
  CONSOLE_BTN_GHOST,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_PANEL,
  CONSOLE_SECTION_TITLE,
  CONSOLE_SUBCARD,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

export function SmartSetupChecklist() {
  const router = useRouter();
  const setActiveSection = useDashboardStore((s) => s.setActiveSection);
  const [checklist, setChecklist] = useState<SmartChecklistState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyStepId, setBusyStepId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(true);

  const reqGenRef = React.useRef(0);
  const abortRef = React.useRef<AbortController | null>(null);

  const loadChecklist = React.useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const myGen = ++reqGenRef.current;

    const res = await crmFetch<{ success: boolean; checklist?: SmartChecklistState }>(
      "/api/onboarding/checklist",
      { cache: "no-store", signal: controller.signal }
    );
    if (myGen !== reqGenRef.current || controller.signal.aborted) return;
    if (res.ok && res.data?.checklist) {
      setChecklist(res.data.checklist);
    } else {
      setChecklist(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadChecklist();
    const onWorkspaceChanged = () => {
      setChecklist(null);
      setLoading(true);
      void loadChecklist();
    };
    window.addEventListener("starx:workspace-changed", onWorkspaceChanged);
    return () => {
      abortRef.current?.abort();
      window.removeEventListener("starx:workspace-changed", onWorkspaceChanged);
    };
  }, [loadChecklist]);

  const handleAction = async (
    action: "skip_step" | "unskip_step" | "dismiss_checklist" | "reopen_checklist",
    stepId?: string
  ) => {
    setBusyStepId(stepId || action);
    setActionError(null);
    const res = await crmFetch<{ success: boolean; checklist?: SmartChecklistState }>(
      "/api/onboarding/checklist",
      {
        method: "PATCH",
        body: JSON.stringify({ action, ...(stepId ? { stepId } : {}) }),
      }
    );
    if (res.ok && res.data?.checklist) {
      setChecklist(res.data.checklist);
    } else {
      setActionError(res.error || "Could not update checklist. Please try again.");
    }
    setBusyStepId(null);
  };

  const handleNavigate = (step: SmartChecklistStep) => {
    if (step.targetSection) {
      setActiveSection(step.targetSection as DashboardSection);
    } else if (step.targetRoute) {
      router.push(step.targetRoute);
    }
  };

  if (loading || !checklist || checklist.checklistDismissed) return null;

  return (
    <div className={cn(CONSOLE_PANEL, "space-y-4 select-none tabular-nums")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="w-4 h-4 text-action-hover shrink-0" />
            <h2 className={CONSOLE_SECTION_TITLE}>Smart setup checklist</h2>
            <span className={CONSOLE_BADGE_LIVE}>{checklist.industryLabel}</span>
            <span className={CONSOLE_BADGE_MUTED}>
              {checklist.completedCount}/{checklist.totalSteps} completed
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            Adaptive checklist derived from your live workspace configuration ({checklist.progressPercent}% ready). You can skip optional steps or dismiss anytime and reopen from Settings.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className={cn(CONSOLE_BTN_GHOST, "min-w-[36px] min-h-[36px] sm:min-w-8 sm:min-h-8 inline-flex items-center justify-center p-0")}
            aria-label={expanded ? "Collapse checklist" : "Expand checklist"}
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => void handleAction("dismiss_checklist")}
            disabled={busyStepId !== null}
            className={cn(CONSOLE_BTN_GHOST, "min-w-[36px] min-h-[36px] sm:min-w-8 sm:min-h-8 inline-flex items-center justify-center p-0")}
            title="Dismiss checklist (reopen anytime in Settings)"
            aria-label="Dismiss checklist"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="h-1.5 w-full rounded-full bg-surface overflow-hidden">
        <div
          style={{ width: `${Math.max(4, checklist.progressPercent)}%` }}
          className="h-full rounded-full bg-action-hover transition-all duration-300"
        />
      </div>

      {actionError && (
        <div role="alert" className={cn(CONSOLE_SUBCARD, "p-2.5 text-xs text-state-error-ink")}>
          {actionError}
        </div>
      )}

      {expanded && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {checklist.steps.map((step) => {
            const isDone = step.status === "completed";
            const isSkipped = step.status === "skipped";
            return (
              <div
                key={step.id}
                className={cn(
                  CONSOLE_SUBCARD,
                  "p-3.5 flex flex-col justify-between gap-2.5",
                  isDone && "border-selected/30 bg-selected/[0.04]"
                )}
              >
                <div className="flex items-start gap-2.5">
                  {isDone ? (
                    <CheckCircle2 className="w-4 h-4 text-selected shrink-0 mt-0.5" />
                  ) : isSkipped ? (
                    <SkipForward className="w-4 h-4 text-ink-muted shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-4 h-4 text-state-warning-ink shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={cn("text-xs font-medium", isDone ? "text-ink" : "text-ink")}>
                        {step.title}
                      </span>
                      {step.optional && <span className={CONSOLE_BADGE_MUTED}>Optional</span>}
                      {isSkipped && <span className={CONSOLE_BADGE_WARN}>Skipped</span>}
                    </div>
                    <p className="text-[11px] text-ink-muted leading-snug">{step.description}</p>
                    {step.externalNote && (
                      <p className="text-[10px] text-state-warning-ink/90 leading-snug">{step.externalNote}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/60">
                  {isSkipped ? (
                    <button
                      type="button"
                      disabled={busyStepId !== null}
                      onClick={() => void handleAction("unskip_step", step.id)}
                      className="inline-flex items-center min-h-[32px] px-1 -ml-1 text-[11px] text-ink-secondary hover:text-ink underline cursor-pointer"
                    >
                      Restore step
                    </button>
                  ) : !isDone ? (
                    <button
                      type="button"
                      disabled={busyStepId !== null}
                      onClick={() => void handleAction("skip_step", step.id)}
                      className="inline-flex items-center min-h-[32px] px-1 -ml-1 text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                    >
                      Skip for now
                    </button>
                  ) : (
                    <span className="text-[11px] text-selected font-medium">Verified complete</span>
                  )}

                  <button
                    type="button"
                    onClick={() => handleNavigate(step)}
                    className={cn(CONSOLE_BTN_SECONDARY, "min-h-[36px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 text-[11px]")}
                  >
                    <span>{step.ctaLabel}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

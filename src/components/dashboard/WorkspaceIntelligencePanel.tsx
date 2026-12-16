"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, ShieldAlert, Sparkles, X } from "lucide-react";
import { crmFetch } from "../../lib/crm/crmApi";
import {
  CONSOLE_BADGE_INFO,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_WARN,
  CONSOLE_BTN_GHOST,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_PANEL,
  CONSOLE_SECTION_TITLE,
  CONSOLE_SUBCARD,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

interface SxieOverviewPayload {
  success: boolean;
  insights?: Array<{
    id: string;
    category: string;
    severity: string;
    title: string;
    suggestedAction: string;
    requiresApproval: boolean;
  }>;
  learningProposals?: Array<{
    id: string;
    title: string;
    proposalType: string;
    evaluationScore: number;
  }>;
  pendingApprovals?: Array<{
    id: string;
    planId?: string | null;
    actionName: string;
    riskTier: string;
  }>;
  providerHealth?: {
    gemini?: { healthy: boolean; model: string };
    nvidia?: { healthy: boolean; model: string };
  };
}

export function WorkspaceIntelligencePanel() {
  const [data, setData] = useState<SxieOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await crmFetch<SxieOverviewPayload>("/api/sxie/overview", { cache: "no-store" });
    setLoading(false);
    if (res.ok && res.data?.success) {
      setData(res.data);
    } else {
      setError(res.error || "Intelligence overview is currently unavailable.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleInsight = async (id: string, status: "resolved" | "dismissed") => {
    setBusyId(id);
    const res = await crmFetch(`/api/sxie/insights/${id}`, {
      method: "POST",
      body: JSON.stringify({ status }),
    });
    setBusyId(null);
    if (res.ok) void load();
  };

  const handleProposal = async (id: string, decision: "approved" | "rejected") => {
    setBusyId(id);
    const res = await crmFetch(`/api/sxie/learning/${id}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision }),
    });
    setBusyId(null);
    if (res.ok) void load();
  };

  const handleApproval = async (planId: string, actionId: string, op: "approve_action" | "reject_action") => {
    setBusyId(actionId);
    const res = await crmFetch(`/api/sxie/plans/${planId}`, {
      method: "POST",
      body: JSON.stringify({ operation: op, actionId }),
    });
    setBusyId(null);
    if (res.ok) void load();
  };

  const insights = data?.insights ?? [];
  const proposals = data?.learningProposals ?? [];
  const approvals = data?.pendingApprovals ?? [];
  const geminiHealthy = data?.providerHealth?.gemini?.healthy ?? true;
  const nvidiaHealthy = data?.providerHealth?.nvidia?.healthy ?? true;

  return (
    <section className={cn(CONSOLE_PANEL, "p-4 space-y-4")} aria-label="Workspace Intelligence Center">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-accent" />
          <h2 className={CONSOLE_SECTION_TITLE}>Intelligence Engine & Governance</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={geminiHealthy ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_WARN}>
            Gemini: {geminiHealthy ? "Ready" : "Degraded"}
          </span>
          <span className={nvidiaHealthy ? CONSOLE_BADGE_INFO : CONSOLE_BADGE_WARN}>
            NVIDIA: {nvidiaHealthy ? "Ready" : "Degraded"}
          </span>
        </div>
      </div>

      {loading && (
        <p className="text-xs text-ink-muted">Loading workspace intelligence signals...</p>
      )}
      {!loading && error && (
        <div className={cn(CONSOLE_SUBCARD, "p-3 flex items-center gap-2 text-xs text-ink-muted")}>
          <AlertCircle className="w-4 h-4 text-state-warning-ink shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && insights.length === 0 && proposals.length === 0 && approvals.length === 0 && (
        <div className={cn(CONSOLE_SUBCARD, "p-3 flex items-center gap-2 text-xs text-ink-muted")}>
          <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />
          <span>No open anomalies, unreviewed learning drafts, or blocked high-risk actions in this workspace.</span>
        </div>
      )}

      {!loading && !error && insights.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-ink-secondary">Proactive Insights ({insights.length})</p>
          {insights.slice(0, 4).map((ins) => (
            <div
              key={ins.id}
              className={cn(CONSOLE_SUBCARD, "p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2")}
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className={ins.severity === "high" ? CONSOLE_BADGE_WARN : CONSOLE_BADGE_MUTED}>
                    {ins.category}
                  </span>
                  <span className="text-xs font-medium text-ink-primary">{ins.title}</span>
                </div>
                <p className="text-xs text-ink-muted">{ins.suggestedAction}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyId === ins.id}
                  onClick={() => handleInsight(ins.id, "resolved")}
                  className={CONSOLE_BTN_SECONDARY}
                >
                  Resolve
                </button>
                <button
                  type="button"
                  disabled={busyId === ins.id}
                  onClick={() => handleInsight(ins.id, "dismissed")}
                  className={CONSOLE_BTN_GHOST}
                  aria-label="Dismiss insight"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && !error && proposals.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-ink-secondary">Reviewable Learning Proposals ({proposals.length})</p>
          {proposals.slice(0, 3).map((prop) => (
            <div
              key={prop.id}
              className={cn(CONSOLE_SUBCARD, "p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2")}
            >
              <div className="space-y-0.5">
                <span className="text-xs font-medium text-ink-primary">{prop.title}</span>
                <p className="text-xs text-ink-muted">
                  Type: {prop.proposalType} · Eval confidence: {Math.round(prop.evaluationScore * 100)}%
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyId === prop.id}
                  onClick={() => handleProposal(prop.id, "approved")}
                  className={CONSOLE_BTN_PRIMARY}
                >
                  Approve & Publish
                </button>
                <button
                  type="button"
                  disabled={busyId === prop.id}
                  onClick={() => handleProposal(prop.id, "rejected")}
                  className={CONSOLE_BTN_GHOST}
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && !error && approvals.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-state-warning-ink" />
            <p className="text-xs font-medium text-ink-secondary">Pending Action Approvals ({approvals.length})</p>
          </div>
          {approvals.slice(0, 3).map((act) => (
            <div
              key={act.id}
              className={cn(CONSOLE_SUBCARD, "p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2")}
            >
              <span className="text-xs text-ink-primary">
                {act.actionName} ({act.riskTier})
              </span>
              {act.planId && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === act.id}
                    onClick={() => handleApproval(act.planId!, act.id, "approve_action")}
                    className={CONSOLE_BTN_PRIMARY}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === act.id}
                    onClick={() => handleApproval(act.planId!, act.id, "reject_action")}
                    className={CONSOLE_BTN_GHOST}
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

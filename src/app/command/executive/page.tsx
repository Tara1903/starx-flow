"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, Send, RefreshCw, FileText, PauseOctagon, ArrowRight } from "lucide-react";
import {
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_WARN,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_INPUT,
  CONSOLE_PANEL,
} from "@/lib/consoleSurface";
import { cn } from "@/lib/utils";
import { commandFetch } from "@/components/command/CommandContext";
import { CommandError, CommandPageHeader } from "@/components/command/CommandStates";

interface EpistemicBrief {
  facts: string[];
  estimates: string[];
  inferences: string[];
  missing: string[];
  recommendedActions: Array<{ label: string; actionClass: string; route: string }>;
}

interface ExecPayload {
  autonomyPaused: boolean;
  reportTypes: string[];
  reports: Array<{ id: string; report_type: string; title: string; created_at: string }>;
  liveBrief: EpistemicBrief;
}

export default function ExecutiveIntelligencePage() {
  const [data, setData] = useState<ExecPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<{ text: string; intentClass: string; aiLive: boolean } | null>(null);
  const [reportType, setReportType] = useState("daily_ops_brief");
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const r = await commandFetch<ExecPayload>("/api/command/executive");
    if (!r.ok) setErr(r.error?.message || "Failed to load Executive Intelligence.");
    else setData(r.data || null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    setAsking(true);
    setErr(null);
    setAnswer(null);
    const r = await commandFetch<{ answer: string; intentClass: string; aiLive: boolean }>("/api/command/executive", {
      method: "POST",
      body: JSON.stringify({ action: "ask", prompt }),
    });
    setAsking(false);
    if (!r.ok) setErr(r.error?.message || "Executive query rejected.");
    else if (r.data) {
      setAnswer({ text: r.data.answer, intentClass: r.data.intentClass, aiLive: r.data.aiLive });
    }
  };

  const handleGenerateReport = async () => {
    setFeedback(null);
    const r = await commandFetch<{ report: { title: string }; persisted: boolean }>("/api/command/executive", {
      method: "POST",
      body: JSON.stringify({ action: "generate_report", reportType }),
    });
    if (!r.ok) setErr(r.error?.message || "Report generation failed.");
    else {
      setFeedback(`Generated "${r.data?.report.title}"${r.data?.persisted ? " (persisted)." : " (ephemeral — migration pending)."}`);
      void load();
    }
  };

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 12 · StarX Executive Intelligence"
        title="Governed Executive Co-Pilot & Epistemic Briefings"
        description="Read-only cross-division telemetry formatter strictly separating Facts, Estimates, Inferences, and Missing data. Enforces Class A/B/C/D allowlist, anti-self-approval, and internal non-billed AI lane."
        freshness="realtime"
        actions={
          <button type="button" onClick={() => void load()} className={CONSOLE_BTN_SECONDARY}>
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
          </button>
        }
      />

      {err && <CommandError message={err} />}
      {feedback && <div className="rounded-xl border border-action-hover/35 bg-surface px-4 py-2 text-xs text-selected">{feedback}</div>}

      {data && (
        <>
          <div className={cn(CONSOLE_PANEL, "flex flex-wrap items-center justify-between gap-3 text-xs")}>
            <div className="flex items-center gap-2">
              <PauseOctagon className="w-4 h-4 text-ink-muted" />
              <span className="font-medium text-ink">Autonomy Safety Gate:</span>
              <span className={data.autonomyPaused ? CONSOLE_BADGE_WARN : CONSOLE_BADGE_LIVE}>
                {data.autonomyPaused ? "PAUSED (Read-only)" : "Operational (Class D Blocked)"}
              </span>
            </div>
            <span className={CONSOLE_BADGE_MUTED}>Internal Non-Billed Lane</span>
          </div>

          <div className={CONSOLE_PANEL}>
            <h2 className="text-sm font-medium text-ink mb-3 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-selected" /> Ask Executive Intelligence
            </h2>
            <form onSubmit={handleAsk} className="flex flex-wrap gap-2">
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Summarize current workspace count, active paid plans, and open incidents..."
                className={cn(CONSOLE_INPUT, "flex-1 min-w-[240px] px-3 py-2 text-xs")}
                required
              />
              <button type="submit" disabled={asking} className={CONSOLE_BTN_PRIMARY}>
                <Send className="w-3.5 h-3.5" /> {asking ? "Analyzing..." : "Brief me"}
              </button>
            </form>
            {answer && (
              <div className="mt-3 rounded-lg border border-divider bg-surface p-3.5 text-xs space-y-2">
                <div className="flex items-center gap-2">
                  <span className={CONSOLE_BADGE_MUTED}>{answer.intentClass}</span>
                  <span className={answer.aiLive ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_WARN}>
                    {answer.aiLive ? "Live AI Synthesis" : "Deterministic Fallback"}
                  </span>
                </div>
                <p className="text-ink whitespace-pre-wrap leading-relaxed">{answer.text}</p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className={CONSOLE_PANEL}>
              <h3 className="font-semibold text-selected mb-2">Verified Facts</h3>
              <ul className="space-y-1.5 text-ink-secondary list-disc pl-4">
                {data.liveBrief.facts.map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            </div>
            <div className={CONSOLE_PANEL}>
              <h3 className="font-semibold text-ink mb-2">Estimates & Inferences</h3>
              <ul className="space-y-1.5 text-ink-secondary list-disc pl-4">
                {data.liveBrief.estimates.map((e, i) => <li key={`e-${i}`}>{e}</li>)}
                {data.liveBrief.inferences.map((inf, i) => <li key={`i-${i}`}>{inf}</li>)}
              </ul>
            </div>
            <div className={CONSOLE_PANEL}>
              <h3 className="font-semibold text-ink-muted mb-2">Missing / Unavailable Data</h3>
              <ul className="space-y-1.5 text-ink-muted list-disc pl-4">
                {data.liveBrief.missing.map((m, i) => <li key={i}>{m}</li>)}
              </ul>
            </div>
            <div className={CONSOLE_PANEL}>
              <h3 className="font-semibold text-ink mb-2">Recommended Next Inspections</h3>
              <div className="space-y-2">
                {data.liveBrief.recommendedActions.map((act, i) => (
                  <Link key={i} href={act.route} className="flex items-center justify-between rounded-lg border border-divider bg-surface px-3 py-2 hover:bg-raised transition-colors">
                    <span className="text-ink font-medium">{act.label}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-ink-muted" />
                  </Link>
                ))}
              </div>
            </div>
          </div>

          <div className={CONSOLE_PANEL}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <h2 className="text-sm font-medium text-ink flex items-center gap-2"><FileText className="w-4 h-4 text-selected" /> Executive Briefings (8 Types)</h2>
              <div className="flex gap-2">
                <select value={reportType} onChange={(e) => setReportType(e.target.value)} className={cn(CONSOLE_INPUT, "px-3 py-1.5 text-xs")}>
                  {data.reportTypes.map((rt) => (
                    <option key={rt} value={rt}>{rt.replace(/_/g, " ")}</option>
                  ))}
                </select>
                <button type="button" onClick={() => void handleGenerateReport()} className={CONSOLE_BTN_PRIMARY}>Generate</button>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              {data.reports.map((rep) => (
                <div key={rep.id} className="rounded-lg border border-divider bg-surface px-3 py-2 flex items-center justify-between">
                  <span className="font-medium text-ink">{rep.title}</span>
                  <span className="text-ink-muted">{rep.created_at.slice(0, 10)}</span>
                </div>
              ))}
              {data.reports.length === 0 && <p className="text-ink-muted text-center py-4">No persisted briefings yet.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Cpu, Activity, RefreshCw, Play, Zap, Layers } from "lucide-react";
import {
  CONSOLE_BADGE_DANGER,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_WARN,
  CONSOLE_BTN_DANGER,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_INPUT,
  CONSOLE_PANEL,
} from "@/lib/consoleSurface";
import { cn } from "@/lib/utils";
import { commandFetch, useCommandSession } from "@/components/command/CommandContext";
import { CommandError, CommandPageHeader, CommandUnavailable } from "@/components/command/CommandStates";

interface AiInfo {
  activeModels: { gemini: string; nvidia: string };
  nvidiaDefault: string;
  nvidiaInactive: string;
  nvidiaCapabilities: Record<string, boolean>;
  geminiDefault: string;
  configuredProviders: { nvidia: boolean; gemini: boolean };
  billingPolicy: string;
  recentUsage: Array<{ id: string; model: string; provider: string; total_tokens: number; created_at: string }>;
}

interface FleetJob {
  id: string;
  worker_type: string;
  status: string;
  attempts: number;
  max_attempts: number;
  tokens_used: number | null;
  last_error: string | null;
  created_at: string;
}

interface SxieInfo {
  runtime: { defaultEngine: string; rustFallbackAvailable: boolean; version: string };
  knowledgeFactsCount: number | null;
  recentExecutions: Array<{ id: string; action_name: string; status: string; risk_level: string; created_at: string }>;
}

export default function IntelligenceControlPage() {
  const session = useCommandSession();
  const [tab, setTab] = useState<"models" | "fleet" | "sxie">("models");
  const [ai, setAi] = useState<AiInfo | null>(null);
  const [fleet, setFleet] = useState<{ jobs: FleetJob[]; statusCounts: Record<string, number>; unavailable: boolean } | null>(null);
  const [sxie, setSxie] = useState<SxieInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const [evalPrompt, setEvalPrompt] = useState("Reply with one word: Ready");
  const [evalProvider, setEvalProvider] = useState<"nvidia" | "gemini">("nvidia");
  const [evalOutput, setEvalOutput] = useState("");
  const [evalMeta, setEvalMeta] = useState<string | null>(null);
  const [evalRunning, setEvalRunning] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    if (tab === "models") {
      const r = await commandFetch<AiInfo>("/api/command/ai");
      if (!r.ok) setErr(r.error?.message || "Failed to load AI telemetry.");
      else setAi(r.data || null);
    } else if (tab === "fleet") {
      const r = await commandFetch<{ jobs: FleetJob[]; statusCounts: Record<string, number>; unavailable: boolean }>("/api/command/fleet");
      if (!r.ok) setErr(r.error?.message || "Failed to load Fleet jobs.");
      else setFleet(r.data || null);
    } else {
      const r = await commandFetch<SxieInfo>("/api/command/sxie");
      if (!r.ok) setErr(r.error?.message || "Failed to load SXIE runtime metadata.");
      else setSxie(r.data || null);
    }
    setLoading(false);
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const runStreamEval = async () => {
    setEvalRunning(true);
    setEvalOutput("");
    setEvalMeta(null);
    setErr(null);
    try {
      const res = await fetch("/api/command/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: evalPrompt, provider: evalProvider, stream: true }),
      });
      if (!res.ok || !res.body) {
        setErr(`Eval request failed (HTTP ${res.status}).`);
        setEvalRunning(false);
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buf = "";
      let text = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          try {
            const payload = JSON.parse(line.slice(5).trim()) as { delta?: string; done?: boolean; provider?: string; model?: string; streamingMode?: string; usage?: { totalTokens?: number }; error?: string };
            if (payload.delta) {
              text += payload.delta;
              setEvalOutput(text);
            }
            if (payload.done) {
              setEvalMeta(
                `Mode: ${payload.streamingMode || "sse"} · Provider: ${payload.provider || evalProvider} · Model: ${payload.model || "—"} · Tokens: ${payload.usage?.totalTokens ?? "—"} (non-billed)`
              );
              if (payload.error) setErr(payload.error);
            }
          } catch {
            // Skip malformed frame
          }
        }
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Streaming eval failed.");
    }
    setEvalRunning(false);
  };

  const handleFleetAction = async (action: "retry" | "cancel", jobId: string) => {
    const r = await commandFetch("/api/command/fleet", {
      method: "POST",
      body: JSON.stringify({ action, jobId }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "fleet.cancel", () => void handleFleetAction(action, jobId));
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Fleet action failed.");
    else void load();
  };

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 02 · Intelligence Control"
        title="AI Gateway, SSE Streaming & Fleet Operations"
        description="Live NVIDIA & Gemini routing metadata, genuine provider-backed SSE evaluation lane (non-billed), durable AI Fleet job controls, and SXIE runtime visibility."
        freshness="realtime"
        actions={
          <button type="button" onClick={() => void load()} className={CONSOLE_BTN_SECONDARY}>
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
          </button>
        }
      />

      <div className="flex flex-wrap gap-1.5 border-b border-divider pb-3">
        {[
          { id: "models" as const, label: "Models & SSE Eval", icon: Cpu },
          { id: "fleet" as const, label: "AI Fleet Queue", icon: Activity },
          { id: "sxie" as const, label: "SXIE Runtime", icon: Layers },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border cursor-pointer",
                tab === t.id ? "bg-raised text-ink border-action-hover/40" : "text-ink-muted border-transparent hover:text-ink"
              )}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {err && <CommandError message={err} />}

      {tab === "models" && ai && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className={CONSOLE_PANEL}>
              <div className="flex items-center justify-between">
                <p className="font-semibold text-ink">NVIDIA (Primary)</p>
                <span className={ai.configuredProviders.nvidia ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_DANGER}>
                  {ai.configuredProviders.nvidia ? "Configured" : "Unset"}
                </span>
              </div>
              <p className="font-mono text-selected mt-2">{ai.activeModels.nvidia}</p>
              <p className="text-[11px] text-ink-muted mt-1">Inactive model: {ai.nvidiaInactive}</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {Object.entries(ai.nvidiaCapabilities).map(([cap, ok]) => (
                  <span key={cap} className={ok ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>
                    {cap}: {ok ? "yes" : "no"}
                  </span>
                ))}
              </div>
            </div>
            <div className={CONSOLE_PANEL}>
              <div className="flex items-center justify-between">
                <p className="font-semibold text-ink">Google Gemini (Fallback)</p>
                <span className={ai.configuredProviders.gemini ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_DANGER}>
                  {ai.configuredProviders.gemini ? "Configured" : "Unset"}
                </span>
              </div>
              <p className="font-mono text-selected mt-2">{ai.activeModels.gemini}</p>
              <p className="text-[11px] text-ink-muted mt-1">Customer billing policy: {ai.billingPolicy}</p>
            </div>
          </div>

          <div className={CONSOLE_PANEL}>
            <h2 className="text-sm font-medium text-ink mb-3 flex items-center gap-2">
              <Zap className="w-4 h-4 text-selected" /> Live SSE Streaming Diagnostic (Non-Billed)
            </h2>
            <div className="flex flex-col sm:flex-row gap-2">
              <select value={evalProvider} onChange={(e) => setEvalProvider(e.target.value as "nvidia" | "gemini")} className={cn(CONSOLE_INPUT, "px-3 py-2 text-xs")}>
                <option value="nvidia">NVIDIA</option>
                <option value="gemini">Gemini</option>
              </select>
              <input value={evalPrompt} onChange={(e) => setEvalPrompt(e.target.value)} className={cn(CONSOLE_INPUT, "flex-1 px-3 py-2 text-xs")} />
              <button type="button" disabled={evalRunning} onClick={() => void runStreamEval()} className={CONSOLE_BTN_PRIMARY}>
                <Play className="w-3.5 h-3.5" /> {evalRunning ? "Streaming..." : "Run SSE Eval"}
              </button>
            </div>
            {(evalOutput || evalMeta) && (
              <div className="mt-3 rounded-lg border border-divider bg-surface p-3 text-xs space-y-1">
                {evalOutput && <p className="text-ink whitespace-pre-wrap">{evalOutput}</p>}
                {evalMeta && <p className="text-[11px] text-ink-muted font-mono">{evalMeta}</p>}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "fleet" && fleet && (
        fleet.unavailable ? (
          <CommandUnavailable title="AI Fleet table unavailable" reason="ai_fleet_jobs table could not be queried in the current environment." />
        ) : (
          <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
            <div className="flex flex-wrap gap-2 mb-3 text-xs">
              {Object.entries(fleet.statusCounts).map(([st, count]) => (
                <span key={st} className={CONSOLE_BADGE_MUTED}>{st}: {count}</span>
              ))}
            </div>
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-divider text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Worker</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Attempts</th>
                  <th className="py-2 pr-3">Tokens</th>
                  <th className="py-2 pr-3">Error</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {fleet.jobs.map((j) => (
                  <tr key={j.id}>
                    <td className="py-2 pr-3 font-medium text-ink">{j.worker_type}</td>
                    <td className="py-2 pr-3"><span className={j.status === "completed" ? CONSOLE_BADGE_LIVE : j.status === "failed" ? CONSOLE_BADGE_DANGER : CONSOLE_BADGE_WARN}>{j.status}</span></td>
                    <td className="py-2 pr-3">{j.attempts}/{j.max_attempts}</td>
                    <td className="py-2 pr-3">{j.tokens_used ?? "—"}</td>
                    <td className="py-2 pr-3 text-ink-muted truncate max-w-[200px]">{j.last_error || "—"}</td>
                    <td className="py-2 flex gap-1.5">
                      {j.status === "failed" && (
                        <button type="button" onClick={() => void handleFleetAction("retry", j.id)} className={CONSOLE_BTN_SECONDARY}>Retry</button>
                      )}
                      {(j.status === "queued" || j.status === "running") && (
                        <button type="button" onClick={() => void handleFleetAction("cancel", j.id)} className={CONSOLE_BTN_DANGER}>Cancel</button>
                      )}
                    </td>
                  </tr>
                ))}
                {!loading && fleet.jobs.length === 0 && (
                  <tr><td colSpan={6} className="py-8 text-center text-ink-muted">No Fleet jobs recorded.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === "sxie" && sxie && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className={CONSOLE_PANEL}>
              <p className="text-ink-muted">Default Engine</p>
              <p className="text-base font-semibold text-ink mt-1 font-mono">{sxie.runtime.defaultEngine}</p>
            </div>
            <div className={CONSOLE_PANEL}>
              <p className="text-ink-muted">Version</p>
              <p className="text-base font-semibold text-selected mt-1">{sxie.runtime.version}</p>
            </div>
            <div className={CONSOLE_PANEL}>
              <p className="text-ink-muted">Indexed Knowledge Facts</p>
              <p className="text-base font-semibold text-ink mt-1 tabular-nums">{sxie.knowledgeFactsCount ?? "Unavailable"}</p>
            </div>
          </div>
          <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
            <h2 className="text-sm font-medium text-ink mb-3">Recent SXIE Action Executions</h2>
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-divider text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Risk</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {sxie.recentExecutions.map((ex) => (
                  <tr key={ex.id}>
                    <td className="py-2 pr-3 font-mono text-ink">{ex.action_name}</td>
                    <td className="py-2 pr-3">{ex.risk_level}</td>
                    <td className="py-2 pr-3"><span className={CONSOLE_BADGE_MUTED}>{ex.status}</span></td>
                    <td className="py-2 text-ink-muted">{ex.created_at.slice(0, 19).replace("T", " ")}</td>
                  </tr>
                ))}
                {!loading && sxie.recentExecutions.length === 0 && (
                  <tr><td colSpan={4} className="py-8 text-center text-ink-muted">No recent SXIE action executions.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

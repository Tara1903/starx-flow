"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Cpu, Activity, RefreshCw, Play, Zap, Layers, FileCode2, RotateCcw, Rocket, CheckCircle2 } from "lucide-react";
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

interface PromptDef {
  id: string;
  prompt_key: string;
  title: string;
  category: string;
  runtime_consumer: string;
  active_version_number: number | null;
}

interface PromptVer {
  id: string;
  definition_id: string;
  version_number: number;
  template_text: string;
  variables_schema: string[];
  change_note: string | null;
  status: string;
}

interface PromptEval {
  id: string;
  definition_id: string;
  version_number: number;
  eval_mode: string;
  cases_total: number;
  cases_passed: number;
  created_at: string;
}

export default function IntelligenceControlPage() {
  const session = useCommandSession();
  const [tab, setTab] = useState<"models" | "prompts" | "fleet" | "sxie">("models");
  const [ai, setAi] = useState<AiInfo | null>(null);
  const [fleet, setFleet] = useState<{ jobs: FleetJob[]; statusCounts: Record<string, number>; unavailable: boolean } | null>(null);
  const [sxie, setSxie] = useState<SxieInfo | null>(null);
  const [prompts, setPrompts] = useState<{ definitions: PromptDef[]; versions: PromptVer[]; evaluations: PromptEval[]; unavailable: boolean } | null>(null);
  const [selectedDefId, setSelectedDefId] = useState("");
  const [draftText, setDraftText] = useState("");
  const [draftVars, setDraftVars] = useState("");
  const [draftNote, setDraftNote] = useState("");
  const [promptMsg, setPromptMsg] = useState<string | null>(null);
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
    } else if (tab === "prompts") {
      const r = await commandFetch<{ definitions: PromptDef[]; versions: PromptVer[]; evaluations: PromptEval[]; unavailable: boolean }>("/api/command/prompts");
      if (!r.ok) setErr(r.error?.message || "Failed to load prompt registry.");
      else if (r.data) {
        setPrompts(r.data);
        if (!selectedDefId && r.data.definitions?.[0]) {
          const d = r.data.definitions[0];
          setSelectedDefId(d.id);
          const activeVer = r.data.versions.find((v) => v.definition_id === d.id && v.version_number === d.active_version_number);
          if (activeVer) {
            setDraftText(activeVer.template_text);
            setDraftVars((activeVer.variables_schema || []).join(", "));
          }
        }
      }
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
  }, [tab, selectedDefId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreatePromptDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromptMsg(null);
    setErr(null);
    const variablesSchema = draftVars.split(",").map((v) => v.trim()).filter(Boolean);
    const r = await commandFetch<{ version: { version_number: number } }>("/api/command/prompts", {
      method: "POST",
      body: JSON.stringify({ action: "create_draft", definitionId: selectedDefId, templateText: draftText, variablesSchema, changeNote: draftNote }),
    });
    if (!r.ok) setErr(r.error?.message || "Draft validation failed.");
    else {
      setDraftNote("");
      setPromptMsg(`Validated draft v${r.data?.version.version_number} saved cleanly.`);
      void load();
    }
  };

  const handleEvalPrompt = async (definitionId: string, versionNumber: number) => {
    setPromptMsg(null);
    const r = await commandFetch<{ evaluation: { cases_passed: number; cases_total: number } }>("/api/command/prompts", {
      method: "POST",
      body: JSON.stringify({ action: "evaluate", definitionId, versionNumber }),
    });
    if (!r.ok) setErr(r.error?.message || "Evaluation failed.");
    else {
      setPromptMsg(`Deterministic safety eval v${versionNumber}: ${r.data?.evaluation.cases_passed}/${r.data?.evaluation.cases_total} passed.`);
      void load();
    }
  };

  const handlePublishPrompt = async (definitionId: string, versionNumber: number, mode: "publish" | "restore") => {
    setPromptMsg(null);
    const r = await commandFetch<{ promptKey: string; activeVersionNumber: number }>("/api/command/prompts", {
      method: "POST",
      body: JSON.stringify({ action: mode, definitionId, versionNumber }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "intelligence.prompt.publish", () => void handlePublishPrompt(definitionId, versionNumber, mode));
      return;
    }
    if (!r.ok) setErr(r.error?.message || `Prompt ${mode} failed.`);
    else {
      setPromptMsg(`Prompt ${r.data?.promptKey} active version set to v${r.data?.activeVersionNumber} (runtime cache invalidated).`);
      void load();
    }
  };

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

  const activeDefVersions = prompts?.versions.filter((v) => v.definition_id === selectedDefId) || [];
  const activeDef = prompts?.definitions.find((d) => d.id === selectedDefId);

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 02 · Intelligence Control"
        title="AI Gateway, Prompt Registry, SSE Streaming & Fleet Ops"
        description="Live NVIDIA & Gemini routing metadata, full versioned Prompt Registry with deterministic evaluation, genuine provider-backed SSE evaluation lane (non-billed), durable AI Fleet controls, and SXIE runtime visibility."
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
          { id: "prompts" as const, label: "Prompt Registry", icon: FileCode2 },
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
      {promptMsg && (
        <div className="rounded-xl border border-action-hover/35 bg-surface px-4 py-2 text-xs text-selected flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {promptMsg}
        </div>
      )}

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

      {tab === "prompts" && prompts && (
        prompts.unavailable ? (
          <CommandUnavailable title="Prompt Registry pending migration" reason="Apply migration 20261220090000_starx_command_v2_prompts_and_scheduling.sql to activate versioned prompts & evaluations." />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
            <div className={cn(CONSOLE_PANEL, "space-y-2")}>
              <h2 className="text-sm font-semibold text-ink mb-2">Prompt Catalog</h2>
              {prompts.definitions.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setSelectedDefId(d.id);
                    const ver = prompts.versions.find((v) => v.definition_id === d.id && v.version_number === d.active_version_number);
                    if (ver) {
                      setDraftText(ver.template_text);
                      setDraftVars((ver.variables_schema || []).join(", "));
                    }
                  }}
                  className={cn(
                    "w-full text-left rounded-lg border p-2.5 transition-colors cursor-pointer",
                    selectedDefId === d.id ? "bg-selected-surface border-selected/35" : "bg-surface border-divider hover:bg-raised"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-ink truncate">{d.prompt_key}</span>
                    <span className={CONSOLE_BADGE_LIVE}>v{d.active_version_number ?? 0}</span>
                  </div>
                  <p className="text-[11px] text-ink-secondary mt-0.5">{d.title}</p>
                  <p className="text-[10px] font-mono text-ink-muted mt-0.5 truncate">{d.runtime_consumer}</p>
                </button>
              ))}
            </div>

            <div className={cn(CONSOLE_PANEL, "lg:col-span-2 space-y-4")}>
              <h2 className="text-sm font-semibold text-ink">Draft &amp; Validate · {activeDef?.prompt_key || "Select a prompt"}</h2>
              <form onSubmit={handleCreatePromptDraft} className="space-y-2.5">
                <textarea
                  rows={4}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  className={cn(CONSOLE_INPUT, "w-full p-2.5 text-xs font-mono")}
                  placeholder="Instruction template using {{variables}}..."
                  required
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={draftVars} onChange={(e) => setDraftVars(e.target.value)} placeholder="Allowed variables (comma-separated)" className={cn(CONSOLE_INPUT, "px-3 py-1.5 text-xs font-mono")} />
                  <input value={draftNote} onChange={(e) => setDraftNote(e.target.value)} placeholder="Change description..." className={cn(CONSOLE_INPUT, "px-3 py-1.5 text-xs")} />
                </div>
                <button type="submit" disabled={!selectedDefId} className={CONSOLE_BTN_PRIMARY}>Save validated draft</button>
              </form>

              <div className="space-y-2 pt-3 border-t border-divider">
                <h3 className="text-xs font-semibold text-ink">Version History</h3>
                {activeDefVersions.map((v) => {
                  const isActive = activeDef?.active_version_number === v.version_number;
                  return (
                    <div key={v.id} className="rounded-lg border border-divider bg-surface p-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-ink">v{v.version_number}</span>
                        <span className="ml-2 text-ink-muted">{v.change_note || "—"}</span>
                        <span className={cn("ml-2", isActive ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED)}>{isActive ? "active" : v.status}</span>
                      </div>
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => void handleEvalPrompt(v.definition_id, v.version_number)} className={CONSOLE_BTN_SECONDARY}>
                          <Play className="w-3 h-3" /> Eval
                        </button>
                        {!isActive && (
                          <button type="button" onClick={() => void handlePublishPrompt(v.definition_id, v.version_number, v.status === "archived" ? "restore" : "publish")} className={CONSOLE_BTN_PRIMARY}>
                            {v.status === "archived" ? <RotateCcw className="w-3 h-3" /> : <Rocket className="w-3 h-3" />}
                            {v.status === "archived" ? "Restore" : "Publish"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )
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

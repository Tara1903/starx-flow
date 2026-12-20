"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Sliders, Flag, RefreshCw, Plus, CheckCircle2, ArrowRight, RotateCcw } from "lucide-react";
import {
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_INPUT,
  CONSOLE_PANEL,
} from "@/lib/consoleSurface";
import { cn } from "@/lib/utils";
import { commandFetch, useCommandSession } from "@/components/command/CommandContext";
import { CommandError, CommandPageHeader, CommandUnavailable } from "@/components/command/CommandStates";

const STAGES = [
  "draft",
  "validated",
  "pending_approval",
  "approved",
  "scheduled",
  "active",
  "degraded",
  "rolled_back",
  "archived",
] as const;

const NEXT_STAGE_MAP: Record<string, string[]> = {
  draft: ["validated"],
  validated: ["pending_approval"],
  pending_approval: ["approved"],
  approved: ["scheduled", "active"],
  scheduled: ["active", "rolled_back"],
  active: ["rolled_back", "archived"],
  degraded: ["rolled_back", "active"],
  rolled_back: ["draft"],
  archived: ["draft"],
};

interface ConfigRow {
  id: string;
  config_key: string;
  scope: string;
  scope_ref: string;
  value_json: unknown;
  lifecycle_stage: string;
  version: number;
}

interface FlagRow {
  id: string;
  flag_key: string;
  description: string | null;
  enabled: boolean;
  rollout_percent: number;
  version: number;
}

interface DistRow {
  id: string;
  entry_id: string;
  version_number: number;
  stage: string;
  consumer_name: string;
  status: string;
  created_at: string;
}

export default function PlatformConfigDivisionPage() {
  const session = useCommandSession();
  const [configs, setConfigs] = useState<ConfigRow[]>([]);
  const [configsUnavailable, setConfigsUnavailable] = useState(false);
  const [flags, setFlags] = useState<FlagRow[]>([]);
  const [flagsUnavailable, setFlagsUnavailable] = useState(false);
  const [distributions, setDistributions] = useState<DistRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [configKey, setConfigKey] = useState("");
  const [configVal, setConfigVal] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const r = await commandFetch<{
      configs: ConfigRow[];
      configsUnavailable: boolean;
      flags: FlagRow[];
      flagsUnavailable: boolean;
      distributions: DistRow[];
    }>("/api/command/config");
    if (!r.ok) setErr(r.error?.message || "Failed to load configuration.");
    else if (r.data) {
      setConfigs(r.data.configs || []);
      setConfigsUnavailable(Boolean(r.data.configsUnavailable));
      setFlags(r.data.flags || []);
      setFlagsUnavailable(Boolean(r.data.flagsUnavailable));
      setDistributions(r.data.distributions || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleFlag = async (flag: FlagRow) => {
    const r = await commandFetch("/api/command/config", {
      method: "POST",
      body: JSON.stringify({
        action: "toggle_flag",
        id: flag.id,
        enabled: !flag.enabled,
        expectedVersion: flag.version,
      }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "flags.configure", () => void handleToggleFlag(flag));
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Flag update failed.");
    else {
      setFeedback(`Flag ${flag.flag_key} ${!flag.enabled ? "enabled" : "disabled"} (v${flag.version + 1}) & runtime cache invalidated.`);
      void load();
    }
  };

  const handleUpsertConfig = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const r = await commandFetch("/api/command/config", {
      method: "POST",
      body: JSON.stringify({ action: "upsert_config", configKey, scope: "global", valueJson: { value: configVal } }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "config.configure", () => void handleUpsertConfig());
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Config save failed.");
    else {
      setConfigKey("");
      setConfigVal("");
      setFeedback("Draft config created — advance it through the persisted 9-stage lifecycle below.");
      void load();
    }
  };

  const handleTransition = async (cfg: ConfigRow, targetStage: string) => {
    const r = await commandFetch("/api/command/config", {
      method: "POST",
      body: JSON.stringify({
        action: "transition_stage",
        id: cfg.id,
        targetStage,
        expectedVersion: cfg.version,
      }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "config.configure", () => void handleTransition(cfg, targetStage));
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Stage transition rejected.");
    else {
      setFeedback(`${cfg.config_key} transitioned ${cfg.lifecycle_stage} → ${targetStage} (v${cfg.version + 1}). Distribution receipt recorded.`);
      void load();
    }
  };

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 10 · Platform Config & Automation"
        title="Feature Flags & 9-Stage Configuration Lifecycle"
        description="Optimistic-concurrency feature flags and persisted 9-stage configuration workflow with runtime consumer cache invalidation and distribution acknowledgements."
        freshness="realtime"
        actions={
          <button type="button" onClick={() => void load()} className={CONSOLE_BTN_SECONDARY}>
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
          </button>
        }
      />

      {err && <CommandError message={err} />}
      {feedback && (
        <div className="rounded-xl border border-action-hover/35 bg-surface px-4 py-2 text-xs text-selected flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {feedback}
        </div>
      )}

      {flagsUnavailable ? (
        <CommandUnavailable title="Feature flags pending migration" reason="Apply migration 20261220070000_starx_command_v2_config_flags.sql to activate feature flags." />
      ) : (
        <div className={CONSOLE_PANEL}>
          <h2 className="text-sm font-medium text-ink mb-3 flex items-center gap-2"><Flag className="w-4 h-4 text-selected" /> Feature Flags</h2>
          <div className="space-y-2 text-xs">
            {flags.map((flag) => (
              <div key={flag.id} className="rounded-lg border border-divider bg-surface px-3 py-2.5 flex items-center justify-between gap-3">
                <div>
                  <span className="font-mono font-medium text-ink">{flag.flag_key}</span>
                  <span className="ml-2 text-ink-muted">v{flag.version}</span>
                  {flag.description && <p className="text-[11px] text-ink-muted mt-0.5">{flag.description}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleFlag(flag)}
                  className={flag.enabled ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}
                >
                  {flag.enabled ? "Enabled" : "Disabled"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {configsUnavailable ? (
        <CommandUnavailable title="Config registry pending migration" reason="Apply migrations 20261220070000 and 20261220090000 to persist versioned configuration and distribution receipts." />
      ) : (
        <div className={CONSOLE_PANEL}>
          <h2 className="text-sm font-medium text-ink mb-3 flex items-center gap-2"><Sliders className="w-4 h-4 text-selected" /> 9-Stage Configuration Registry</h2>
          <form onSubmit={handleUpsertConfig} className="flex flex-wrap gap-2 mb-4">
            <input value={configKey} onChange={(e) => setConfigKey(e.target.value)} placeholder="ai.routing.primary" className={cn(CONSOLE_INPUT, "flex-1 min-w-[180px] px-3 py-1.5 text-xs font-mono")} required />
            <input value={configVal} onChange={(e) => setConfigVal(e.target.value)} placeholder="nvidia" className={cn(CONSOLE_INPUT, "flex-1 min-w-[180px] px-3 py-1.5 text-xs")} required />
            <button type="submit" className={CONSOLE_BTN_PRIMARY}><Plus className="w-3.5 h-3.5" /> Create draft</button>
          </form>

          <div className="space-y-4 text-xs">
            {configs.map((c) => {
              const stageIdx = STAGES.indexOf(c.lifecycle_stage as (typeof STAGES)[number]);
              const nextActions = NEXT_STAGE_MAP[c.lifecycle_stage] || [];
              return (
                <div key={c.id} className="rounded-lg border border-divider bg-surface p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold text-ink">{c.config_key}</span>
                      <span className="ml-2 text-ink-muted">[{c.scope}:{c.scope_ref}] · v{c.version}</span>
                      <p className="font-mono text-[11px] text-ink-secondary mt-0.5">{JSON.stringify(c.value_json)}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {nextActions.map((target) => (
                        <button key={target} type="button" onClick={() => void handleTransition(c, target)} className={target === "rolled_back" ? CONSOLE_BTN_SECONDARY : CONSOLE_BTN_PRIMARY}>
                          {target === "rolled_back" ? <RotateCcw className="w-3 h-3" /> : <ArrowRight className="w-3 h-3" />}
                          {target.replace(/_/g, " ")}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1" aria-label={`Lifecycle stage for ${c.config_key}`}>
                    {STAGES.map((st, idx) => (
                      <span
                        key={st}
                        className={cn(
                          "px-2 py-0.5 rounded text-[10px] font-mono border",
                          st === c.lifecycle_stage
                            ? "bg-selected-surface border-selected/40 text-selected font-semibold"
                            : idx < stageIdx
                            ? "bg-canvas-alt border-divider text-ink-secondary"
                            : "bg-transparent border-divider/60 text-ink-muted"
                        )}
                      >
                        {idx + 1}.{st.replace(/_/g, " ")}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
            {configs.length === 0 && <p className="text-ink-muted text-center py-4">No overrides stored yet (code defaults active).</p>}
          </div>
        </div>
      )}

      {distributions.length > 0 && (
        <div className={CONSOLE_PANEL}>
          <h2 className="text-sm font-medium text-ink mb-3">Runtime Consumer Distribution Receipts</h2>
          <div className="space-y-1.5 text-xs tabular-nums">
            {distributions.slice(0, 8).map((d) => (
              <div key={d.id} className="flex items-center justify-between border-b border-divider/60 py-1.5 last:border-0">
                <span className="font-mono text-ink-secondary">v{d.version_number} · {d.stage} → {d.consumer_name}</span>
                <span className={d.status === "acknowledged" ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>{d.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

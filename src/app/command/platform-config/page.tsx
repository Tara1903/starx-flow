"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Sliders, Flag, RefreshCw, Plus } from "lucide-react";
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

export default function PlatformConfigDivisionPage() {
  const session = useCommandSession();
  const [configs, setConfigs] = useState<ConfigRow[]>([]);
  const [configsUnavailable, setConfigsUnavailable] = useState(false);
  const [flags, setFlags] = useState<FlagRow[]>([]);
  const [flagsUnavailable, setFlagsUnavailable] = useState(false);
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
    }>("/api/command/config");
    if (!r.ok) setErr(r.error?.message || "Failed to load configuration.");
    else if (r.data) {
      setConfigs(r.data.configs || []);
      setConfigsUnavailable(Boolean(r.data.configsUnavailable));
      setFlags(r.data.flags || []);
      setFlagsUnavailable(Boolean(r.data.flagsUnavailable));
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
      setFeedback(`Flag ${flag.flag_key} ${!flag.enabled ? "enabled" : "disabled"} (v${flag.version + 1}).`);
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
      setFeedback("Configuration entry saved and versioned.");
      void load();
    }
  };

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 10 · Platform Config & Automation"
        title="Feature Flags & Versioned Runtime Configuration"
        description="Optimistic-concurrency feature flags (including legacy /admin redirect and Executive AI emergency pause) plus 9-stage lifecycle configuration entries."
        freshness="realtime"
        actions={
          <button type="button" onClick={() => void load()} className={CONSOLE_BTN_SECONDARY}>
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
          </button>
        }
      />

      {err && <CommandError message={err} />}
      {feedback && <div className="rounded-xl border border-action-hover/35 bg-surface px-4 py-2 text-xs text-selected">{feedback}</div>}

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
        <CommandUnavailable title="Config registry pending migration" reason="Apply migration 20261220070000_starx_command_v2_config_flags.sql to persist versioned configuration." />
      ) : (
        <div className={CONSOLE_PANEL}>
          <h2 className="text-sm font-medium text-ink mb-3 flex items-center gap-2"><Sliders className="w-4 h-4 text-selected" /> Versioned Config Entries</h2>
          <form onSubmit={handleUpsertConfig} className="flex flex-wrap gap-2 mb-4">
            <input value={configKey} onChange={(e) => setConfigKey(e.target.value)} placeholder="ai.routing.primary" className={cn(CONSOLE_INPUT, "flex-1 min-w-[180px] px-3 py-1.5 text-xs font-mono")} required />
            <input value={configVal} onChange={(e) => setConfigVal(e.target.value)} placeholder="nvidia" className={cn(CONSOLE_INPUT, "flex-1 min-w-[180px] px-3 py-1.5 text-xs")} required />
            <button type="submit" className={CONSOLE_BTN_PRIMARY}><Plus className="w-3.5 h-3.5" /> Save entry</button>
          </form>
          <div className="space-y-2 text-xs">
            {configs.map((c) => (
              <div key={c.id} className="rounded-lg border border-divider bg-surface px-3 py-2 flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-medium text-ink">{c.config_key}</span>
                  <span className="ml-2 text-ink-muted">[{c.scope}:{c.scope_ref}] · v{c.version}</span>
                </div>
                <span className="font-mono text-[11px] text-ink-secondary truncate max-w-[260px]">{JSON.stringify(c.value_json)}</span>
              </div>
            ))}
            {configs.length === 0 && <p className="text-ink-muted text-center py-4">No overrides stored yet (code defaults active).</p>}
          </div>
        </div>
      )}
    </div>
  );
}

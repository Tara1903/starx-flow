"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Server, AlertTriangle, RefreshCw, Plus, CheckCircle2, Smartphone } from "lucide-react";
import {
  CONSOLE_BADGE_DANGER,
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
import { CommandError, CommandPageHeader, CommandUnavailable } from "@/components/command/CommandStates";

interface InfraPayload {
  runtime: {
    nodeVersion: string;
    environment: string;
    commitSha: string | null;
    pqcRuntimeSupported: boolean;
    hybridAuthMode: string;
  };
  androidRelease: { versionName: string; versionCode: number; updatePolicy: string };
  infrastructure: {
    items: Array<{ key: string; name: string; category: string; status: string; badgeLabel: string; detail: string }>;
  } | null;
  incidents: Array<{ id: string; title: string; subsystem: string; severity: string; status: string; detected_at: string }>;
  incidentsUnavailable: boolean;
  recentJobs: Array<{ id: string; job_type: string; status: string; updated_at: string }>;
  jobsUnavailable: boolean;
}

export default function InfrastructureDivisionPage() {
  const [data, setData] = useState<InfraPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [subsystem, setSubsystem] = useState("api");
  const [severity, setSeverity] = useState("sev3");
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const r = await commandFetch<InfraPayload>("/api/command/infrastructure");
    if (!r.ok) setErr(r.error?.message || "Failed to load infrastructure telemetry.");
    else setData(r.data || null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleOpenIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const r = await commandFetch("/api/command/incidents", {
      method: "POST",
      body: JSON.stringify({ title, subsystem, severity }),
    });
    if (!r.ok) setErr(r.error?.message || "Could not create incident.");
    else {
      setTitle("");
      setFeedback("Incident opened and logged to timeline.");
      void load();
    }
  };

  const handleResolve = async (id: string) => {
    const r = await commandFetch("/api/command/incidents", {
      method: "PATCH",
      body: JSON.stringify({ id, status: "resolved", note: "Resolved via Command Infrastructure" }),
    });
    if (!r.ok) setErr(r.error?.message || "Could not resolve incident.");
    else void load();
  };

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 08 · Infrastructure & Reliability"
        title="Runtime, PQC Posture, Releases & Incidents"
        description="Live Node/PQC runtime readiness, Android APK release channel metadata, background scheduler queue, and operational incident management."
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs tabular-nums">
            <div className={CONSOLE_PANEL}>
              <p className="text-ink-muted flex items-center gap-1.5"><Server className="w-3.5 h-3.5" /> Runtime</p>
              <p className="text-base font-semibold text-ink mt-1 font-mono">{data.runtime.nodeVersion}</p>
              <p className="text-[11px] text-ink-muted mt-0.5">{data.runtime.environment} · {data.runtime.commitSha || "local"}</p>
            </div>
            <div className={CONSOLE_PANEL}>
              <p className="text-ink-muted">PQC Hybrid Auth</p>
              <p className="text-base font-semibold text-selected mt-1">{data.runtime.hybridAuthMode}</p>
              <p className="text-[11px] text-ink-muted mt-0.5">Native runtime: {data.runtime.pqcRuntimeSupported ? "Yes" : "Unavailable"}</p>
            </div>
            <div className={CONSOLE_PANEL}>
              <p className="text-ink-muted flex items-center gap-1.5"><Smartphone className="w-3.5 h-3.5" /> Android Release</p>
              <p className="text-base font-semibold text-ink mt-1">v{data.androidRelease.versionName} (#{data.androidRelease.versionCode})</p>
              <p className="text-[11px] text-ink-muted mt-0.5">Policy: {data.androidRelease.updatePolicy}</p>
            </div>
            <div className={CONSOLE_PANEL}>
              <p className="text-ink-muted flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> Open Incidents</p>
              <p className="text-base font-semibold text-ink mt-1">{data.incidents.filter((i) => i.status !== "resolved").length}</p>
              <p className="text-[11px] text-ink-muted mt-0.5">{data.incidents.length} total recorded</p>
            </div>
          </div>

          {data.infrastructure && (
            <div className={CONSOLE_PANEL}>
              <h2 className="text-sm font-medium text-ink mb-3">Platform Infrastructure Checks</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {data.infrastructure.items.map((item) => (
                  <div key={item.key} className="rounded-lg border border-divider bg-surface p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-ink truncate">{item.name}</span>
                      <span className={item.status === "verified" ? CONSOLE_BADGE_LIVE : item.status === "pending_external_approval" ? CONSOLE_BADGE_WARN : CONSOLE_BADGE_MUTED}>
                        {item.badgeLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted line-clamp-2">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.incidentsUnavailable ? (
            <CommandUnavailable title="Incident tables pending migration" reason="Apply migration 20261220050000_starx_command_v2_infra_dev.sql to enable incident tracking." />
          ) : (
            <div className={CONSOLE_PANEL}>
              <h2 className="text-sm font-medium text-ink mb-3">Incident Tracker</h2>
              <form onSubmit={handleOpenIncident} className="flex flex-wrap gap-2 mb-4">
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Incident title..." className={cn(CONSOLE_INPUT, "flex-1 min-w-[200px] px-3 py-1.5 text-xs")} required />
                <input value={subsystem} onChange={(e) => setSubsystem(e.target.value)} className={cn(CONSOLE_INPUT, "w-28 px-3 py-1.5 text-xs")} />
                <select value={severity} onChange={(e) => setSeverity(e.target.value)} className={cn(CONSOLE_INPUT, "px-3 py-1.5 text-xs")}>
                  <option value="sev1">SEV-1</option>
                  <option value="sev2">SEV-2</option>
                  <option value="sev3">SEV-3</option>
                  <option value="sev4">SEV-4</option>
                </select>
                <button type="submit" className={CONSOLE_BTN_PRIMARY}><Plus className="w-3.5 h-3.5" /> Open</button>
              </form>
              <div className="space-y-2 text-xs">
                {data.incidents.map((inc) => (
                  <div key={inc.id} className="rounded-lg border border-divider bg-surface px-3 py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <span className={inc.severity === "sev1" || inc.severity === "sev2" ? CONSOLE_BADGE_DANGER : CONSOLE_BADGE_WARN}>{inc.severity.toUpperCase()}</span>
                      <span className="ml-2 font-medium text-ink">{inc.title}</span>
                      <span className="ml-2 text-ink-muted">({inc.subsystem} · {inc.status})</span>
                    </div>
                    {inc.status !== "resolved" && (
                      <button type="button" onClick={() => void handleResolve(inc.id)} className={CONSOLE_BTN_SECONDARY}>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                      </button>
                    )}
                  </div>
                ))}
                {data.incidents.length === 0 && <p className="text-ink-muted text-center py-4">No incidents recorded.</p>}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

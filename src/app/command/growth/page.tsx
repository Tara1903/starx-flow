"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Megaphone, RefreshCw, Plus, PauseCircle, Unplug } from "lucide-react";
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
import { CommandError, CommandPageHeader, CommandUnavailable } from "@/components/command/CommandStates";

interface GrowthPayload {
  demoLeads: Array<{ id: string; business_name: string; email: string; status: string; created_at: string }>;
  contentItems: Array<{ id: string; title: string; channel: string; status: string; target_date: string | null }>;
  contentUnavailable: boolean;
  outreachPolicy: { starAutonomousOutreachPaused: boolean; note: string };
  externalPublishingAdapters: Array<{ provider: string; label: string; status: string; connected: boolean; note: string }>;
}

export default function GrowthDivisionPage() {
  const [data, setData] = useState<GrowthPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [channel, setChannel] = useState("linkedin");
  const [targetDate, setTargetDate] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const r = await commandFetch<GrowthPayload>("/api/command/growth");
    if (!r.ok) setErr(r.error?.message || "Failed to load growth workspace.");
    else setData(r.data || null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddContent = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await commandFetch("/api/command/growth", {
      method: "POST",
      body: JSON.stringify({ title, channel, targetDate: targetDate || undefined }),
    });
    if (!r.ok) setErr(r.error?.message || "Failed to add content item.");
    else {
      setTitle("");
      setTargetDate("");
      void load();
    }
  };

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 07 · Growth, Sales & Marketing"
        title="Inbound Leads, Editorial Calendar & Channel Status"
        description="Unified inbound demo pipeline, content planning (ADR-016), Star outreach pause governance, and honest external publishing connector status."
        freshness="realtime"
        actions={
          <button type="button" onClick={() => void load()} className={CONSOLE_BTN_SECONDARY}>
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
          </button>
        }
      />

      {err && <CommandError message={err} />}

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className={CONSOLE_PANEL}>
              <div className="flex items-center justify-between">
                <span className="font-medium text-ink flex items-center gap-1.5"><PauseCircle className="w-4 h-4 text-ink-muted" /> Star Outreach Policy</span>
                <span className={CONSOLE_BADGE_WARN}>{data.outreachPolicy.starAutonomousOutreachPaused ? "Paused" : "Active"}</span>
              </div>
              <p className="text-[11px] text-ink-muted mt-2">{data.outreachPolicy.note}</p>
            </div>
            {data.externalPublishingAdapters.map((ad) => (
              <div key={ad.provider} className={CONSOLE_PANEL}>
                <div className="flex items-center justify-between">
                  <span className="font-medium text-ink flex items-center gap-1.5"><Unplug className="w-4 h-4 text-ink-muted" /> {ad.label}</span>
                  <span className={CONSOLE_BADGE_MUTED}>{ad.status}</span>
                </div>
                <p className="text-[11px] text-ink-muted mt-2">{ad.note}</p>
              </div>
            ))}
          </div>

          {data.contentUnavailable ? (
            <CommandUnavailable title="Marketing content planner pending migration" reason="Apply migration 20261220060000_starx_command_v2_website_growth.sql to persist editorial calendar items." />
          ) : (
            <div className={CONSOLE_PANEL}>
              <h2 className="text-sm font-medium text-ink mb-3 flex items-center gap-2"><Megaphone className="w-4 h-4 text-selected" /> Editorial Content Calendar</h2>
              <form onSubmit={handleAddContent} className="flex flex-wrap gap-2 mb-4">
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Campaign or post title..." className={cn(CONSOLE_INPUT, "flex-1 min-w-[200px] px-3 py-1.5 text-xs")} required />
                <select value={channel} onChange={(e) => setChannel(e.target.value)} className={cn(CONSOLE_INPUT, "px-3 py-1.5 text-xs")}>
                  <option value="blog">Blog</option>
                  <option value="linkedin">LinkedIn</option>
                  <option value="x">X</option>
                  <option value="instagram">Instagram</option>
                  <option value="youtube">YouTube</option>
                  <option value="newsletter">Newsletter</option>
                </select>
                <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className={cn(CONSOLE_INPUT, "px-3 py-1.5 text-xs")} />
                <button type="submit" className={CONSOLE_BTN_PRIMARY}><Plus className="w-3.5 h-3.5" /> Add item</button>
              </form>
              <div className="space-y-2 text-xs">
                {data.contentItems.map((it) => (
                  <div key={it.id} className="rounded-lg border border-divider bg-surface px-3 py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-medium text-ink">{it.title}</span>
                      <span className="ml-2 text-ink-muted capitalize">({it.channel})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {it.target_date && <span className="text-[11px] font-mono text-ink-muted">{it.target_date}</span>}
                      <span className={CONSOLE_BADGE_MUTED}>{it.status}</span>
                    </div>
                  </div>
                ))}
                {data.contentItems.length === 0 && <p className="text-ink-muted text-center py-4">No content items planned yet.</p>}
              </div>
            </div>
          )}

          <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
            <h2 className="text-sm font-medium text-ink mb-3">Recent Inbound Demo Requests</h2>
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-divider text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Business</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {data.demoLeads.map((lead) => (
                  <tr key={lead.id}>
                    <td className="py-2 pr-3 font-medium text-ink">{lead.business_name}</td>
                    <td className="py-2 pr-3 text-ink-secondary">{lead.email}</td>
                    <td className="py-2 pr-3"><span className={lead.status === "converted" ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>{lead.status}</span></td>
                    <td className="py-2 text-ink-muted">{lead.created_at.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

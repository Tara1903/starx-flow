"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Globe, RefreshCw, Plus, Rocket, ShieldCheck } from "lucide-react";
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

interface CmsEntry {
  id: string;
  route_path: string;
  slot_key: string;
  slot_type: string;
  draft_payload: Record<string, unknown>;
  status: string;
  current_version: number;
  published_version: number | null;
}

export default function WebsiteContentDivisionPage() {
  const session = useCommandSession();
  const [entries, setEntries] = useState<CmsEntry[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [routePath, setRoutePath] = useState("/pricing");
  const [slotKey, setSlotKey] = useState("hero_announcement");
  const [slotType, setSlotType] = useState("announcement");
  const [slotText, setSlotText] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const r = await commandFetch<{ entries: CmsEntry[]; entriesUnavailable: boolean }>("/api/command/website");
    if (!r.ok) setErr(r.error?.message || "Failed to load CMS entries.");
    else if (r.data) {
      setEntries(r.data.entries || []);
      setUnavailable(Boolean(r.data.entriesUnavailable));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setFeedback(null);
    const r = await commandFetch("/api/command/website", {
      method: "POST",
      body: JSON.stringify({
        action: "save_draft",
        routePath,
        slotKey,
        slotType,
        payload: { text: slotText },
      }),
    });
    if (!r.ok) setErr(r.error?.message || "Failed to save draft.");
    else {
      setSlotText("");
      setFeedback("Typed-slot draft saved (no raw HTML/JS permitted).");
      void load();
    }
  };

  const handlePublish = async (entryId: string) => {
    const r = await commandFetch("/api/command/website", {
      method: "POST",
      body: JSON.stringify({ action: "publish", entryId }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "website.publish", () => void handlePublish(entryId));
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Publish failed.");
    else {
      setFeedback("Slot published and route cache revalidated.");
      void load();
    }
  };

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 04 · Website & Content"
        title="Typed-Slot Overlay CMS & SEO Controls"
        description="Safe, versioned copy/CTA/SEO slot overlays (ADR-012). Compile-time TSX fallbacks and flagship 3D WebGL experiences remain protected; raw HTML/JS injection is rejected server-side."
        freshness="realtime"
        actions={
          <button type="button" onClick={() => void load()} className={CONSOLE_BTN_SECONDARY}>
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
          </button>
        }
      />

      <div className={cn(CONSOLE_PANEL, "flex flex-wrap items-center gap-3 text-xs")}>
        <ShieldCheck className="w-4 h-4 text-selected" />
        <span className="font-medium text-ink">Protected Routes:</span>
        <span className={CONSOLE_BADGE_LIVE}>/ (3D WebGL)</span>
        <span className={CONSOLE_BADGE_LIVE}>/motion-prototype</span>
        <span className={CONSOLE_BADGE_MUTED}>llms.txt enabled</span>
      </div>

      {err && <CommandError message={err} />}
      {feedback && <div className="rounded-xl border border-action-hover/35 bg-surface px-4 py-2 text-xs text-selected">{feedback}</div>}

      {unavailable ? (
        <CommandUnavailable title="Website CMS tables pending migration" reason="Apply migration 20261220060000_starx_command_v2_website_growth.sql to enable typed-slot overlays." />
      ) : (
        <>
          <form onSubmit={handleSaveDraft} className={cn(CONSOLE_PANEL, "grid grid-cols-1 md:grid-cols-5 gap-3 items-end")}>
            <div className="space-y-1">
              <label className="text-[11px] text-ink-muted">Route Path</label>
              <input value={routePath} onChange={(e) => setRoutePath(e.target.value)} className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs font-mono")} required />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-ink-muted">Slot Key</label>
              <input value={slotKey} onChange={(e) => setSlotKey(e.target.value)} className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs font-mono")} required />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-ink-muted">Slot Type</label>
              <select value={slotType} onChange={(e) => setSlotType(e.target.value)} className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs")}>
                <option value="announcement">announcement</option>
                <option value="text">text</option>
                <option value="cta">cta</option>
                <option value="seo_meta">seo_meta</option>
                <option value="faq_item">faq_item</option>
                <option value="legal_notice">legal_notice</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-ink-muted">Plain Text Content</label>
              <input value={slotText} onChange={(e) => setSlotText(e.target.value)} placeholder="Typed overlay copy..." className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs")} required />
            </div>
            <button type="submit" className={CONSOLE_BTN_PRIMARY}><Plus className="w-3.5 h-3.5" /> Save draft</button>
          </form>

          <div className={cn(CONSOLE_PANEL, "overflow-x-auto")}>
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-divider text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Route</th>
                  <th className="py-2 pr-3">Slot</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Version</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 pr-3 font-mono text-ink flex items-center gap-1.5"><Globe className="w-3 h-3 text-ink-muted" /> {entry.route_path}</td>
                    <td className="py-2.5 pr-3 font-mono">{entry.slot_key}</td>
                    <td className="py-2.5 pr-3">{entry.slot_type}</td>
                    <td className="py-2.5 pr-3">v{entry.current_version}{entry.published_version ? ` (live v${entry.published_version})` : ""}</td>
                    <td className="py-2.5 pr-3"><span className={entry.status === "published" ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>{entry.status}</span></td>
                    <td className="py-2.5">
                      <button type="button" onClick={() => void handlePublish(entry.id)} className={CONSOLE_BTN_SECONDARY}>
                        <Rocket className="w-3 h-3" /> Publish
                      </button>
                    </td>
                  </tr>
                ))}
                {!loading && entries.length === 0 && (
                  <tr><td colSpan={6} className="py-8 text-center text-ink-muted">No overlay slots configured yet (compile-time TSX defaults active).</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

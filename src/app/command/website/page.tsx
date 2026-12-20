"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Globe, RefreshCw, Plus, Rocket, ShieldCheck, CalendarClock, Eye, RotateCcw, Play } from "lucide-react";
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
import { commandFetch, useCommandSession } from "@/components/command/CommandContext";
import { CommandError, CommandPageHeader, CommandUnavailable } from "@/components/command/CommandStates";

interface CmsEntry {
  id: string;
  route_path: string;
  slot_key: string;
  slot_type: string;
  draft_payload: Record<string, unknown>;
  published_payload: Record<string, unknown> | null;
  status: string;
  current_version: number;
  published_version: number | null;
}

interface CmsVersion {
  id: string;
  entry_id: string;
  version_number: number;
  payload: Record<string, unknown>;
  change_note: string | null;
  action: string;
  created_at: string;
}

interface CmsSchedule {
  id: string;
  entry_id: string;
  version_number: number;
  publish_at: string;
  expires_at: string | null;
  timezone: string;
  target_audience: Record<string, unknown>;
  status: string;
}

export default function WebsiteContentDivisionPage() {
  const session = useCommandSession();
  const [entries, setEntries] = useState<CmsEntry[]>([]);
  const [versions, setVersions] = useState<CmsVersion[]>([]);
  const [schedules, setSchedules] = useState<CmsSchedule[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [routePath, setRoutePath] = useState("/pricing");
  const [slotKey, setSlotKey] = useState("hero_announcement");
  const [slotType, setSlotType] = useState("announcement");
  const [slotText, setSlotText] = useState("");

  const [scheduleEntryId, setScheduleEntryId] = useState("");
  const [publishAt, setPublishAt] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [targetPlan, setTargetPlan] = useState("all");
  const [previewEntry, setPreviewEntry] = useState<CmsEntry | null>(null);
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const r = await commandFetch<{
      entries: CmsEntry[];
      versions: CmsVersion[];
      schedules: CmsSchedule[];
      entriesUnavailable: boolean;
    }>("/api/command/website");
    if (!r.ok) setErr(r.error?.message || "Failed to load CMS entries.");
    else if (r.data) {
      setEntries(r.data.entries || []);
      setVersions(r.data.versions || []);
      setSchedules(r.data.schedules || []);
      setUnavailable(Boolean(r.data.entriesUnavailable));
      if (!scheduleEntryId && r.data.entries?.[0]?.id) setScheduleEntryId(r.data.entries[0].id);
    }
    setLoading(false);
  }, [scheduleEntryId]);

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

  const handleRestore = async (entryId: string, versionNumber: number) => {
    const r = await commandFetch("/api/command/website", {
      method: "POST",
      body: JSON.stringify({ action: "restore_version", entryId, versionNumber }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "website.publish", () => void handleRestore(entryId, versionNumber));
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Restore failed.");
    else {
      setFeedback(`Restored version v${versionNumber} and revalidated cache.`);
      void load();
    }
  };

  const handleSchedule = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErr(null);
    setFeedback(null);
    const r = await commandFetch("/api/command/website", {
      method: "POST",
      body: JSON.stringify({
        action: "schedule_publish",
        entryId: scheduleEntryId,
        publishAt: new Date(publishAt).toISOString(),
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
        timezone: "UTC",
        targetAudience: targetPlan === "all" ? { scope: "all" } : { scope: "plan", plan: targetPlan },
      }),
    });
    if (r.status === 428) {
      session.openStepUp(r.error?.requiredScope || "website.publish", () => void handleSchedule());
      return;
    }
    if (!r.ok) setErr(r.error?.message || "Schedule creation failed.");
    else {
      setPublishAt("");
      setExpiresAt("");
      setFeedback("Publication schedule persisted cleanly.");
      void load();
    }
  };

  const handleRunDue = async () => {
    const r = await commandFetch<{ summary: { publishedCount: number; expiredCount: number; failedCount: number } }>(
      "/api/command/website",
      { method: "POST", body: JSON.stringify({ action: "run_due_schedules" }) }
    );
    if (!r.ok) setErr(r.error?.message || "Schedule execution failed.");
    else {
      setFeedback(
        `Due schedules executed: ${r.data?.summary.publishedCount ?? 0} published, ${r.data?.summary.expiredCount ?? 0} expired, ${r.data?.summary.failedCount ?? 0} failed.`
      );
      void load();
    }
  };

  return (
    <div className="space-y-5">
      <CommandPageHeader
        division="Division 04 · Website & Content"
        title="Typed-Slot Overlay CMS, Scheduling & SEO Controls"
        description="Safe, versioned copy/CTA/SEO slot overlays (ADR-012) with desktop/mobile preview, scheduled publish/expire windows, audience targeting, and one-click restore. Flagship 3D WebGL routes remain protected."
        freshness="realtime"
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void handleRunDue()} className={CONSOLE_BTN_SECONDARY}>
              <Play className="w-3.5 h-3.5" /> Run due schedules
            </button>
            <button type="button" onClick={() => void load()} className={CONSOLE_BTN_SECONDARY}>
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
            </button>
          </div>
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
        <CommandUnavailable title="Website CMS tables pending migration" reason="Apply migrations 20261220060000 and 20261220090000 to enable typed-slot overlays and scheduled publishing." />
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
            <h2 className="text-sm font-medium text-ink mb-3">Content Slots</h2>
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-divider text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Route</th>
                  <th className="py-2 pr-3">Slot</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Version</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 pr-3 font-mono text-ink"><span className="inline-flex items-center gap-1.5"><Globe className="w-3 h-3 text-ink-muted" /> {entry.route_path}</span></td>
                    <td className="py-2.5 pr-3 font-mono">{entry.slot_key}</td>
                    <td className="py-2.5 pr-3">{entry.slot_type}</td>
                    <td className="py-2.5 pr-3">v{entry.current_version}{entry.published_version ? ` (live v${entry.published_version})` : ""}</td>
                    <td className="py-2.5 pr-3"><span className={entry.status === "published" ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>{entry.status}</span></td>
                    <td className="py-2.5 flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => setPreviewEntry(entry)} className={CONSOLE_BTN_SECONDARY}>
                        <Eye className="w-3 h-3" /> Preview
                      </button>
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

          <div className={CONSOLE_PANEL}>
            <h2 className="text-sm font-medium text-ink mb-3 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-selected" /> Schedule Publication &amp; Expiration (UTC)
            </h2>
            <form onSubmit={handleSchedule} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end mb-4">
              <div className="space-y-1">
                <label className="text-[11px] text-ink-muted">Slot</label>
                <select value={scheduleEntryId} onChange={(e) => setScheduleEntryId(e.target.value)} className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs")}>
                  {entries.map((en) => <option key={en.id} value={en.id}>{en.route_path} · {en.slot_key} (v{en.current_version})</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-ink-muted">Publish At</label>
                <input type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs")} required />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-ink-muted">Expires At (optional)</label>
                <input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs")} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-ink-muted">Target Audience</label>
                <select value={targetPlan} onChange={(e) => setTargetPlan(e.target.value)} className={cn(CONSOLE_INPUT, "w-full px-3 py-1.5 text-xs")}>
                  <option value="all">All visitors</option>
                  <option value="single_platform">Single Platform plan</option>
                  <option value="starter">Starter plan</option>
                  <option value="growth">Growth plan</option>
                  <option value="pro">Pro plan</option>
                </select>
              </div>
              <button type="submit" disabled={!scheduleEntryId} className={CONSOLE_BTN_PRIMARY}>Schedule</button>
            </form>
            <div className="space-y-2 text-xs">
              {schedules.map((sc) => (
                <div key={sc.id} className="rounded-lg border border-divider bg-surface px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-ink">v{sc.version_number}</span>
                    <span className="ml-2 text-ink-secondary">Publish: {sc.publish_at.slice(0, 16).replace("T", " ")} UTC</span>
                    {sc.expires_at && <span className="ml-2 text-ink-muted">→ Expire: {sc.expires_at.slice(0, 16).replace("T", " ")} UTC</span>}
                  </div>
                  <span className={sc.status === "published" ? CONSOLE_BADGE_LIVE : sc.status === "scheduled" ? CONSOLE_BADGE_WARN : CONSOLE_BADGE_MUTED}>{sc.status}</span>
                </div>
              ))}
              {schedules.length === 0 && <p className="text-ink-muted text-center py-3">No scheduled publications yet.</p>}
            </div>
          </div>

          {versions.length > 0 && (
            <div className={CONSOLE_PANEL}>
              <h2 className="text-sm font-medium text-ink mb-3">Recent Version History (Restore)</h2>
              <div className="space-y-2 text-xs">
                {versions.slice(0, 8).map((v) => (
                  <div key={v.id} className="rounded-lg border border-divider bg-surface px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-ink">v{v.version_number}</span>
                      <span className="ml-2 text-ink-muted">{String((v.payload as { text?: string }).text || JSON.stringify(v.payload)).slice(0, 90)}</span>
                    </div>
                    <button type="button" onClick={() => void handleRestore(v.entry_id, v.version_number)} className={CONSOLE_BTN_SECONDARY}>
                      <RotateCcw className="w-3 h-3" /> Restore
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {previewEntry && (
        <div className="fixed inset-0 z-[120] bg-black/60 flex items-center justify-center p-4" onClick={() => setPreviewEntry(null)} role="dialog" aria-modal="true">
          <div className={cn(CONSOLE_PANEL, "w-full max-w-2xl space-y-3")} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">Slot Preview · {previewEntry.route_path} ({previewEntry.slot_key})</h3>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => setPreviewMode("desktop")} className={previewMode === "desktop" ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>Desktop</button>
                <button type="button" onClick={() => setPreviewMode("mobile")} className={previewMode === "mobile" ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>Mobile</button>
              </div>
            </div>
            <div className={cn("mx-auto rounded-lg border border-divider bg-canvas-alt p-4 transition-all", previewMode === "mobile" ? "max-w-[360px]" : "w-full")}>
              <p className="text-[10px] uppercase font-mono text-selected mb-1">{previewEntry.slot_type} overlay</p>
              <p className="text-sm text-ink">{String((previewEntry.draft_payload as { text?: string }).text || JSON.stringify(previewEntry.draft_payload))}</p>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setPreviewEntry(null)} className={CONSOLE_BTN_SECONDARY}>Close preview</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { Calendar, Inbox, Sparkles } from "lucide-react";

const PREVIEW_TABS = [
  {
    id: "inbox",
    label: "Unified Inbox",
    icon: Inbox,
    eyebrow: "LIVE TRIAGE THREAD",
    title: "Friday 3:30 PM haircut + balayage with Aria",
    meta: "AI drafted from Salon KB · 1-click Human Override ready",
  },
  {
    id: "calendar",
    label: "Calendar Lock",
    icon: Calendar,
    eyebrow: "CONFLICT ARBITRATION",
    title: "Google Calendar & Outlook · 90m hold verified",
    meta: "Prevents double-bookings across synced provider calendars",
  },
  {
    id: "playground",
    label: "Playground",
    icon: Sparkles,
    eyebrow: "SAFE POLICY SIMULATION",
    title: "Test service policies & multilingual tone pre-launch",
    meta: "Verify AI responses in the isolated Playground before going live",
  },
] as const;

export function DemoProductPreview() {
  const [tab, setTab] = useState(0);
  const current = PREVIEW_TABS[tab];
  const Icon = current.icon;

  return (
    <div className="rounded-2xl border border-white/12 bg-[#0F1011]/90 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
          Walkthrough Preview
        </span>
        <div className="flex gap-1" role="tablist" aria-label="Demo workspace modules">
          {PREVIEW_TABS.map((item, i) => {
            const active = tab === i;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(i)}
                className="px-2.5 py-1 rounded-md text-[10.5px] font-medium transition-colors cursor-pointer"
                style={
                  active
                    ? { background: "#34D399", color: "#06070B" }
                    : { background: "rgba(255, 255, 255, 0.06)", color: "#D4D4D8", border: "1px solid rgba(255, 255, 255, 0.12)" }
                }
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-black/45 p-3 space-y-1.5" role="region" aria-live="polite">
        <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[#67E8F9]">
          <Icon size={12} color="#34D399" aria-hidden="true" />
          <span>{current.eyebrow}</span>
        </div>
        <div className="text-xs font-medium text-white">{current.title}</div>
        <div className="text-[11px] text-zinc-300 leading-snug">{current.meta}</div>
      </div>
    </div>
  );
}

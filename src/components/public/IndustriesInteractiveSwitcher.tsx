"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";

type ScenarioId = "beauty-salons" | "dental-clinics" | "gyms-fitness" | "real-estate";

interface VerticalScenario {
  id: ScenarioId;
  shortLabel: string;
  name: string;
  channel: string;
  accent: string;
  accentSoft: string;
  inbound: string;
  aiResponse: string;
  actions: readonly string[];
  widgetTitle: string;
  widgetMeta: string;
  rows: readonly { label: string; detail: string; badge: string; highlight?: boolean }[];
}

const SCENARIOS: readonly VerticalScenario[] = [
  {
    id: "beauty-salons",
    shortLabel: "Salons",
    name: "Hair Salons & Beauty Studios",
    channel: "Web Chat · Instagram DM (Meta approval pending)",
    accent: "#6D28D9",
    accentSoft: "rgba(109, 40, 217, 0.08)",
    inbound: "Hi, can I book a balayage session with Aria next Thursday after 3pm?",
    aiResponse:
      "Checked Aria's synced Google Calendar — 3:30 PM and 5:00 PM are open (90 min session). Free cancellation applies up to 24 hours ahead. Which time suits best?",
    actions: [
      "Matched 90m Balayage duration & prep buffer",
      "Arbitrated Aria's live Google Calendar schedule",
      "Confirmed salon cancellation policy prior to slot hold",
    ],
    widgetTitle: "Stylist Chair Schedule · Aria K.",
    widgetMeta: "90m service · Conflict-checked",
    rows: [
      { label: "1:30 – 3:00 PM", detail: "Restyle & Gloss · Existing client", badge: "Busy" },
      { label: "3:30 – 5:00 PM", detail: "Balayage Session · Chair 02", badge: "Open · Hold", highlight: true },
      { label: "5:00 – 6:30 PM", detail: "Balayage Session · Late slot", badge: "Open" },
    ],
  },
  {
    id: "dental-clinics",
    shortLabel: "Dental",
    name: "Dental & Medical Clinics",
    channel: "Web Chat · Verified Email",
    accent: "#0369A1",
    accentSoft: "rgba(3, 105, 161, 0.08)",
    inbound: "I missed my morning hygiene cleaning — do you have anything tomorrow afternoon?",
    aiResponse:
      "We can reschedule your routine hygiene appointment tomorrow at 2:15 PM or 4:00 PM. Shall I confirm one of those windows and update your reminder?",
    actions: [
      "Enforced non-clinical scheduling guardrails",
      "Matched patient record to hygienist chairs",
      "Staged instant front-desk takeover notice",
    ],
    widgetTitle: "Clinic Admin Guardrail & Schedule",
    widgetMeta: "Scheduling & prep only · Non-diagnostic",
    rows: [
      { label: "Policy Check", detail: "Symptom or clinical triage requests escalate to staff", badge: "Enforced", highlight: true },
      { label: "Tomorrow 2:15 PM", detail: "Routine Hygiene · Hygienist Chair B", badge: "Available", highlight: true },
      { label: "Tomorrow 4:00 PM", detail: "Routine Hygiene · Hygienist Chair A", badge: "Available" },
    ],
  },
  {
    id: "gyms-fitness",
    shortLabel: "Fitness",
    name: "Gyms & Fitness Studios",
    channel: "Web Chat · Booking Page",
    accent: "#047857",
    accentSoft: "rgba(4, 120, 87, 0.08)",
    inbound: "Interested in the 7-day trial pass and evening kettlebell classes.",
    aiResponse:
      "Our trial pass includes open gym and evening classes at 6:00 PM or 7:30 PM. Complete this quick digital waiver link and I will lock your spot for tonight.",
    actions: [
      "Grounded reply in published membership rules",
      "Dispatched pre-visit digital waiver URL",
      "Created CRM trial lead with 48h follow-up",
    ],
    widgetTitle: "Evening Class & Waiver Intake",
    widgetMeta: "Auto-waiver link attached",
    rows: [
      { label: "6:00 PM Kettlebell", detail: "Coach M. · 4 spots remaining", badge: "Reserve", highlight: true },
      { label: "7:30 PM Mobility", detail: "Coach R. · 7 spots remaining", badge: "Open" },
      { label: "Pre-Visit Waiver", detail: "Digital liability form (/intake)", badge: "Required", highlight: true },
    ],
  },
  {
    id: "real-estate",
    shortLabel: "Property",
    name: "Real Estate Agencies",
    channel: "Web Chat · Outlook & Google Sync",
    accent: "#B45309",
    accentSoft: "rgba(180, 83, 9, 0.09)",
    inbound: "Is the 3-bedroom residence on Oakridge Avenue still open for viewings this weekend?",
    aiResponse:
      "Yes — Oakridge Residence (#402) has open private viewing slots on Saturday at 11:00 AM and Sunday at 2:30 PM. Which works best for your walkthrough?",
    actions: [
      "Cited verified property fact sheet from KB",
      "Checked listing agent calendar conflicts",
      "Qualified buyer criteria into CRM pipeline",
    ],
    widgetTitle: "Listing Walkthrough & CRM Sync",
    widgetMeta: "Oakridge #402 · KB verified",
    rows: [
      { label: "Knowledge Source", detail: "Oakridge_402_FactSheet.pdf · Approved", badge: "Grounded", highlight: true },
      { label: "Sat 11:00 AM", detail: "Private walkthrough · Agent assigned", badge: "Open Slot", highlight: true },
      { label: "CRM Stage", detail: "Buyer inquiry logged with timeline", badge: "Qualified" },
    ],
  },
] as const;

export function IndustriesInteractiveSwitcher({ compactHero = false }: { compactHero?: boolean }) {
  const [selected, setSelected] = useState(0);
  const current = SCENARIOS[selected];

  return (
    <div
      className="rounded-2xl border p-5 sm:p-6 space-y-5 shadow-xs"
      style={{
        borderColor: "#CDDAD1",
        background: "#FAFBF8",
      }}
    >
      {/* Top Scenario Switcher Strip */}
      <div className="flex flex-col gap-3 border-b pb-4" style={{ borderColor: "#CDDAD1" }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            style={{
              fontFamily: "var(--font-sx-mono), monospace",
              fontSize: "10.5px",
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "#52665C",
            }}
          >
            Interactive Vertical Workflow
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono" style={{ color: current.accent }}>
            <Sparkles size={12} aria-hidden="true" />
            <span>{current.channel}</span>
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Sample industry scenarios">
          {SCENARIOS.map((preset, idx) => {
            const active = selected === idx;
            return (
              <button
                key={preset.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelected(idx)}
                className="px-3.5 py-2 min-h-[38px] rounded-full text-xs font-medium transition-colors border cursor-pointer"
                style={
                  active
                    ? { background: current.accent, color: "#FFFFFF", borderColor: current.accent }
                    : { background: "#F4F5F7", color: "#374151", borderColor: "rgba(0,0,0,0.12)" }
                }
              >
                {compactHero ? preset.shortLabel : preset.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Animated Scenario Content Area */}
      <div key={current.id} className="space-y-4 transition-opacity duration-200">
        {/* Conversation Pair */}
        <div className="space-y-2.5">
          <div
            className="rounded-xl p-3.5 border"
            style={{ borderColor: "rgba(17, 24, 39, 0.1)", background: "#F8FAFC" }}
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider" style={{ color: "#6B7280" }}>
              <span>Customer Inquiry</span>
              <span>{current.shortLabel}</span>
            </div>
            <p className="text-sm mt-1 leading-snug" style={{ color: "#111827" }}>
              &ldquo;{current.inbound}&rdquo;
            </p>
          </div>

          <div
            className="rounded-xl p-3.5 border border-l-[3px]"
            style={{
              borderColor: "rgba(17, 24, 39, 0.12)",
              borderLeftColor: current.accent,
              background: "#FFFFFF",
            }}
          >
            <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider" style={{ color: "#6B7280" }}>
              <span>Grounded AI Response</span>
              <span
                className="px-2 py-0.5 rounded-full text-[10px]"
                style={{ background: current.accentSoft, color: current.accent }}
              >
                Policy checked
              </span>
            </div>
            <p className="text-sm mt-1 leading-relaxed" style={{ color: "#111827" }}>
              {current.aiResponse}
            </p>
          </div>
        </div>

        {/* Bespoke Vertical Execution Widget + Automated Trace */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-stretch">
          <div
            className="sm:col-span-7 rounded-xl p-3.5 border space-y-2.5"
            style={{ borderColor: "rgba(17, 24, 39, 0.1)", background: "#F8FAFC" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium min-w-0" style={{ color: "#111827" }}>
                {current.id === "beauty-salons" && <Calendar size={14} color={current.accent} className="shrink-0" aria-hidden="true" />}
                {current.id === "dental-clinics" && <ShieldCheck size={14} color={current.accent} className="shrink-0" aria-hidden="true" />}
                {current.id === "gyms-fitness" && <ClipboardCheck size={14} color={current.accent} className="shrink-0" aria-hidden="true" />}
                {current.id === "real-estate" && <Clock size={14} color={current.accent} className="shrink-0" aria-hidden="true" />}
                <span className="truncate">{current.widgetTitle}</span>
              </div>
              <span className="text-[10px] font-mono shrink-0" style={{ color: "#6B7280" }}>
                {current.widgetMeta}
              </span>
            </div>

            {/* Expressive Vertical Visual Demonstration */}
            {current.id === "beauty-salons" && (
              <div className="space-y-2">
                <div className="rounded-lg p-2.5 border" style={{ borderColor: current.accentSoft, background: current.accentSoft }}>
                  <div className="flex items-center justify-between text-[10px] font-mono mb-1.5" style={{ color: current.accent }}>
                    <span>1:00 PM</span>
                    <span>3:30 PM HOLD</span>
                    <span>7:00 PM</span>
                  </div>
                  <div className="h-6 rounded-md bg-white/85 border border-black/10 p-0.5 grid grid-cols-12 gap-1">
                    <div className="col-span-4 rounded bg-stone-200 flex items-center justify-center text-[9.5px] font-mono text-stone-700 px-1">
                      Busy 1:30
                    </div>
                    <div
                      className="col-span-5 rounded flex items-center justify-center text-[9.5px] font-mono text-white font-semibold px-1"
                      style={{ background: current.accent }}
                    >
                      Open 3:30 · 90m
                    </div>
                    <div className="col-span-3 rounded border border-dashed border-stone-300 flex items-center justify-center text-[9.5px] font-mono text-stone-600">
                      5:00 Open
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                  <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-800 font-mono">
                    Google Calendar · Synced
                  </span>
                  <span className="px-2 py-0.5 rounded-md font-mono text-white" style={{ background: current.accent }}>
                    Cancellation Policy Matched
                  </span>
                </div>
              </div>
            )}

            {current.id === "dental-clinics" && (
              <div className="space-y-2">
                <div className="rounded-lg p-2.5 border border-cyan-200 bg-cyan-50/60 space-y-2">
                  <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                    <div className="rounded-md bg-white border border-cyan-200 px-2.5 py-1.5">
                      <div className="font-mono text-[9.5px] text-cyan-800">NON-CLINICAL GATE</div>
                      <div className="font-medium text-[#111827] mt-0.5">Rescheduling Allowed</div>
                    </div>
                    <div className="rounded-md bg-white border border-amber-300 px-2.5 py-1.5">
                      <div className="font-mono text-[9.5px] text-amber-800">CLINICAL ADVICE</div>
                      <div className="font-medium text-[#111827] mt-0.5">Escalates to Staff</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {current.id === "gyms-fitness" && (
              <div className="space-y-2">
                <div className="rounded-lg p-2.5 border border-emerald-200 bg-emerald-50/55 space-y-2">
                  {[
                    ["6:00 PM Kettlebell · Coach M.", 68, "4 spots left"],
                    ["7:30 PM Mobility · Coach R.", 42, "7 spots left"],
                  ].map(([name, pct, badge]) => (
                    <div key={String(name)} className="space-y-1">
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="font-medium text-stone-900">{name}</span>
                        <span className="font-mono text-emerald-800">{badge}</span>
                      </div>
                      <div className="h-2 rounded-full bg-white border border-emerald-200 overflow-hidden">
                        <div className="h-full rounded-full bg-emerald-700" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {current.id === "real-estate" && (
              <div className="space-y-2">
                <div className="rounded-lg p-2.5 border border-amber-200 bg-amber-50/55 space-y-2">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-mono text-amber-900 font-semibold">KB · Oakridge_402_FactSheet.pdf</span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-700 text-white font-mono text-[9.5px]">Matched</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-mono">
                    <div className="rounded py-1 bg-white border border-amber-200 text-stone-700">1. Inquiry</div>
                    <div className="rounded py-1 bg-amber-700 text-white font-semibold">2. Viewing Slot</div>
                    <div className="rounded py-1 bg-white border border-amber-200 text-stone-700">3. CRM Follow-up</div>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              {current.rows.map((row) => (
                <div
                  key={row.label}
                  className="rounded-lg px-2.5 py-2 border flex items-center justify-between gap-2 text-xs"
                  style={{
                    borderColor: row.highlight ? current.accentSoft : "rgba(17, 24, 39, 0.1)",
                    background: row.highlight ? current.accentSoft : "#FFFFFF",
                  }}
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate" style={{ color: "#111827" }}>
                      {row.label}
                    </div>
                    <div className="text-[11px] truncate" style={{ color: "#6B7280" }}>
                      {row.detail}
                    </div>
                  </div>
                  <span
                    className="shrink-0 px-2 py-0.5 rounded-md text-[10px] font-mono"
                    style={{
                      background: row.highlight ? current.accent : "rgba(17, 24, 39, 0.06)",
                      color: row.highlight ? "#FFFFFF" : "#374151",
                    }}
                  >
                    {row.badge}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div
            className="sm:col-span-5 rounded-xl p-3.5 border flex flex-col justify-between gap-3"
            style={{ borderColor: "rgba(17, 24, 39, 0.1)", background: "#FFFFFF" }}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider" style={{ color: "#6B7280" }}>
                <span>Execution Trace</span>
                <UserCheck size={12} aria-hidden="true" />
              </div>
              <ul className="space-y-1.5 text-xs" style={{ color: "#374151", listStyle: "none", padding: 0, margin: 0 }}>
                {current.actions.map((act) => (
                  <li key={act} className="flex items-start gap-1.5">
                    <CheckCircle2 size={13} color={current.accent} className="shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{act}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href={`/industries/${current.id}`}
              className="inline-flex items-center justify-between gap-1.5 text-xs font-medium pt-2.5 border-t hover:underline"
              style={{ borderColor: "rgba(17, 24, 39, 0.1)", color: current.accent, textDecoration: "none" }}
            >
              <span>Explore {current.shortLabel} solution</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

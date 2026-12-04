"use client";

import { useState } from "react";
import {
  ArrowRight,
  Bot,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleUserRound,
  GitBranch,
  Inbox,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";

export const walkthroughModules = [
  {
    id: "inbox",
    label: "Inbox",
    subtitle: "Web chat & connected channels",
    icon: Inbox,
    title: "Shared conversation & human takeover",
    summary:
      "Incoming customer requests land in one thread with AI-drafted replies, customer context, and instant staff handoff.",
  },
  {
    id: "workforce",
    label: "AI Fleet",
    subtitle: "Scoped workers & Playground",
    icon: Bot,
    title: "Configurable AI workers with guardrails",
    summary:
      "Define each worker's remit, grounded knowledge documents, and permitted tools. Validate behavior in the isolated Playground.",
  },
  {
    id: "crm",
    label: "CRM",
    subtitle: "Profiles, segments & sequences",
    icon: CircleUserRound,
    title: "Customer journey & follow-up records",
    summary:
      "Every enquiry links to a workspace-scoped customer profile with conversation history, pipeline stage, and opted-in sequences.",
  },
  {
    id: "automation",
    label: "Workflows",
    subtitle: "Triggers, conditions & actions",
    icon: GitBranch,
    title: "Deterministic workflow execution",
    summary:
      "Connect booking confirmations, post-visit follow-ups, and team escalations with inspectable execution logs.",
  },
  {
    id: "operations",
    label: "Calendar",
    subtitle: "Calendar, orders & tasks",
    icon: CalendarDays,
    title: "Timezone-aware scheduling & delivery",
    summary:
      "Check Google or Outlook calendar availability, confirm appointments without overlap, and track orders and staff tasks.",
  },
] as const;

export function ProductWalkthrough({ initial = 0 }: { initial?: number }) {
  const [index, setIndex] = useState(initial);
  const [humanTakeover, setHumanTakeover] = useState(false);
  const active = walkthroughModules[index];

  return (
    <figure
      className="relative rounded-2xl border border-[#1E623D]/60 bg-[#02110A] shadow-[0_32px_90px_rgba(1,11,6,0.9)] overflow-hidden"
      aria-label="Interactive Business OS workspace demonstration"
      data-optical-capture="box"
    >
      {/* Top Workspace Window Bar */}
      <div
        className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#0D4729] bg-[#010B06]"
        data-optical-capture="box"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/logo.svg"
            alt=""
            width="20"
            height="20"
            className="rounded shrink-0"
            data-optical-capture="image"
          />
          <span className="text-xs font-semibold text-[#FAFAFA] tracking-tight whitespace-nowrap" data-optical-capture="text">
            Atelier North Studio
          </span>
          <span className="hidden sm:inline text-[11px] font-mono text-[#A4C7B5] border-l border-[#0D4729] pl-2.5 truncate" data-optical-capture="text">
            Demonstration workspace
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#34D399]" data-optical-capture="text">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            Business OS
          </span>
        </div>
      </div>

      {/* Module Selector Rail */}
      <div
        className="flex items-center gap-1.5 px-3 py-2.5 border-b border-[#0D4729] bg-[#02110A] overflow-x-auto"
        role="tablist"
        aria-label="Workspace modules"
      >
        {walkthroughModules.map((mod, idx) => {
          const Icon = mod.icon;
          const isSelected = idx === index;
          return (
            <button
              key={mod.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setIndex(idx)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                isSelected
                  ? "bg-[#0C3A22] text-[#D6F7E8] border border-[#4E9D77]/60"
                  : "text-[#A4C7B5] hover:text-[#FAFAFA] hover:bg-[#071D13] border border-transparent"
              }`}
            >
              <Icon size={14} />
              <span>{mod.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Demonstration Canvas with Floating Optical Control Strip */}
      <div className="p-4 sm:p-5 bg-[#02110A] min-h-[340px] flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#4E9D77]" data-optical-capture="text">
                {active.subtitle}
              </p>
              <h3 className="mt-1 text-lg font-medium text-[#FAFAFA] tracking-tight" data-optical-capture="text">
                {active.title}
              </h3>
            </div>
            <active.icon size={18} className="text-[#34D399] shrink-0 mt-1" />
          </div>

          {index === 0 && (
            <div className="space-y-3">
              <div
                className="rounded-xl border border-[#0D4729] bg-[#010B06] p-3.5 space-y-3"
                data-optical-capture="box"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-full bg-[#0C3A22] border border-[#4E9D77]/40 text-[#D6F7E8] text-[11px] font-mono grid place-items-center">
                      JL
                    </span>
                    <div>
                      <p className="text-xs font-medium text-[#FAFAFA]" data-optical-capture="text">
                        Jamie Lee
                      </p>
                      <p className="text-[11px] text-[#A4C7B5]" data-optical-capture="text">
                        Website Chat · Consultation enquiry
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHumanTakeover((prev) => !prev)}
                    aria-pressed={humanTakeover}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                      humanTakeover
                        ? "bg-[#10B981]/15 border-[#34D399]/60 text-[#D6F7E8]"
                        : "bg-[#071D13] border-[#1E623D] text-[#A4C7B5] hover:text-[#FAFAFA]"
                    }`}
                  >
                    <UserCheck size={12} />
                    <span>{humanTakeover ? "Staff active" : "Take over thread"}</span>
                  </button>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="rounded-lg bg-[#071D13] border border-[#0D4729] px-3 py-2 text-[#E3F3E8] max-w-[92%]" data-optical-capture="box">
                    <span data-optical-capture="text">
                      Could I move Friday&apos;s consultation to 14:30?
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#042515] border border-[#1E623D] px-3 py-2 text-[#D6F7E8] ml-auto max-w-[92%]" data-optical-capture="box">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-[#34D399] mb-1" data-optical-capture="text">
                      {humanTakeover ? "Staff draft ready" : "AI suggested reply · Awaiting approval"}
                    </p>
                    <span data-optical-capture="text">
                      Friday at 14:30 is open on Maya&apos;s calendar. Shall I lock that slot for you?
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {index === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#0D4729] bg-[#010B06] p-3.5 space-y-2.5" data-optical-capture="box">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#FAFAFA]" data-optical-capture="text">
                    Front-Desk Receptionist
                  </span>
                  <span className="text-[10px] font-mono text-[#34D399]" data-optical-capture="text">
                    ACTIVE
                  </span>
                </div>
                <dl className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2 border-t border-[#0D4729] pt-1.5">
                    <dt className="text-[#A4C7B5]">Knowledge base</dt>
                    <dd className="text-[#FAFAFA]">Services &amp; Hours</dd>
                  </div>
                  <div className="flex justify-between gap-2 border-t border-[#0D4729] pt-1.5">
                    <dt className="text-[#A4C7B5]">Permitted tools</dt>
                    <dd className="text-[#FAFAFA]">Check slots, Draft</dd>
                  </div>
                  <div className="flex justify-between gap-2 border-t border-[#0D4729] pt-1.5">
                    <dt className="text-[#A4C7B5]">Escalation rule</dt>
                    <dd className="text-[#FAFAFA]">Billing &amp; medical</dd>
                  </div>
                </dl>
              </div>
              <div className="rounded-xl border border-[#1E623D] bg-[#042515] p-3.5 space-y-2" data-optical-capture="box">
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#D6F7E8]" data-optical-capture="text">
                  <Sparkles size={13} className="text-[#34D399]" />
                  <span>AI Playground · Simulation only</span>
                </div>
                <p className="text-xs text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                  Test prompts and tool choices against grounded documents with zero live database writes before publishing changes.
                </p>
              </div>
            </div>
          )}

          {index === 2 && (
            <div className="rounded-xl border border-[#0D4729] bg-[#010B06] p-3.5 space-y-3" data-optical-capture="box">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-[#FAFAFA]" data-optical-capture="text">
                    Jamie Lee · Returning contact
                  </p>
                  <p className="text-[11px] text-[#A4C7B5]" data-optical-capture="text">
                    Segment: High-fit · Marketing consent: Opted in
                  </p>
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#0C3A22] text-[#D6F7E8]" data-optical-capture="text">
                  Booked stage
                </span>
              </div>
              <ol className="space-y-2 border-l border-[#1E623D] pl-3 text-xs">
                <li>
                  <span className="font-mono text-[10px] text-[#4E9D77] mr-2">09:40</span>
                  <span className="text-[#E3F3E8]" data-optical-capture="text">Enquiry captured from Website Chat</span>
                </li>
                <li>
                  <span className="font-mono text-[10px] text-[#4E9D77] mr-2">09:42</span>
                  <span className="text-[#E3F3E8]" data-optical-capture="text">Linked to existing customer identity</span>
                </li>
                <li>
                  <span className="font-mono text-[10px] text-[#4E9D77] mr-2">09:44</span>
                  <span className="text-[#E3F3E8]" data-optical-capture="text">Follow-up task assigned to Maya</span>
                </li>
              </ol>
            </div>
          )}

          {index === 3 && (
            <div className="rounded-xl border border-[#0D4729] bg-[#010B06] p-3.5 space-y-2.5" data-optical-capture="box">
              {[
                ["Trigger", "Appointment marked completed in workspace"],
                ["Condition", "Latest channel marketing consent = opted_in"],
                ["Action", "Queue post-visit follow-up & update CRM stage"],
              ].map(([step, desc], i) => (
                <div
                  key={step}
                  className="flex items-center justify-between gap-3 rounded-lg bg-[#071D13] border border-[#0D4729] px-3 py-2 text-xs"
                  data-optical-capture="box"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[10px] text-[#34D399]">0{i + 1}</span>
                    <span className="font-medium text-[#FAFAFA]" data-optical-capture="text">{step}</span>
                  </div>
                  <span className="text-[#A4C7B5] text-right" data-optical-capture="text">{desc}</span>
                </div>
              ))}
            </div>
          )}

          {index === 4 && (
            <div className="rounded-xl border border-[#0D4729] bg-[#010B06] p-3.5 space-y-2.5" data-optical-capture="box">
              <div className="flex items-center justify-between text-xs border-b border-[#0D4729] pb-2">
                <span className="font-medium text-[#FAFAFA]" data-optical-capture="text">
                  Friday · Workspace Calendar
                </span>
                <span className="font-mono text-[11px] text-[#34D399]" data-optical-capture="text">
                  Google &amp; Outlook Sync
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-1.5 text-xs">
                <div className="flex items-center gap-3">
                  <time className="font-mono text-[#D6F7E8]">14:30</time>
                  <div>
                    <p className="font-medium text-[#FAFAFA]" data-optical-capture="text">Studio Consultation (30m)</p>
                    <p className="text-[11px] text-[#A4C7B5]" data-optical-capture="text">Jamie Lee · Conflict lock verified</p>
                  </div>
                </div>
                <CheckCircle2 size={16} className="text-[#10B981]" />
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#0D4729] text-[11px] text-[#A4C7B5]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={13} className="text-[#34D399]" />
                  Atomic slot reservation
                </span>
                <span className="inline-flex items-center gap-1">
                  <Check size={12} className="text-[#34D399]" />
                  Intake waiver linked
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer Strip with Genuine Optical Glass Lens Overlay */}
        <div className="pt-2 border-t border-[#0D4729] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#A4C7B5] max-w-md" data-optical-capture="text">
            {active.summary}
          </p>

          <button
            type="button"
            onClick={() => setIndex((index + 1) % walkthroughModules.length)}
            aria-label="Next sample workflow step"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium text-[#D6F7E8] border border-[#4E9D77]/50 bg-[#042515] hover:bg-[#0C3A22] hover:border-[#34D399]/70 transition-colors cursor-pointer"
          >
            <span className="font-mono text-[#A4C7B5]">
              {index + 1} / {walkthroughModules.length}
            </span>
            <span>Next module</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </figure>
  );
}

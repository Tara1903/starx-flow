"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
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
import { OpticalScene } from "./optical/OpticalScene";
import { OpticalBackdrop } from "./optical/OpticalBackdrop";
import { OpticalSurface } from "./optical/OpticalSurface";
import { opticalMaterials, type OpticalMaterial } from "@/lib/optical/materials";
import { spatialMotion } from "@/lib/motion/SpatialChoreography";

export const walkthroughModules = [
  {
    id: "inbox",
    label: "Inbox",
    subtitle: "Unified Inbox · Multi-channel triage",
    icon: Inbox,
    title: "Shared conversation & instant human takeover",
    summary:
      "Every customer thread arrives with history, an optional AI draft grounded in your policies, and one-click staff handoff.",
    context: {
      customer: "Jamie Lee · Returning",
      worker: "Front-Desk Receptionist",
      calendar: "Fri 14:30 · Open slot",
      status: "Draft awaiting staff review",
    },
  },
  {
    id: "workforce",
    label: "AI Fleet",
    subtitle: "AI Workforce · Scoped tool execution",
    icon: Bot,
    title: "Role-bound AI workers tested in isolation",
    summary:
      "Give each worker explicit knowledge sources, Zod-validated tools, and escalation rules—verified in the AI Playground before release.",
    context: {
      customer: "Policy & FAQ Retrieval",
      worker: "2 tools allowed · 0 live writes",
      calendar: "Conflict-check tool enabled",
      status: "Playground simulation ready",
    },
  },
  {
    id: "crm",
    label: "CRM",
    subtitle: "CRM & Segments · Unified customer identity",
    icon: CircleUserRound,
    title: "Customer timeline linked to every thread",
    summary:
      "Conversations resolve into durable customer profiles with deal stages, segment filters, and explicit channel consent.",
    context: {
      customer: "Segment: High-fit · Opted in",
      worker: "Identity merged across channels",
      calendar: "3 prior visits recorded",
      status: "Booked stage · Follow-up queued",
    },
  },
  {
    id: "automation",
    label: "Workflows",
    subtitle: "Automation · Trigger, condition & action",
    icon: GitBranch,
    title: "Deterministic handoffs with audit traces",
    summary:
      "Connect completed appointments and inbound enquiries to consent-checked sequences, team tasks, and durable queue recovery.",
    context: {
      customer: "Consent verified before dispatch",
      worker: "Post-visit follow-up rule",
      calendar: "Triggered on visit completion",
      status: "Execution trace recorded",
    },
  },
  {
    id: "operations",
    label: "Calendar",
    subtitle: "Scheduling · Google & Outlook sync",
    icon: CalendarDays,
    title: "Timezone-aware slot reservation",
    summary:
      "Evaluate workspace opening hours, service durations, and connected Google or Microsoft calendars to prevent double bookings.",
    context: {
      customer: "Jamie Lee · Studio Consultation",
      worker: "Maya (Senior Stylist)",
      calendar: "30m · Conflict lock verified",
      status: "Digital intake waiver linked",
    },
  },
] as const;

const baseGlass: OpticalMaterial = {
  ...opticalMaterials["Architectural Glass"],
  absorption: "obsidian-black",
  ior: 1.46,
  thickness: 16,
  density: 0.1,
  roughness: 0.08,
  transmission: 0.93,
  reflection: 0.42,
  curvature: 0.18,
  lighting: 0.55,
  environment: 0.4,
  dispersion: 0.004,
  refraction: 1.45,
};

const topLensGlass: OpticalMaterial = {
  ...opticalMaterials["Crystal Glass"],
  absorption: "obsidian-black",
  ior: 1.48,
  thickness: 20,
  density: 0.08,
  roughness: 0.055,
  transmission: 0.95,
  reflection: 0.48,
  curvature: 0.28,
  lighting: 0.58,
  environment: 0.44,
  dispersion: 0.006,
  refraction: 1.7,
};

const stageLighting = {
  key: 0.48,
  rim: 0.55,
  bounce: 0.18,
  ambient: 0.36,
  azimuth: -0.56,
  caustics: 0.0,
};

export function ProductWalkthrough({
  initial = 0,
  wide = false,
}: {
  initial?: number;
  wide?: boolean;
}) {
  const [index, setIndex] = useState(initial);
  const [humanTakeover, setHumanTakeover] = useState(false);
  const prefersReduced = useReducedMotion();
  const active = walkthroughModules[index];

  const sceneSettings = useMemo(
    () => ({
      layerLimit: 4,
      quality: "Balanced" as const,
      lighting: stageLighting,
    }),
    []
  );

  return (
    <figure
      className={`relative rounded-2xl border border-[#1E623D]/55 bg-[#02110A] shadow-[0_36px_100px_rgba(1,11,6,0.92)] overflow-hidden text-left ${
        wide ? "w-full" : ""
      }`}
      aria-label="Interactive Business OS workspace demonstration"
      data-optical-capture="box"
    >
      {/* Top Window Chrome */}
      <div
        className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-[#0D4729] bg-[#010B06]"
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
          <span
            className="text-xs font-semibold text-[#FAFAFA] tracking-tight whitespace-nowrap"
            data-optical-capture="text"
          >
            Atelier North Studio
          </span>
          <span
            className="hidden sm:inline text-[11px] font-mono text-[#A4C7B5] border-l border-[#0D4729] pl-2.5 truncate"
            data-optical-capture="text"
          >
            Business OS · Sample workspace
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span
            className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-mono text-[#A4C7B5]"
            data-optical-capture="text"
          >
            <ShieldCheck size={12} className="text-[#10B981]" />
            Tenant RLS isolated
          </span>
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#34D399]"
            data-optical-capture="text"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            Live preview
          </span>
        </div>
      </div>

      {/* Main Spatial Cockpit Grid */}
      <div
        className={`grid grid-cols-1 ${
          wide ? "lg:grid-cols-12" : ""
        } bg-[#02110A]`}
      >
        {/* Left Navigation Rail (Wide Hero Mode) or Top Tabs (Compact Mode) */}
        <div
          className={
            wide
              ? "lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#0D4729] bg-[#010B06]/70 p-2.5 sm:p-3 flex lg:flex-col gap-1 overflow-x-auto"
              : "border-b border-[#0D4729] bg-[#010B06]/70 px-3 py-2.5 flex items-center gap-1.5 overflow-x-auto"
          }
          role="tablist"
          aria-label="Workspace modules"
        >
          {wide && (
            <p className="hidden lg:block px-2.5 py-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-[#4E9D77]">
              Operating Layers
            </p>
          )}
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
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-[#0C3A22]/85 text-[#FAFAFA] border border-[#4E9D77]/60"
                    : "text-[#A4C7B5] hover:text-[#FAFAFA] hover:bg-[#071D13] border border-transparent"
                }`}
              >
                <Icon
                  size={14}
                  className={isSelected ? "text-[#34D399]" : "text-[#4E9D77]"}
                />
                <span>{mod.label}</span>
              </button>
            );
          })}
        </div>

        {/* Center Active Module Surface */}
        <div
          className={
            wide
              ? "lg:col-span-6 p-4 sm:p-6 flex flex-col justify-between min-h-[295px] sm:min-h-[325px]"
              : "p-4 sm:p-5 flex flex-col justify-between min-h-[280px]"
          }
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
              transition={spatialMotion.reveal}
              className="space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p
                    className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#4E9D77]"
                    data-optical-capture="text"
                  >
                    {active.subtitle}
                  </p>
                  <h3
                    className="mt-1 text-base sm:text-lg font-medium text-[#FAFAFA] tracking-tight"
                    data-optical-capture="text"
                  >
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
                          <p
                            className="text-xs font-medium text-[#FAFAFA]"
                            data-optical-capture="text"
                          >
                            Jamie Lee
                          </p>
                          <p
                            className="text-[11px] text-[#A4C7B5]"
                            data-optical-capture="text"
                          >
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
                        <span>
                          {humanTakeover ? "Staff active" : "Take over thread"}
                        </span>
                      </button>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div
                        className="rounded-lg bg-[#071D13] border border-[#0D4729] px-3 py-2 text-[#E3F3E8] max-w-[92%]"
                        data-optical-capture="box"
                      >
                        <span data-optical-capture="text">
                          Could I move Friday&apos;s consultation to 14:30?
                        </span>
                      </div>
                      <div
                        className="rounded-lg bg-[#042515] border border-[#1E623D] px-3 py-2 text-[#D6F7E8] ml-auto max-w-[92%]"
                        data-optical-capture="box"
                      >
                        <p
                          className="text-[10px] font-mono uppercase tracking-wider text-[#34D399] mb-1"
                          data-optical-capture="text"
                        >
                          {humanTakeover
                            ? "Staff draft ready · AI paused"
                            : "AI suggested reply · Awaiting approval"}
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
                  <div
                    className="rounded-xl border border-[#0D4729] bg-[#010B06] p-3.5 space-y-2.5"
                    data-optical-capture="box"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="text-xs font-medium text-[#FAFAFA]"
                        data-optical-capture="text"
                      >
                        Front-Desk Receptionist
                      </span>
                      <span
                        className="text-[10px] font-mono text-[#34D399]"
                        data-optical-capture="text"
                      >
                        ACTIVE
                      </span>
                    </div>
                    <dl className="space-y-1.5 text-xs">
                      <div className="flex justify-between gap-2 border-t border-[#0D4729] pt-1.5">
                        <dt className="text-[#A4C7B5]">Knowledge</dt>
                        <dd className="text-[#FAFAFA]">Services &amp; Hours</dd>
                      </div>
                      <div className="flex justify-between gap-2 border-t border-[#0D4729] pt-1.5">
                        <dt className="text-[#A4C7B5]">Tools</dt>
                        <dd className="text-[#FAFAFA]">Check slots, Draft</dd>
                      </div>
                      <div className="flex justify-between gap-2 border-t border-[#0D4729] pt-1.5">
                        <dt className="text-[#A4C7B5]">Escalation</dt>
                        <dd className="text-[#FAFAFA]">Billing &amp; clinical</dd>
                      </div>
                    </dl>
                  </div>
                  <div
                    className="rounded-xl border border-[#1E623D] bg-[#042515] p-3.5 space-y-2"
                    data-optical-capture="box"
                  >
                    <div
                      className="flex items-center gap-1.5 text-[11px] font-mono text-[#D6F7E8]"
                      data-optical-capture="text"
                    >
                      <Sparkles size={13} className="text-[#34D399]" />
                      <span>AI Playground · Simulation only</span>
                    </div>
                    <p
                      className="text-xs text-[#A4C7B5] leading-relaxed"
                      data-optical-capture="text"
                    >
                      Verify prompts and tool calls against uploaded documents with zero live database writes before publishing changes.
                    </p>
                  </div>
                </div>
              )}

              {index === 2 && (
                <div
                  className="rounded-xl border border-[#0D4729] bg-[#010B06] p-3.5 space-y-3"
                  data-optical-capture="box"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p
                        className="text-xs font-medium text-[#FAFAFA]"
                        data-optical-capture="text"
                      >
                        Jamie Lee · Returning contact
                      </p>
                      <p
                        className="text-[11px] text-[#A4C7B5]"
                        data-optical-capture="text"
                      >
                        Segment: High-fit · Marketing consent: Opted in
                      </p>
                    </div>
                    <span
                      className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#0C3A22] text-[#D6F7E8]"
                      data-optical-capture="text"
                    >
                      Booked stage
                    </span>
                  </div>
                  <ol className="space-y-2 border-l border-[#1E623D] pl-3 text-xs">
                    <li>
                      <span className="font-mono text-[10px] text-[#4E9D77] mr-2">
                        09:40
                      </span>
                      <span className="text-[#E3F3E8]" data-optical-capture="text">
                        Enquiry captured from Website Chat
                      </span>
                    </li>
                    <li>
                      <span className="font-mono text-[10px] text-[#4E9D77] mr-2">
                        09:42
                      </span>
                      <span className="text-[#E3F3E8]" data-optical-capture="text">
                        Linked to existing customer identity
                      </span>
                    </li>
                    <li>
                      <span className="font-mono text-[10px] text-[#4E9D77] mr-2">
                        09:44
                      </span>
                      <span className="text-[#E3F3E8]" data-optical-capture="text">
                        Follow-up task assigned to Maya
                      </span>
                    </li>
                  </ol>
                </div>
              )}

              {index === 3 && (
                <div
                  className="rounded-xl border border-[#0D4729] bg-[#010B06] p-3.5 space-y-2"
                  data-optical-capture="box"
                >
                  {[
                    ["Trigger", "Appointment marked completed in workspace"],
                    ["Condition", "Latest channel consent = opted_in"],
                    ["Action", "Queue post-visit follow-up & update CRM stage"],
                  ].map(([step, desc], i) => (
                    <div
                      key={step}
                      className="flex items-center justify-between gap-3 rounded-lg bg-[#071D13] border border-[#0D4729] px-3 py-2 text-xs"
                      data-optical-capture="box"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-[10px] text-[#34D399]">
                          0{i + 1}
                        </span>
                        <span
                          className="font-medium text-[#FAFAFA]"
                          data-optical-capture="text"
                        >
                          {step}
                        </span>
                      </div>
                      <span
                        className="text-[#A4C7B5] text-right"
                        data-optical-capture="text"
                      >
                        {desc}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {index === 4 && (
                <div
                  className="rounded-xl border border-[#0D4729] bg-[#010B06] p-3.5 space-y-2.5"
                  data-optical-capture="box"
                >
                  <div className="flex items-center justify-between text-xs border-b border-[#0D4729] pb-2">
                    <span
                      className="font-medium text-[#FAFAFA]"
                      data-optical-capture="text"
                    >
                      Friday · Workspace Calendar
                    </span>
                    <span
                      className="font-mono text-[11px] text-[#34D399]"
                      data-optical-capture="text"
                    >
                      Google &amp; Outlook Sync
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-1.5 text-xs">
                    <div className="flex items-center gap-3">
                      <time className="font-mono text-[#D6F7E8]">14:30</time>
                      <div>
                        <p
                          className="font-medium text-[#FAFAFA]"
                          data-optical-capture="text"
                        >
                          Studio Consultation (30m)
                        </p>
                        <p
                          className="text-[11px] text-[#A4C7B5]"
                          data-optical-capture="text"
                        >
                          Jamie Lee · Conflict lock verified
                        </p>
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
            </motion.div>
          </AnimatePresence>

          <p className="mt-4 text-xs text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
            {active.summary}
          </p>
        </div>

        {/* Right Connected Relationship Spine (Wide Hero Mode) */}
        {wide && (
          <aside className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-[#0D4729] bg-[#010B06]/65 p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#4E9D77]">
                Linked Context
              </p>
              <dl className="space-y-3 text-xs">
                <div className="border-t border-[#0D4729] pt-2.5">
                  <dt className="text-[10px] font-mono uppercase text-[#A4C7B5]">
                    Customer
                  </dt>
                  <dd className="mt-0.5 text-[#FAFAFA]" data-optical-capture="text">
                    {active.context.customer}
                  </dd>
                </div>
                <div className="border-t border-[#0D4729] pt-2.5">
                  <dt className="text-[10px] font-mono uppercase text-[#A4C7B5]">
                    AI Remit
                  </dt>
                  <dd className="mt-0.5 text-[#FAFAFA]" data-optical-capture="text">
                    {active.context.worker}
                  </dd>
                </div>
                <div className="border-t border-[#0D4729] pt-2.5">
                  <dt className="text-[10px] font-mono uppercase text-[#A4C7B5]">
                    Operations
                  </dt>
                  <dd className="mt-0.5 text-[#FAFAFA]" data-optical-capture="text">
                    {active.context.calendar}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-[#0D4729] bg-[#071D13]/70 p-3">
              <p className="text-[10px] font-mono uppercase tracking-wider text-[#34D399]">
                State
              </p>
              <p className="mt-1 text-xs text-[#E3F3E8]" data-optical-capture="text">
                {active.context.status}
              </p>
            </div>
          </aside>
        )}
      </div>

      {/* Multilayer WebGL Optical Control Tray */}
      <OpticalScene
        className="border-t border-[#0D4729] min-h-[76px]"
        settings={sceneSettings}
        backdrop={
          <OpticalBackdrop
            label="Workspace optical telemetry backdrop"
            className="overflow-hidden"
          >
            <div
              className="min-h-[76px] px-4 sm:px-5 py-3 flex items-center justify-between gap-4 bg-[#010B06]"
              data-optical-capture="box"
            >
              <div className="flex items-center gap-2">
                {walkthroughModules.map((mod, idx) => (
                  <span
                    key={mod.id}
                    className={`h-3.5 rounded-full transition-all ${
                      idx === index
                        ? "w-10 bg-[#10B981]/75 border border-[#34D399]/70"
                        : "w-4 bg-[#071D13] border border-[#1E623D]/70"
                    }`}
                    data-optical-capture="box"
                  />
                ))}
              </div>
              <span
                className="h-5 w-24 rounded-full border border-[#4E9D77]/45 bg-[#0C3A22]"
                data-optical-capture="box"
              />
            </div>
          </OpticalBackdrop>
        }
      >
        <div className="min-h-[76px] px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <OpticalSurface
            as="div"
            optics={{
              material: baseGlass,
              shape: "capsule",
              layer: 1,
              elevation: 18,
              clearCenter: true,
            }}
            className="px-3.5 py-1.5 rounded-full text-[11px] font-mono text-[#E3F3E8] pointer-events-auto"
          >
            <span data-optical-label="">
              {active.subtitle}
            </span>
          </OpticalSurface>

          <OpticalSurface
            as="div"
            optics={{
              material: topLensGlass,
              shape: "capsule",
              layer: 2,
              elevation: 32,
              clearCenter: true,
            }}
            className="rounded-full p-0.5 pointer-events-auto"
          >
            <button
              type="button"
              onClick={() => setIndex((index + 1) % walkthroughModules.length)}
              aria-label="Next sample workflow step"
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium text-[#FAFAFA] cursor-pointer"
              style={{
                textShadow: "0 1px 6px rgba(1,11,6,0.95)",
              }}
            >
              <span className="font-mono text-[#A4C7B5]">
                {index + 1} / {walkthroughModules.length}
              </span>
              <span>Next module</span>
              <ArrowRight size={14} />
            </button>
          </OpticalSurface>
        </div>
      </OpticalScene>
    </figure>
  );
}

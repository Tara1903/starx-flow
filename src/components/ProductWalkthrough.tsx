"use client";

import { usePublicReducedMotion } from "./PublicMotion";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useSpring } from "motion/react";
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
    subtitle: "Unified Inbox · Shared Queue",
    icon: Inbox,
    title: "Shared conversation & instant human takeover",
    summary:
      "Every customer thread arrives with history, an optional AI reply grounded in your policies, and one-click staff handoff.",
    context: {
      customer: "Jamie Lee · Returning",
      worker: "Front-Desk Receptionist",
      calendar: "Fri 14:30 · Open slot",
      status: "Reply ready for staff review",
    },
  },
  {
    id: "workforce",
    label: "AI Fleet",
    subtitle: "AI Workforce · Role-Bound Access",
    icon: Bot,
    title: "Trained AI workers tested safely before launch",
    summary:
      "Give each AI worker approved business documents, clear scheduling rules, and handoff triggers—verified in Playground mode first.",
    context: {
      customer: "Approved Services & FAQ",
      worker: "Check slots & Draft only",
      calendar: "Live conflict check active",
      status: "Playground preview ready",
    },
  },
  {
    id: "crm",
    label: "CRM",
    subtitle: "Customer Directory · Full Timeline",
    icon: CircleUserRound,
    title: "Customer timeline linked to every thread",
    summary:
      "Every enquiry connects to a unified customer profile with booking history, deal stages, and recorded outreach consent.",
    context: {
      customer: "High-fit · Opted in",
      worker: "Combined channel history",
      calendar: "3 prior visits recorded",
      status: "Booked · Follow-up scheduled",
    },
  },
  {
    id: "automation",
    label: "Workflows",
    subtitle: "Automation · Reminders & Handoffs",
    icon: GitBranch,
    title: "Reliable follow-ups with clear activity history",
    summary:
      "Connect completed visits and inbound enquiries to consent-checked sequences, team tasks, and automatic retry recovery.",
    context: {
      customer: "Opt-in confirmed",
      worker: "Post-visit follow-up rule",
      calendar: "Runs after visit completion",
      status: "Activity history saved",
    },
  },
  {
    id: "operations",
    label: "Calendar",
    subtitle: "Scheduling · Google & Outlook Sync",
    icon: CalendarDays,
    title: "Timezone-aware slot reservation",
    summary:
      "Check business hours, service durations, and connected Google or Outlook calendars in real time to prevent double bookings.",
    context: {
      customer: "Jamie Lee · Consultation",
      worker: "Maya (Senior Specialist)",
      calendar: "30m · No conflicts",
      status: "Digital intake form linked",
    },
  },
] as const;

const baseGlass: OpticalMaterial = {
  ...opticalMaterials["Architectural Glass"],
  absorption: "obsidian-black",
  ior: 1.46,
  thickness: 22,
  density: 0.24,
  roughness: 0.14,
  transmission: 0.82,
  reflection: 0.42,
  curvature: 0.16,
  lighting: 0.56,
  environment: 0.44,
  dispersion: 0.005,
  refraction: 1.42,
};

const midLensGlass: OpticalMaterial = {
  ...opticalMaterials["Crystal Glass"],
  absorption: "obsidian-black",
  ior: 1.47,
  thickness: 16,
  density: 0.16,
  roughness: 0.1,
  transmission: 0.88,
  reflection: 0.44,
  curvature: 0.19,
  lighting: 0.58,
  environment: 0.42,
  dispersion: 0.004,
  refraction: 1.48,
};

const topLensGlass: OpticalMaterial = {
  ...opticalMaterials["Crystal Glass"],
  absorption: "obsidian-black",
  ior: 1.49,
  thickness: 20,
  density: 0.12,
  roughness: 0.08,
  transmission: 0.9,
  reflection: 0.48,
  curvature: 0.24,
  lighting: 0.62,
  environment: 0.46,
  dispersion: 0.006,
  refraction: 1.62,
};

const stageLighting = {
  key: 0.52,
  rim: 0.6,
  bounce: 0.2,
  ambient: 0.36,
  azimuth: -0.58,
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
  const prefersReduced = usePublicReducedMotion();
  const active = walkthroughModules[index];

  // Live optical refraction parameters shift smoothly with active workspace module
  const targetLight = useMotionValue(index * 0.28 - 0.55);
  const targetCurvature = useMotionValue(0.16 + index * 0.018);
  const targetThickness = useMotionValue(20 + (index % 3) * 2.5);
  const smoothLight = useSpring(targetLight, { stiffness: 120, damping: 22 });
  const smoothCurvature = useSpring(targetCurvature, { stiffness: 150, damping: 24 });
  const smoothThickness = useSpring(targetThickness, { stiffness: 150, damping: 24 });

  useEffect(() => {
    targetLight.set(index * 0.28 - 0.55);
    targetCurvature.set(0.16 + index * 0.018);
    targetThickness.set(20 + (index % 3) * 2.5);
  }, [index, targetLight, targetCurvature, targetThickness]);

  const dockMotion = useMemo(
    () => ({
      curvature: smoothCurvature,
      thickness: smoothThickness,
    }),
    [smoothCurvature, smoothThickness]
  );

  const sceneSettings = useMemo(
    () => ({
      layerLimit: 4,
      lighting: stageLighting,
      lightMotion: prefersReduced ? undefined : smoothLight,
    }),
    [smoothLight, prefersReduced]
  );

  return (
    <figure
      className={`relative rounded-[22px] bg-[#010B06] border border-[#A4C7B5]/15 shadow-[0_44px_120px_rgba(1,11,6,0.96),inset_0_1px_0_rgba(214,247,232,0.12)] overflow-hidden text-left ${
        wide ? "w-full" : ""
      }`}
      aria-label="Interactive Business OS workspace demonstration"
      data-optical-capture="box"
    >
      {/* Top Window Bar */}
      <div
        className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-[#A4C7B5]/10 bg-[#010B06]"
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
            className="hidden sm:inline text-[11px] font-mono text-[#A4C7B5] border-l border-[#A4C7B5]/15 pl-2.5 truncate"
            data-optical-capture="text"
          >
            Business OS · Live preview
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span
            className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-mono text-[#A4C7B5]"
            data-optical-capture="text"
          >
            <ShieldCheck size={12} className="text-[#10B981]" />
            Private workspace
          </span>
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#34D399]"
            data-optical-capture="text"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            Online
          </span>
        </div>
      </div>

      {/* Main Spatial Cockpit Grid (Tonal surface layering instead of uniform green borders) */}
      <div
        className={`grid grid-cols-1 ${
          wide ? "lg:grid-cols-12" : ""
        } bg-[#02110A]`}
      >
        {/* Left Navigation Rail */}
        <div
          className={
            wide
              ? "lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#A4C7B5]/10 bg-[#010B06]/85 p-2.5 sm:p-3.5 flex lg:flex-col gap-1 overflow-x-auto"
              : "border-b border-[#A4C7B5]/10 bg-[#010B06]/85 px-3 py-2.5 flex items-center gap-1.5 overflow-x-auto"
          }
          role="tablist"
          aria-label="Workspace modules"
        >
          {wide && (
            <p className="hidden lg:block px-2.5 py-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-[#4E9D77]">
              Workspace Modules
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
                className={`relative flex items-center gap-2.5 px-3.5 py-2.5 min-h-[44px] lg:min-h-0 lg:py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  isSelected
                    ? "text-[#FAFAFA]"
                    : "text-[#A4C7B5] hover:text-[#FAFAFA] hover:bg-[#071D13]/45"
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId={wide ? "pw-rail-wide" : "pw-rail-compact"}
                    transition={spatialMotion.indicator}
                    className="absolute inset-0 rounded-xl bg-[#071D13] shadow-[inset_0_1px_0_rgba(214,247,232,0.12)]"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  size={14}
                  className={`relative z-10 ${isSelected ? "text-[#34D399]" : "text-[#4E9D77]"}`}
                />
                <span className="relative z-10">{mod.label}</span>
              </button>
            );
          })}
        </div>

        {/* Center Active Module Stage */}
        <div
          className={
            wide
              ? "lg:col-span-6 p-4 sm:p-6 flex flex-col justify-between min-h-[295px] sm:min-h-[325px] bg-[#02110A]"
              : "p-4 sm:p-5 flex flex-col justify-between min-h-[280px] bg-[#02110A]"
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
                    className="rounded-xl bg-[#010B06]/90 shadow-[inset_0_1px_0_rgba(214,247,232,0.06)] p-4 space-y-3"
                    data-optical-capture="box"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-full bg-[#0C3A22] text-[#D6F7E8] text-[11px] font-mono grid place-items-center">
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
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                          humanTakeover
                            ? "bg-[#10B981]/20 text-[#D6F7E8] shadow-[inset_0_0_0_1px_rgba(52,211,153,0.45)]"
                            : "bg-[#071D13] text-[#A4C7B5] hover:text-[#FAFAFA]"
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
                        className="rounded-xl bg-[#071D13]/85 px-3.5 py-2.5 text-[#E3F3E8] max-w-[92%]"
                        data-optical-capture="box"
                      >
                        <span data-optical-capture="text">
                          Could I move Friday&apos;s consultation to 14:30?
                        </span>
                      </div>
                      <div
                        className="rounded-xl bg-[#042515] px-3.5 py-2.5 text-[#D6F7E8] ml-auto max-w-[92%] shadow-[inset_0_1px_0_rgba(52,211,153,0.18)]"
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
                          Friday at 14:30 is open on Maya&apos;s calendar. Shall I reserve that slot for you?
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {index === 1 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    className="rounded-xl bg-[#010B06]/90 shadow-[inset_0_1px_0_rgba(214,247,232,0.06)] p-4 space-y-2.5"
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
                      <div className="flex justify-between gap-2 border-t border-[#A4C7B5]/10 pt-1.5">
                        <dt className="text-[#A4C7B5]">Knowledge</dt>
                        <dd className="text-[#FAFAFA]">Services &amp; Hours</dd>
                      </div>
                      <div className="flex justify-between gap-2 border-t border-[#A4C7B5]/10 pt-1.5">
                        <dt className="text-[#A4C7B5]">Permissions</dt>
                        <dd className="text-[#FAFAFA]">Check slots, Draft</dd>
                      </div>
                      <div className="flex justify-between gap-2 border-t border-[#A4C7B5]/10 pt-1.5">
                        <dt className="text-[#A4C7B5]">Handoff</dt>
                        <dd className="text-[#FAFAFA]">Billing &amp; special care</dd>
                      </div>
                    </dl>
                  </div>
                  <div
                    className="rounded-xl bg-[#042515]/90 shadow-[inset_0_1px_0_rgba(52,211,153,0.16)] p-4 space-y-2"
                    data-optical-capture="box"
                  >
                    <div
                      className="flex items-center gap-1.5 text-[11px] font-mono text-[#D6F7E8]"
                      data-optical-capture="text"
                    >
                      <Sparkles size={13} className="text-[#34D399]" />
                      <span>AI Playground · Safe preview</span>
                    </div>
                    <p
                      className="text-xs text-[#A4C7B5] leading-relaxed"
                      data-optical-capture="text"
                    >
                      Test instructions and booking replies against your business docs without changing any live calendar or customer records.
                    </p>
                  </div>
                </div>
              )}

              {index === 2 && (
                <div
                  className="rounded-xl bg-[#010B06]/90 shadow-[inset_0_1px_0_rgba(214,247,232,0.06)] p-4 space-y-3"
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
                        High-fit client · Opted in to updates
                      </p>
                    </div>
                    <span
                      className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[#0C3A22] text-[#D6F7E8]"
                      data-optical-capture="text"
                    >
                      Booked stage
                    </span>
                  </div>
                  <ol className="space-y-2 border-l border-[#A4C7B5]/20 pl-3 text-xs">
                    <li>
                      <span className="font-mono text-[10px] text-[#4E9D77] mr-2">
                        09:40
                      </span>
                      <span className="text-[#E3F3E8]" data-optical-capture="text">
                        Enquiry received via Website Chat
                      </span>
                    </li>
                    <li>
                      <span className="font-mono text-[10px] text-[#4E9D77] mr-2">
                        09:42
                      </span>
                      <span className="text-[#E3F3E8]" data-optical-capture="text">
                        Matched to returning customer record
                      </span>
                    </li>
                    <li>
                      <span className="font-mono text-[10px] text-[#4E9D77] mr-2">
                        09:44
                      </span>
                      <span className="text-[#E3F3E8]" data-optical-capture="text">
                        Follow-up assigned to Maya
                      </span>
                    </li>
                  </ol>
                </div>
              )}

              {index === 3 && (
                <div
                  className="rounded-xl bg-[#010B06]/90 shadow-[inset_0_1px_0_rgba(214,247,232,0.06)] p-4 space-y-2"
                  data-optical-capture="box"
                >
                  {[
                    ["Trigger", "Appointment completed in workspace"],
                    ["Condition", "Customer opted in to follow-ups"],
                    ["Action", "Send post-visit message & update stage"],
                  ].map(([step, desc], i) => (
                    <div
                      key={step}
                      className="flex items-center justify-between gap-3 rounded-lg bg-[#071D13]/75 px-3 py-2 text-xs"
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
                  className="rounded-xl bg-[#010B06]/90 shadow-[inset_0_1px_0_rgba(214,247,232,0.06)] p-4 space-y-2.5"
                  data-optical-capture="box"
                >
                  <div className="flex items-center justify-between text-xs border-b border-[#A4C7B5]/10 pb-2">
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
                          Jamie Lee · No calendar conflicts
                        </p>
                      </div>
                    </div>
                    <CheckCircle2 size={16} className="text-[#10B981]" />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#A4C7B5]/10 text-[11px] text-[#A4C7B5]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck size={13} className="text-[#34D399]" />
                      Real-time slot check
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Check size={12} className="text-[#34D399]" />
                      Intake form linked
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
          <aside className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-[#A4C7B5]/10 bg-[#010B06]/75 p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#4E9D77]">
                Linked Context
              </p>
              <dl className="space-y-3 text-xs">
                <div className="border-t border-[#A4C7B5]/10 pt-2.5">
                  <dt className="text-[10px] font-mono uppercase text-[#A4C7B5]">
                    Customer
                  </dt>
                  <dd className="mt-0.5 text-[#FAFAFA]" data-optical-capture="text">
                    {active.context.customer}
                  </dd>
                </div>
                <div className="border-t border-[#A4C7B5]/10 pt-2.5">
                  <dt className="text-[10px] font-mono uppercase text-[#A4C7B5]">
                    AI Role
                  </dt>
                  <dd className="mt-0.5 text-[#FAFAFA]" data-optical-capture="text">
                    {active.context.worker}
                  </dd>
                </div>
                <div className="border-t border-[#A4C7B5]/10 pt-2.5">
                  <dt className="text-[10px] font-mono uppercase text-[#A4C7B5]">
                    Schedule
                  </dt>
                  <dd className="mt-0.5 text-[#FAFAFA]" data-optical-capture="text">
                    {active.context.calendar}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl bg-[#071D13]/75 shadow-[inset_0_1px_0_rgba(214,247,232,0.08)] p-3">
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

      {/* Multilayer WebGL Volumetric Optical Control Stage */}
      <OpticalScene
        className="border-t border-[#A4C7B5]/12 min-h-[86px]"
        settings={sceneSettings}
        backdrop={
          <OpticalBackdrop
            label="Workspace optical depth stage"
            className="overflow-hidden"
          >
            <div
              className="min-h-[86px] px-5 py-3.5 flex items-center justify-between gap-4 bg-[#010B06]"
              data-optical-capture="box"
            >
              <div className="flex items-center gap-2.5">
                {walkthroughModules.map((mod, idx) => (
                  <span
                    key={mod.id}
                    className={`rounded-full transition-all ${
                      idx === index
                        ? "h-5 w-14 bg-[#10B981]/65 shadow-[0_0_24px_rgba(16,185,129,0.5)]"
                        : "h-4 w-5 bg-[#071D13]"
                    }`}
                    data-optical-capture="box"
                  />
                ))}
              </div>
              <div className="flex items-center gap-3">
                <span
                  className="h-6 w-28 rounded-full bg-[#0C3A22]"
                  data-optical-capture="box"
                />
                <span
                  className="h-5 w-12 rounded-full bg-[#1E623D]"
                  data-optical-capture="box"
                />
              </div>
            </div>
          </OpticalBackdrop>
        }
      >
        <div className="min-h-[86px] px-4 sm:px-6 py-3 flex items-center justify-center">
          <OpticalSurface
            as="div"
            optics={{
              material: baseGlass,
              shape: "slab",
              layer: 1,
              elevation: 18,
              radius: 18,
              clearCenter: true,
              interactive: true,
              motion: prefersReduced ? undefined : dockMotion,
            }}
            className="w-full rounded-[18px] px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-3 pointer-events-auto"
          >
            <OpticalSurface
              as="div"
              optics={{
                material: midLensGlass,
                shape: "capsule",
                layer: 2,
                elevation: 30,
                clearCenter: true,
                motion: prefersReduced ? undefined : dockMotion,
              }}
              className="px-3.5 py-1.5 rounded-full text-[11px] font-mono text-[#E3F3E8]"
            >
              <span data-optical-label="">{active.subtitle}</span>
            </OpticalSurface>

            <OpticalSurface
              as="div"
              optics={{
                material: topLensGlass,
                shape: "capsule",
                layer: 3,
                elevation: 44,
                clearCenter: true,
                interactive: true,
                motion: prefersReduced ? undefined : dockMotion,
              }}
              className="rounded-full p-0.5"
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
                <span className="font-mono text-[#D6F7E8]">
                  {index + 1} / {walkthroughModules.length}
                </span>
                <span>Next module</span>
                <ArrowRight size={14} />
              </button>
            </OpticalSurface>
          </OpticalSurface>
        </div>
      </OpticalScene>
    </figure>
  );
}

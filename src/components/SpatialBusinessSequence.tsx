"use client";

import { usePublicReducedMotion } from "./PublicMotion";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import {
  ArrowRight,
  Bot,
  CalendarDays,
  CheckCircle2,
  CircleUserRound,
  GitBranch,
  Inbox,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { OpticalScene } from "./optical/OpticalScene";
import { OpticalBackdrop } from "./optical/OpticalBackdrop";
import { OpticalSurface } from "./optical/OpticalSurface";
import { opticalMaterials, type OpticalMaterial } from "@/lib/optical/materials";
import { MOTION_EASINGS, MOTION_SPRINGS } from "@/lib/motion/MotionConfig";
import type { OpticalMotionChannels } from "@/lib/motion/spatial";

const sequenceStages = [
  {
    code: "A",
    label: "Unified workspace",
    title: "Every core operation starts in one connected workspace.",
    detail:
      "Inbox, AI workers, CRM profiles, automated follow-ups, and team calendars operate over shared customer data instead of stitched point tools.",
    href: "/product",
    cta: "Explore Business OS",
  },
  {
    code: "B",
    label: "Spatial separation",
    title: "See how every customer layer connects across depth.",
    detail:
      "Inbound threads, AI reasoning, customer timelines, and live scheduling operate together so every step passes context forward without manual copying.",
    href: "/how-it-works",
    cta: "See workflow progression",
  },
  {
    code: "C",
    label: "Customer conversation",
    title: "An enquiry arrives in your shared queue.",
    detail:
      "Messages from website chat, email, and supported social channels enter the Unified Inbox with live thread history and instant visibility.",
    href: "/ai-customer-support",
    cta: "Explore Unified Inbox",
  },
  {
    code: "D",
    label: "AI assistance",
    title: "Trained AI drafts the reply while staff keep full control.",
    detail:
      "Your Front-Desk Receptionist references approved business docs and checks calendar slots—and any teammate can take over with one click.",
    href: "/ai-agents",
    cta: "Explore AI Workforce",
  },
  {
    code: "E",
    label: "Connected context",
    title: "Full customer history & consent sit right beside the thread.",
    detail:
      "StarX Flow links returning client visits, deal stage, and recorded opt-in permissions automatically inside the CRM record.",
    href: "/features#customers",
    cta: "Explore CRM & Leads",
  },
  {
    code: "F",
    label: "Operational outcome",
    title: "Real slot reservation, intake form, and follow-up.",
    detail:
      "The confirmed booking syncs against connected Google or Outlook calendars while triggering digital intake and post-visit follow-up workflows.",
    href: "/business-workflow-automation",
    cta: "Explore Automation",
  },
  {
    code: "G",
    label: "Convergence",
    title: "Closed-loop operations returned to one calm overview.",
    detail:
      "Every conversation, booking, CRM update, and team task settles cleanly into the workspace audit trail ready for the next customer.",
    href: "/signup",
    cta: "Start 14-day free trial",
  },
] as const;

const dockGlass: OpticalMaterial = {
  ...opticalMaterials["Architectural Glass"],
  absorption: "obsidian-black",
  ior: 1.46,
  thickness: 20,
  density: 0.22,
  roughness: 0.13,
  transmission: 0.84,
  reflection: 0.42,
  curvature: 0.16,
  lighting: 0.56,
  environment: 0.42,
  dispersion: 0.005,
  refraction: 1.44,
};

const dockAccentGlass: OpticalMaterial = {
  ...opticalMaterials["Crystal Glass"],
  absorption: "obsidian-black",
  ior: 1.48,
  thickness: 22,
  density: 0.14,
  roughness: 0.09,
  transmission: 0.88,
  reflection: 0.48,
  curvature: 0.24,
  lighting: 0.62,
  environment: 0.45,
  dispersion: 0.006,
  refraction: 1.62,
};

const stageLighting = {
  key: 0.52,
  rim: 0.58,
  bounce: 0.18,
  ambient: 0.36,
  azimuth: -0.58,
  caustics: 0.0,
};

export function SpatialBusinessSequence() {
  const trackRef = useRef<HTMLDivElement>(null);
  const reduced = usePublicReducedMotion();

  const scrollLayout = "(min-width: 1024px) and (min-height: 740px)";
  const [activeStageIndex, setActiveStageIndex] = useState(0);
  const [takeoverDemo, setTakeoverDemo] = useState(false);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start start", "end end"],
  });

  const smooth = useSpring(scrollYProgress, {
    stiffness: 145,
    damping: 25,
    mass: 0.8,
  });

  // Update active stage discretely (no per-frame React re-renders)
  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (reduced || !window.matchMedia(scrollLayout).matches) return;
    const idx = Math.min(
      sequenceStages.length - 1,
      Math.max(0, Math.floor(latest * sequenceStages.length * 0.999))
    );
    setActiveStageIndex((prev) => (prev === idx ? prev : idx));
  });

  // Smooth compositor transforms across the 7 scroll stages (A..G)
  const stops = [0, 0.16, 0.33, 0.5, 0.67, 0.84, 1];

  // Outer stage architectural 3D tilt (settles calmly to 0 on A & G convergence)
  const stageRotateX = useTransform(smooth, stops, [0, 2.6, 1.8, 0.8, -1.2, -1.8, 0]);
  const stageRotateY = useTransform(smooth, stops, [0, -3.5, 2.2, 0.6, -2.2, 2.4, 0]);
  const stageScale = useTransform(smooth, stops, [1, 0.96, 1.01, 1.015, 1.01, 1.015, 1]);

  // Plane 1: Unified Inbox (left -> forward on C, settles back on G)
  const inboxX = useTransform(smooth, stops, [0, -18, 0, -10, -14, -8, 0]);
  const inboxY = useTransform(smooth, stops, [0, -8, -4, 4, 8, 6, 0]);
  const inboxZ = useTransform(smooth, stops, [0, -10, 20, -5, -8, -8, 0]);
  const inboxScale = useTransform(smooth, stops, [1, 0.98, 1.03, 0.99, 0.97, 0.97, 1]);

  // Plane 2: AI Receptionist & Reasoning (center focal -> prominent on D)
  const aiY = useTransform(smooth, stops, [0, -2, 8, -6, 4, 2, 0]);
  const aiZ = useTransform(smooth, stops, [0, -6, -8, 20, -6, -6, 0]);
  const aiScale = useTransform(smooth, stops, [1, 0.99, 0.98, 1.035, 0.99, 0.99, 1]);

  // Plane 3: CRM Context (foreground on E)
  const crmX = useTransform(smooth, stops, [0, 16, 10, 6, 0, -4, 0]);
  const crmY = useTransform(smooth, stops, [0, 6, 8, 6, -4, 4, 0]);
  const crmZ = useTransform(smooth, stops, [0, -8, -8, -6, 20, -6, 0]);
  const crmScale = useTransform(smooth, stops, [1, 0.98, 0.97, 0.985, 1.035, 0.99, 1]);

  // Plane 4: Calendar & Workflow Outcome (foreground on F -> converges cleanly on G)
  const opsY = useTransform(smooth, stops, [0, 14, 10, 6, 4, -6, 0]);
  const opsZ = useTransform(smooth, stops, [0, -8, -8, -6, -6, 20, 0]);
  const opsScale = useTransform(smooth, stops, [1, 0.98, 0.97, 0.98, 0.99, 1.035, 1]);

  // WebGL Optical Engine continuous MotionValue channels (zero re-render cost)
  const optCurvature = useTransform(smooth, stops, [0.16, 0.26, 0.2, 0.24, 0.21, 0.25, 0.16]);
  const optThickness = useTransform(smooth, stops, [20, 28, 22, 26, 23, 27, 20]);
  const lightAzimuth = useTransform(smooth, [0, 1], [-0.45, 0.75]);
  const progressBarScaleY = useTransform(smooth, [0, 1], [0.08, 1]);

  const dockMotion = useMemo<OpticalMotionChannels>(
    () => ({
      curvature: optCurvature,
      thickness: optThickness,
    }),
    [optCurvature, optThickness]
  );

  const sceneSettings = useMemo(
    () => ({
      layerLimit: 4,
      lighting: stageLighting,
      lightMotion: reduced ? undefined : lightAzimuth,
    }),
    [lightAzimuth, reduced]
  );

  const jumpToStage = (idx: number) => {
    setActiveStageIndex(idx);
    if (!trackRef.current || reduced || !window.matchMedia(scrollLayout).matches) return;
    const rect = trackRef.current.getBoundingClientRect();
    const absoluteTop = window.scrollY + rect.top;
    const scrollable = Math.max(0, trackRef.current.offsetHeight - window.innerHeight);
    const ratio = idx / Math.max(1, sequenceStages.length - 1);
    window.scrollTo({
      top: Math.round(absoluteTop + scrollable * ratio),
      behavior: "smooth",
    });
  };

  const active = sequenceStages[activeStageIndex];

  return (
    <section
      id="business-os-sequence"
      ref={trackRef}
      data-scroll-motion={reduced ? "off" : "on"}
      className="relative border-b border-[#0D4729]/70 bg-[#02110A]"
      data-optical-capture="box"
      aria-label="Business OS architectural flow sequence"
    >
      <div className="sx-wrap py-20 sm:py-24 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* LEFT EDITORIAL & INTERACTIVE STAGE INDEX */}
          <div className="lg:col-span-5 space-y-6">
            <div className="sx-eyebrow" data-optical-capture="text">
              <span className="sx-eyebrow-rule" />
              <span>Connected Architecture</span>
            </div>

            <h2 className="sx-display-lg" data-optical-capture="text">
              More than a chatbot.{" "}
              <span className="sx-serif-italic">One operational spine.</span>
            </h2>

            <p className="sx-body" data-optical-capture="text">
              Scroll to separate each Business OS layer—or select any stage
              below to inspect how a customer enquiry flows from initial message
              to verified outcome.
            </p>

            {/* Stage A-G Quick Switcher & Progress Spine */}
            <div className="flex gap-4 pt-1">
              <div
                aria-hidden="true"
                className="hidden lg:block relative w-px bg-[#0D4729] shrink-0 overflow-hidden my-1"
              >
                <motion.div
                  className="absolute inset-x-0 top-0 bottom-0 bg-[#34D399] origin-top"
                  style={
                    reduced
                      ? { scaleY: 1 }
                      : { scaleY: progressBarScaleY }
                  }
                />
              </div>

              <div className="w-full space-y-2">
                <div
                  className="flex flex-wrap gap-1.5"
                  role="tablist"
                  aria-label="Business OS flow stages"
                >
                  {sequenceStages.map((stage, idx) => {
                    const isActive = idx === activeStageIndex;
                    return (
                      <button
                        key={stage.code}
                        type="button"
                        role="tab"
                        id={`sequence-tab-${idx}`}
                        aria-controls="sequence-panel"
                        tabIndex={isActive ? 0 : -1}
                        onKeyDown={(event) => {
                          const count = sequenceStages.length;
                          const next = { ArrowRight: (idx + 1) % count, ArrowLeft: (idx + count - 1) % count, Home: 0, End: count - 1 }[event.key];
                          if (next === undefined) return;
                          event.preventDefault();
                          document.getElementById(`sequence-tab-${next}`)?.focus({ preventScroll: true });
                          jumpToStage(next);
                        }}
                        aria-selected={isActive}
                        onClick={() => jumpToStage(idx)}
                        className={`relative px-2.5 py-1.5 rounded-lg text-[11px] font-mono transition-colors cursor-pointer ${
                          isActive
                            ? "text-[#010B06] font-semibold"
                            : "bg-[#010B06]/80 border border-[#0D4729] text-[#A4C7B5] hover:text-[#FAFAFA]"
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId={reduced ? undefined : "seq-stage-pill"}
                            transition={MOTION_SPRINGS.navPill}
                            className="absolute inset-0 rounded-lg bg-[#D6F7E8]"
                            aria-hidden="true"
                          />
                        )}
                        <span className="relative z-10">
                          {stage.code} · {stage.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Active Stage Narrative Card */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={active.code}
                    id="sequence-panel"
                    role="tabpanel"
                    aria-labelledby={`sequence-tab-${activeStageIndex}`}
                    initial={reduced ? false : { opacity: 0.72, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? undefined : { opacity: 0.65, y: -4 }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { duration: 0.22, ease: MOTION_EASINGS.snappy }
                    }
                    className="rounded-xl bg-[#010B06]/85 border border-[#A4C7B5]/14 p-4 space-y-2.5 shadow-[inset_0_1px_0_rgba(214,247,232,0.06)]"
                    data-optical-capture="box"
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#34D399]">
                      <span>
                        STAGE {active.code} / G · {active.label.toUpperCase()}
                      </span>
                      <span className="text-[#4E9D77]">
                        {activeStageIndex + 1} of 7
                      </span>
                    </div>
                    <h3
                      className="text-base font-medium text-[#FAFAFA] leading-snug"
                      data-optical-capture="text"
                    >
                      {active.title}
                    </h3>
                    <p
                      className="text-xs sm:text-sm text-[#A4C7B5] leading-relaxed"
                      data-optical-capture="text"
                    >
                      {active.detail}
                    </p>
                    <Link href={active.href} className="sx-text-action text-xs pt-0.5">
                      <span>{active.cta}</span>
                      <ArrowRight size={14} />
                    </Link>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* RIGHT 3D SPATIAL LAYER COMPOSITION & WEBGL OPTICAL DOCK */}
          <div className="lg:col-span-7" style={{ perspective: "1300px" }}>
            <motion.div
              style={
                reduced
                  ? undefined
                  : {
                      rotateX: stageRotateX,
                      rotateY: stageRotateY,
                      scale: stageScale,
                      transformStyle: "preserve-3d",
                    }
              }
              className="rounded-[22px] bg-[#010B06] border border-[#A4C7B5]/15 shadow-[0_38px_100px_rgba(1,11,6,0.95),inset_0_1px_0_rgba(214,247,232,0.12)] overflow-hidden"
              data-optical-capture="box"
            >
              {/* Atmospheric Light Gradient Floor */}
              <div
                className="p-4 sm:p-5 space-y-3"
                style={{
                  backgroundImage:
                    "radial-gradient(ellipse 65% 50% at 50% 0%, rgba(12, 58, 34, 0.28), transparent 72%)",
                }}
              >
                {/* Row 1: Converging Customer Channels -> Unified Inbox + AI Receptionist */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 perspective-[1200px]">
                  {/* Plane 1: Unified Inbox (Emphasized at Stage C) */}
                  <motion.div
                    style={
                      reduced
                        ? undefined
                        : { x: inboxX, y: inboxY, z: inboxZ, scale: inboxScale }
                    }
                    className={`rounded-xl p-3.5 transition-shadow duration-300 ${
                      activeStageIndex === 2
                        ? "bg-[#042515] ring-1 ring-[#34D399]/60 shadow-[0_16px_40px_rgba(1,11,6,0.85)]"
                        : "bg-[#02110A] border border-[#A4C7B5]/12"
                    }`}
                    data-optical-capture="box"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#A4C7B5]/10">
                      <div className="flex items-center gap-2">
                        <Inbox size={14} className="text-[#34D399]" />
                        <span className="text-[11px] font-mono uppercase tracking-wider text-[#D6F7E8]">
                          01 · Unified Inbox
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-[#4E9D77]">
                        Web · Email · Social
                      </span>
                    </div>
                    <div className="mt-2.5 space-y-2 text-xs">
                      <div className="rounded-lg bg-[#010B06]/90 px-3 py-2 text-[#E3F3E8]">
                        <p className="text-[10px] font-mono text-[#A4C7B5] mb-0.5">
                          Jamie Lee · Website Chat
                        </p>
                        <p data-optical-capture="text">
                          Could I move Friday&apos;s consultation to 14:30?
                        </p>
                      </div>
                    </div>
                  </motion.div>

                  {/* Plane 2: AI Workforce & Takeover (Emphasized at Stage D) */}
                  <motion.div
                    style={reduced ? undefined : { y: aiY, z: aiZ, scale: aiScale }}
                    className={`rounded-xl p-3.5 transition-shadow duration-300 ${
                      activeStageIndex === 3
                        ? "bg-[#042515] ring-1 ring-[#34D399]/60 shadow-[0_16px_40px_rgba(1,11,6,0.85)]"
                        : "bg-[#02110A] border border-[#A4C7B5]/12"
                    }`}
                    data-optical-capture="box"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#A4C7B5]/10">
                      <div className="flex items-center gap-2">
                        <Bot size={14} className="text-[#34D399]" />
                        <span className="text-[11px] font-mono uppercase tracking-wider text-[#D6F7E8]">
                          02 · AI Assistance
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTakeoverDemo((p) => !p)}
                        aria-pressed={takeoverDemo}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#071D13] border border-[#1E623D] text-[#D6F7E8] hover:border-[#34D399] cursor-pointer"
                      >
                        <UserCheck size={11} />
                        <span>{takeoverDemo ? "Staff active" : "Take over"}</span>
                      </button>
                    </div>
                    <div className="mt-2.5 text-xs">
                      <div className="rounded-lg bg-[#071D13]/90 px-3 py-2 text-[#D6F7E8]">
                        <p className="text-[10px] font-mono text-[#34D399] mb-0.5">
                          {takeoverDemo
                            ? "Human staff reviewing reply"
                            : "Grounded in Services & Calendar"}
                        </p>
                        <p data-optical-capture="text">
                          Friday 14:30 is open on Maya&apos;s calendar. Ready to confirm.
                        </p>
                      </div>
                    </div>
                  </motion.div>
                </div>

                {/* Structural Relationship Bridge */}
                <div
                  aria-hidden="true"
                  className="hidden sm:flex items-center justify-between px-6 py-0.5 text-[10px] font-mono text-[#4E9D77]"
                >
                  <span>Enquiry linked</span>
                  <span className="h-px flex-1 mx-4 bg-[#1E623D]/70" />
                  <span>Context verified</span>
                  <span className="h-px flex-1 mx-4 bg-[#1E623D]/70" />
                  <span>Calendar synced</span>
                </div>

                {/* Row 2: Connected CRM Record -> Operational Outcome */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 perspective-[1200px]">
                  {/* Plane 3: CRM Context (Emphasized at Stage E) */}
                  <motion.div
                    style={
                      reduced
                        ? undefined
                        : { x: crmX, y: crmY, z: crmZ, scale: crmScale }
                    }
                    className={`rounded-xl p-3.5 transition-shadow duration-300 ${
                      activeStageIndex === 4
                        ? "bg-[#042515] ring-1 ring-[#34D399]/60 shadow-[0_16px_40px_rgba(1,11,6,0.85)]"
                        : "bg-[#02110A] border border-[#A4C7B5]/12"
                    }`}
                    data-optical-capture="box"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#A4C7B5]/10">
                      <div className="flex items-center gap-2">
                        <CircleUserRound size={14} className="text-[#34D399]" />
                        <span className="text-[11px] font-mono uppercase tracking-wider text-[#D6F7E8]">
                          03 · CRM Profile
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-[#34D399]">
                        Opted in
                      </span>
                    </div>
                    <dl className="mt-2.5 space-y-1 text-xs">
                      <div className="flex justify-between">
                        <dt className="text-[#A4C7B5]">Client history</dt>
                        <dd className="text-[#FAFAFA]">3 prior visits</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[#A4C7B5]">Preferred specialist</dt>
                        <dd className="text-[#FAFAFA]">Maya (Stylist)</dd>
                      </div>
                    </dl>
                  </motion.div>

                  {/* Plane 4: Calendar & Workflow Outcome (Emphasized at Stage F) */}
                  <motion.div
                    style={reduced ? undefined : { y: opsY, z: opsZ, scale: opsScale }}
                    className={`rounded-xl p-3.5 transition-shadow duration-300 ${
                      activeStageIndex === 5
                        ? "bg-[#042515] ring-1 ring-[#34D399]/60 shadow-[0_16px_40px_rgba(1,11,6,0.85)]"
                        : "bg-[#02110A] border border-[#A4C7B5]/12"
                    }`}
                    data-optical-capture="box"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#A4C7B5]/10">
                      <div className="flex items-center gap-2">
                        <CalendarDays size={14} className="text-[#34D399]" />
                        <span className="text-[11px] font-mono uppercase tracking-wider text-[#D6F7E8]">
                          04 · Operations Outcome
                        </span>
                      </div>
                      <CheckCircle2 size={14} className="text-[#10B981]" />
                    </div>
                    <dl className="mt-2.5 space-y-1 text-xs">
                      <div className="flex justify-between">
                        <dt className="text-[#A4C7B5]">Appointment</dt>
                        <dd className="text-[#FAFAFA]">Fri 14:30 · Confirmed</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[#A4C7B5]">Follow-up &amp; intake</dt>
                        <dd className="text-[#34D399] inline-flex items-center gap-1">
                          <ShieldCheck size={12} />
                          <span>Synced &amp; queued</span>
                        </dd>
                      </div>
                    </dl>
                  </motion.div>
                </div>
              </div>

              {/* Scroll-Driven Dynamic WebGL Optical Sequence Bar */}
              <OpticalScene
                className="border-t border-[#A4C7B5]/12 min-h-[68px]"
                settings={sceneSettings}
                backdrop={
                  <OpticalBackdrop
                    label="Scroll choreography optical depth backdrop"
                    className="overflow-hidden"
                  >
                    <div
                      className="min-h-[68px] px-5 py-3 flex items-center justify-between gap-3 bg-[#010B06]"
                      data-optical-capture="box"
                    >
                      <div className="flex items-center gap-2">
                        {sequenceStages.map((s, idx) => (
                          <span
                            key={s.code}
                            className={`rounded-full transition-all ${
                              idx === activeStageIndex
                                ? "h-4 w-12 bg-[#10B981]/75"
                                : "h-3 w-4 bg-[#071D13]"
                            }`}
                            data-optical-capture="box"
                          />
                        ))}
                      </div>
                      <span
                        className="h-4 w-24 rounded-full bg-[#0C3A22]"
                        data-optical-capture="box"
                      />
                    </div>
                  </OpticalBackdrop>
                }
              >
                <div className="min-h-[68px] px-4 py-2.5 flex items-center">
                  <OpticalSurface
                    as="div"
                    optics={{
                      material: dockGlass,
                      shape: "slab",
                      layer: 1,
                      elevation: 18,
                      radius: 16,
                      clearCenter: true,
                      motion: reduced ? undefined : dockMotion,
                    }}
                    className="w-full rounded-2xl px-3.5 py-2 flex items-center justify-between gap-3 pointer-events-auto"
                  >
                    <span
                      className="inline-flex items-center gap-2 text-[11px] font-mono text-[#E3F3E8]"
                      data-optical-label=""
                    >
                      <GitBranch size={13} className="text-[#34D399]" />
                      <span>
                        Stage {active.code} · {active.label}
                      </span>
                    </span>

                    <OpticalSurface
                      as="div"
                      optics={{
                        material: dockAccentGlass,
                        shape: "capsule",
                        layer: 2,
                        elevation: 32,
                        clearCenter: true,
                        motion: reduced ? undefined : dockMotion,
                      }}
                      className="rounded-full px-3 py-1 text-[11px] font-mono text-[#D6F7E8]"
                    >
                      <span>{activeStageIndex === 6 ? "Unified" : "Live flow"}</span>
                    </OpticalSurface>
                  </OpticalSurface>
                </div>
              </OpticalScene>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}

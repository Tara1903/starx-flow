"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { motion, useScroll, useSpring, useTransform } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  Lock,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";
import { ProductWalkthrough } from "./ProductWalkthrough";
import { SpatialBusinessSequence } from "./SpatialBusinessSequence";
import { ArchitecturalRule, EditorialReveal, MagneticAction, usePublicReducedMotion } from "./PublicMotion";
import { MOTION_EASINGS, MOTION_SPRINGS } from "@/lib/motion/MotionConfig";
import { CANONICAL_PLANS } from "@/lib/plans";

type EcosystemGroup = "All" | "Available" | "Meta Authorization" | "Calendars & Billing";

const ecosystemRows = [
  {
    name: "Website Chat Widget",
    category: "Direct Channel",
    group: "Available" as const,
    status: "Available",
    detail: "Embeddable website chat widget with continuous guest history and instant inbox routing.",
  },
  {
    name: "Business Email",
    category: "Email Messaging",
    group: "Available" as const,
    status: "Available",
    detail: "Verified inbound email intake and workspace-scoped staff replies with delivery receipts.",
  },
  {
    name: "Gemini & NVIDIA AI",
    category: "AI Runtime",
    group: "Available" as const,
    status: "Available",
    detail: "Grounded business knowledge answers, verified scheduling actions, and Playground testing.",
  },
  {
    name: "Google Calendar & Microsoft Outlook",
    category: "Scheduling Sync",
    group: "Calendars & Billing" as const,
    status: "Available",
    detail: "Real-time calendar availability checks, double-booking prevention, and cancellation sync.",
  },
  {
    name: "WhatsApp, Instagram & Messenger",
    category: "Meta Messaging",
    group: "Meta Authorization" as const,
    status: "Subject to Meta approval",
    detail: "Official Meta business messaging requiring workspace authorization and Meta approval.",
  },
  {
    name: "Subscriptions & Billing",
    category: "Billing & Plans",
    group: "Calendars & Billing" as const,
    status: "Merchant of Record",
    detail: "Monthly and annual USD subscription plans with automatic workspace access via Creem.",
  },
] as const;

export function StarXFlowLanding() {
  const [ecoFilter, setEcoFilter] = useState<EcosystemGroup>("All");
  const heroRef = useRef<HTMLElement>(null);
  const mobileSectionRef = useRef<HTMLElement>(null);
  const prefersReduced = usePublicReducedMotion();

  // Hero scroll transition: gentle depth recede + subtle perspective pivot
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroSmooth = useSpring(heroScroll, { stiffness: 140, damping: 24, mass: 0.7 });
  const heroStageScale = useTransform(heroSmooth, [0, 1], [1, 0.965]);
  const heroStageRotateX = useTransform(heroSmooth, [0, 1], [0, 2.8]);
  const heroStageY = useTransform(heroSmooth, [0, 1], [0, 28]);
  const heroGlowScale = useTransform(heroSmooth, [0, 1], [1, 1.12]);

  // Mobile Companion scroll parallax (3D perspective device frame)
  const { scrollYProgress: mobileScroll } = useScroll({
    target: mobileSectionRef,
    offset: ["start end", "end start"],
  });
  const mobileSmooth = useSpring(mobileScroll, { stiffness: 130, damping: 24, mass: 0.8 });
  const phoneRotateY = useTransform(mobileSmooth, [0, 0.5, 1], [7, 0, -4]);
  const phoneRotateX = useTransform(mobileSmooth, [0, 0.5, 1], [3, 0, -2]);
  const phoneY = useTransform(mobileSmooth, [0, 1], [24, -18]);

  const filteredEcosystem =
    ecoFilter === "All"
      ? ecosystemRows
      : ecosystemRows.filter((row) => row.group === ecoFilter);

  return (
    <div className="sx-surface-obsidian">
      {/* 1. CINEMATIC PANORAMA HERO */}
      <section
        ref={heroRef}
        className="relative overflow-hidden border-b border-[#0D4729]/70 pt-8 sm:pt-28 lg:pt-32 pb-16 sm:pb-24 bg-[#010B06]"
        data-optical-capture="box"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 75% 45% at 50% 0%, rgba(12, 58, 34, 0.36), transparent 72%)",
        }}
      >
        <div className="sx-wrap space-y-10 sm:space-y-14">
          {/* Editorial Header: Immediately readable on first paint */}
          <div className="max-w-3xl mx-auto text-center space-y-5 sm:space-y-6">
            <div className="sx-eyebrow justify-center" data-optical-capture="text">
              <span className="sx-eyebrow-rule" />
              <span>AI Business Operating System</span>
            </div>

            <h1 className="sx-display-xl" data-optical-capture="text">
              The operating system
              <span className="text-[#A4C7B5] block">
                for customer operations.
              </span>
            </h1>

            <p className="sx-lead mx-auto" data-optical-capture="text">
              StarX Flow brings your shared inbox, AI workforce, CRM records,
              live calendar scheduling, and workflow automation together inside
              one dark-room Business OS.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3.5 pt-1">
              <MagneticAction href="/signup" className="sx-cta-primary">
                <span>Start 7-day free trial</span>
                <ArrowUpRight size={16} />
              </MagneticAction>
              <MagneticAction href="/demo" strength="low" className="sx-cta-secondary">
                <span>Book a demonstration</span>
                <ArrowRight size={15} />
              </MagneticAction>
            </div>
          </div>

          {/* Spatial Emergence + Scroll-Linked Perspective Centerpiece */}
          <div
            className="relative max-w-[1140px] mx-auto"
            style={{ perspective: "1400px" }}
          >
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-8 -top-8 bottom-12 rounded-[36px] opacity-80"
              style={{
                background:
                  "radial-gradient(ellipse 70% 55% at 50% 25%, rgba(16, 185, 129, 0.14), transparent 72%)",
                scale: prefersReduced ? 1 : heroGlowScale,
              }}
            />
            <motion.div
              initial={prefersReduced ? false : { opacity: 0.9 }}
              animate={{ opacity: 1 }}
              transition={
                prefersReduced
                  ? { duration: 0 }
                  : { duration: 0.55, ease: MOTION_EASINGS.premium }
              }
              style={
                prefersReduced
                  ? undefined
                  : {
                      scale: heroStageScale,
                      rotateX: heroStageRotateX,
                      y: heroStageY,
                      transformOrigin: "50% 20%",
                    }
              }
              className="relative"
            >
              <ProductWalkthrough wide />
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. SIGNATURE 7-STAGE 3D SCROLL-CONTROLLED BUSINESS OS SEQUENCE */}
      <SpatialBusinessSequence />

      {/* 3. CONNECTED ECOSYSTEM LEDGER */}
      <section
        className="py-20 sm:py-28 border-b border-[#0D4729]/70 bg-[#010B06]"
        data-optical-capture="box"
      >
        <div className="sx-wrap space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <EditorialReveal className="space-y-4 max-w-2xl">
              <div className="sx-eyebrow" data-optical-capture="text">
                <span className="sx-eyebrow-rule" />
                <span>Connected Ecosystem</span>
              </div>
              <h2 className="sx-display-lg" data-optical-capture="text">
                Channels, calendars, and billing{" "}
                <span className="text-[#A4C7B5]">honestly mapped.</span>
              </h2>
              <p className="sx-body" data-optical-capture="text">
                Direct channels and calendar synchronization work immediately,
                while Meta messaging channels remain gated on business
                authorization and Meta App Review approval.
              </p>
            </EditorialReveal>

            <div
              className="flex flex-wrap gap-1.5"
              role="tablist"
              aria-label="Filter ecosystem integrations"
            >
              {(
                [
                  "All",
                  "Available",
                  "Meta Authorization",
                  "Calendars & Billing",
                ] as const
              ).map((group) => {
                const isSelected = ecoFilter === group;
                return (
                  <button
                    key={group}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setEcoFilter(group)}
                    className={`relative px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? "text-[#010B06]"
                        : "bg-[#02110A] border border-[#0D4729] text-[#A4C7B5] hover:text-[#FAFAFA]"
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="eco-filter-pill"
                        transition={MOTION_SPRINGS.navPill}
                        className="absolute inset-0 rounded-full bg-[#D6F7E8]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{group}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-[#0D4729] border-t border-b border-[#0D4729]">
            {filteredEcosystem.map((row) => (
              <div
                key={row.name}
                className="py-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-baseline transition-colors hover:bg-[#02110A]/75 px-2 -mx-2 rounded-lg"
                data-optical-capture="box"
              >
                <div className="md:col-span-4">
                  <p
                    className="text-base font-medium text-[#FAFAFA]"
                    data-optical-capture="text"
                  >
                    {row.name}
                  </p>
                  <p
                    className="text-[11px] font-mono text-[#4E9D77] mt-0.5"
                    data-optical-capture="text"
                  >
                    {row.category}
                  </p>
                </div>
                <div className="md:col-span-5">
                  <p
                    className="text-sm text-[#A4C7B5] leading-relaxed"
                    data-optical-capture="text"
                  >
                    {row.detail}
                  </p>
                </div>
                <div className="md:col-span-3 md:text-right">
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-mono border ${
                      row.status === "Available" ||
                      row.status === "Merchant of Record"
                        ? "border-[#1E623D] bg-[#071D13] text-[#34D399]"
                        : "border-[#4E9D77]/45 bg-[#042515] text-[#D6F7E8]"
                    }`}
                    data-optical-capture="text"
                  >
                    {row.status}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div>
            <Link href="/integrations" className="sx-text-action">
              <span>Inspect the full integrations directory</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      {/* 4. MOBILE COMPANION & FIELD OPERATIONS (3D Parallax Showcase) */}
      <section
        ref={mobileSectionRef}
        className="py-20 sm:py-28 border-b border-[#0D4729]/70 bg-[#02110A]"
        data-optical-capture="box"
      >
        <div className="sx-wrap grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <EditorialReveal className="lg:col-span-6 space-y-6">
            <div className="sx-eyebrow" data-optical-capture="text">
              <span className="sx-eyebrow-rule" />
              <span>Mobile Companion</span>
            </div>
            <h2 className="sx-display-lg" data-optical-capture="text">
              Workspace continuity on Android.
            </h2>
            <p className="sx-body" data-optical-capture="text">
              Review customer conversations, inspect appointments, update CRM
              leads, and receive privacy-redacted notifications from the native
              Android companion—backed by workspace-scoped offline sync.
            </p>
            <Link href="/app" className="sx-text-action"><span>Explore the mobile app</span><ArrowUpRight size={15} /></Link>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-[#0D4729]">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-[#34D399]">
                  <Smartphone size={15} />
                  <p
                    className="text-sm font-medium text-[#FAFAFA]"
                    data-optical-capture="text"
                  >
                    Offline-ready mobile queue
                  </p>
                </div>
                <p className="text-xs text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                  Pending updates sync cleanly with the selected workspace as
                  soon as connectivity returns.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-[#34D399]">
                  <MessageSquare size={15} />
                  <p
                    className="text-sm font-medium text-[#FAFAFA]"
                    data-optical-capture="text"
                  >
                    Privacy-safe alerts
                  </p>
                </div>
                <p className="text-xs text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                  Push notifications protect sensitive intake details while
                  keeping your team responsive.
                </p>
              </div>
            </div>
          </EditorialReveal>

          <div
            className="lg:col-span-6 flex justify-center"
            style={{ perspective: "1100px" }}
          >
            <motion.figure
              style={
                prefersReduced
                  ? undefined
                  : {
                      rotateY: phoneRotateY,
                      rotateX: phoneRotateX,
                      y: phoneY,
                      transformStyle: "preserve-3d",
                    }
              }
              className="relative p-3 rounded-[2rem] border border-[#1E623D]/75 bg-[#010B06] shadow-[0_32px_90px_rgba(1,11,6,0.94),inset_0_1px_0_rgba(214,247,232,0.14)] max-w-[280px]"
              data-optical-capture="box"
            >
              <img
                src="/android-sign-in.webp"
                alt="StarX Flow native Android application sign-in screen"
                width="320"
                height="718"
                loading="lazy"
                className="rounded-[1.45rem] w-full h-auto block"
                data-optical-capture="image"
              />
              <figcaption
                className="mt-3 text-center text-[11px] font-mono text-[#A4C7B5]"
                data-optical-capture="text"
              >
                StarX Flow Android · Workspace sign-in
              </figcaption>
            </motion.figure>
          </div>
        </div>
      </section>

      {/* 5. GOVERNANCE & PRICING ARCHITECTURE */}
      <section
        className="py-20 sm:py-28 border-b border-[#0D4729]/70 bg-[#010B06]"
        data-optical-capture="box"
      >
        <div className="sx-wrap">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            <EditorialReveal delay={0} className="space-y-3">
              <ArchitecturalRule />
              <div className="pt-3 space-y-3" data-optical-capture="box">
                <ShieldCheck size={18} className="text-[#34D399]" />
                <h3 className="text-lg font-medium text-[#FAFAFA]" data-optical-capture="text">
                  Private workspace isolation
                </h3>
                <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                  Every business workspace keeps its customer threads, uploaded
                  knowledge documents, schedules, and orders strictly separated by
                  team permissions.
                </p>
                <Link href="/security" className="sx-text-action text-xs">
                  <span>Read security overview</span>
                  <ArrowUpRight size={14} />
                </Link>
              </div>
            </EditorialReveal>

            <EditorialReveal delay={0.07} className="space-y-3">
              <ArchitecturalRule />
              <div className="pt-3 space-y-3" data-optical-capture="box">
                <Lock size={18} className="text-[#34D399]" />
                <h3 className="text-lg font-medium text-[#FAFAFA]" data-optical-capture="text">
                  Encrypted intake &amp; GDPR
                </h3>
                <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                  Digital client intake forms encrypt submitted answers and
                  include built-in GDPR export and deletion tools right inside
                  Workspace Settings.
                </p>
                <Link href="/privacy" className="sx-text-action text-xs">
                  <span>Review privacy policy</span>
                  <ArrowUpRight size={14} />
                </Link>
              </div>
            </EditorialReveal>

            <EditorialReveal delay={0.14} className="space-y-3">
              <ArchitecturalRule />
              <div className="pt-3 space-y-3" data-optical-capture="box">
                <Users size={18} className="text-[#34D399]" />
                <h3 className="text-lg font-medium text-[#FAFAFA]" data-optical-capture="text">
                  Flat USD workspace plans
                </h3>
                <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                  Start with a 7-day free trial. Paid plans begin at $
                  {CANONICAL_PLANS.single_platform.price} USD/month with zero booking
                  commissions, billed via Creem as Merchant of Record.
                </p>
                <Link href="/pricing" className="sx-text-action text-xs">
                  <span>Compare plans &amp; quotas</span>
                  <ArrowUpRight size={14} />
                </Link>
              </div>
            </EditorialReveal>
          </div>
        </div>
      </section>

      {/* 6. CLOSING CONVERSION BAND */}
      <section
        className="py-20 sm:py-28 bg-[#02110A]"
        data-optical-capture="box"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 65% 75% at 50% 100%, rgba(12, 58, 34, 0.42), transparent 72%)",
        }}
      >
        <div className="sx-wrap flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <EditorialReveal className="space-y-4 max-w-2xl">
            <div className="sx-eyebrow" data-optical-capture="text">
              <span className="sx-eyebrow-rule" />
              <span>Get Started</span>
            </div>
            <h2 className="sx-display-lg" data-optical-capture="text">
              Put your customer operations in flow.
            </h2>
            <p className="sx-lead" data-optical-capture="text">
              Start a 7-day free trial workspace or book a guided walkthrough
              tailored to your messaging channels and team calendar.
            </p>
          </EditorialReveal>
          <div className="flex flex-wrap items-center gap-4">
            <MagneticAction href="/signup" className="sx-cta-primary">
              <span>Start 7-day free trial</span>
              <ArrowUpRight size={16} />
            </MagneticAction>
            <MagneticAction href="/demo" strength="low" className="sx-cta-secondary">
              <span>Book a demonstration</span>
              <ArrowRight size={15} />
            </MagneticAction>
          </div>
        </div>
      </section>
    </div>
  );
}

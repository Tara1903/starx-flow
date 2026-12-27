"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Hand,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { CANONICAL_PLANS } from "@/lib/plans";
import { StarXBrandMark } from "./public/StarXBrandMark";
import { ArchitecturalRule, EditorialReveal, MagneticAction } from "./PublicMotion";

const HeroFibreStage = dynamic(
  () => import("./public/HeroFibreStage").then((m) => m.HeroFibreStage),
  { ssr: false }
);
const DeviceStageShowcase = dynamic(
  () => import("./public/DeviceStageShowcase").then((m) => m.DeviceStageShowcase),
  { ssr: false }
);
const CurvedOpticalExplorer = dynamic(
  () => import("./public/CurvedOpticalExplorer").then((m) => m.CurvedOpticalExplorer),
  { ssr: false }
);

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
    status: "Available (Meta approved)",
    detail: "Official Meta business messaging approved via Meta App Review; connect your workspace account.",
  },
  {
    name: "Subscriptions & Billing",
    category: "Billing & Plans",
    group: "Calendars & Billing" as const,
    status: "Merchant of Record",
    detail: "Monthly and annual USD subscription plans with automatic workspace access via Creem.",
  },
] as const;

const fragmentationPoints = [
  {
    code: "F-01",
    title: "Enquiries arrive scattered across inboxes",
    detail: "Website questions, emails, and calendar requests split context across separate browser tabs.",
  },
  {
    code: "F-02",
    title: "Manual follow-ups drop outside hours",
    detail: "Potential customers wait hours for basic opening-hour or pricing replies while staff are with clients.",
  },
  {
    code: "F-03",
    title: "Generic chatbots guess outside policy",
    detail: "Unconstrained AI prompts risk inventing treatments, slots, or prices your business never approved.",
  },
] as const;

const unificationPillars = [
  {
    code: "U-01",
    title: "One Shared Thread Record",
    detail: "Every Web Chat and Email interaction binds directly to a single workspace customer timeline.",
  },
  {
    code: "U-02",
    title: "Industry-Grounded Intelligence",
    detail: "Universal industry presets pair with your uploaded docs, extracted website copy, and gap alerts.",
  },
  {
    code: "U-03",
    title: "Overlap-Free Calendar Execution",
    detail: "Bookings check live Google Calendar and Outlook slots backed by PostgreSQL conflict constraints.",
  },
] as const;

const industryPresets = [
  {
    vertical: "Dental & Medical Clinics",
    href: "/industries/dental-clinics",
    summary: "Patient booking triage, intake readiness, strict non-diagnostic safety boundaries.",
  },
  {
    vertical: "Beauty & Salons",
    href: "/industries/beauty-salons",
    summary: "Service duration matching, stylist scheduling, and automated appointment reminders.",
  },
  {
    vertical: "Gyms & Fitness Studios",
    href: "/industries/gyms-fitness",
    summary: "Trial session discovery, membership follow-ups, and coach calendar coordination.",
  },
  {
    vertical: "Real Estate & Property",
    href: "/industries/real-estate",
    summary: "Property enquiry qualification, viewing slots, and CRM duplicate lead checks.",
  },
] as const;

export function StarXFlowLanding() {
  const rootRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const [ecoFilter, setEcoFilter] = useState<EcosystemGroup>("All");

  // Passive scroll listener driving fixed HeroFibreStage smoothly (no React per-frame state)
  useEffect(() => {
    const updateScroll = () => {
      const el = rootRef.current;
      if (!el) return;
      const total = Math.max(1, el.scrollHeight - window.innerHeight);
      const s = Math.max(0, Math.min(1, window.scrollY / total));
      progressRef.current = s;
    };
    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("resize", updateScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateScroll);
      window.removeEventListener("resize", updateScroll);
    };
  }, []);

  const filteredEcosystem =
    ecoFilter === "All"
      ? ecosystemRows
      : ecosystemRows.filter((row) => row.group === ecoFilter);

  return (
    <div ref={rootRef} className="relative overflow-x-clip">
      {/* Persistent WebGL2 Optical Protagonist & Flowing Fibre Stage */}
      <HeroFibreStage progressRef={progressRef} />

      <div className="relative z-10">
        {/* CHAPTER 0: ARRIVAL — HERO */}
        <section
          id="chapter-arrival"
          className="relative min-h-[92vh] flex items-end md:items-center pt-56 pb-24 sm:pt-36 sm:pb-28 border-b border-[rgba(165,232,207,0.12)]"
          style={{
            background:
              "linear-gradient(180deg, rgba(5,9,8,0.12) 0%, rgba(5,9,8,0.72) 52%, rgba(5,9,8,0.88) 100%), linear-gradient(90deg, rgba(5,9,8,0.86) 0%, rgba(5,9,8,0.48) 46%, rgba(5,9,8,0.02) 100%)",
          }}
        >
          <div className="sx-wrap">
            <div className="max-w-2xl space-y-6">
              <div className="inline-flex items-center gap-3">
                <StarXBrandMark size={20} />
                <span className="sx-chapter-index">
                  00 / 07 · AI Business Operating System
                </span>
              </div>

              <h1 className="sx-display-xl" data-optical-capture="text">
                Every customer conversation, guided into{" "}
                <span className="sx-serif-italic font-normal">flow.</span>
              </h1>

              <p className="sx-lead" data-optical-capture="text">
                StarX Flow brings your shared inbox, grounded AI workers, live
                calendar booking, and CRM records together inside one
                workspace-isolated Business Operating System.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <MagneticAction href="/signup" className="sx-cta-primary">
                  <span>Start 7-day free trial</span>
                  <ArrowUpRight size={16} />
                </MagneticAction>
                <MagneticAction href="/demo" strength="low" className="sx-cta-secondary">
                  <span>Book a demonstration</span>
                  <ArrowRight size={15} />
                </MagneticAction>
              </div>

              <div className="pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#9CB3A8]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" aria-hidden="true" />
                  Web Chat, Email &amp; Calendar live now
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#5F7A6E]" aria-hidden="true" />
                  Meta App Review approved (connect your account)
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* CHAPTER 1: FRAGMENTATION */}
        <section
          id="chapter-fragmentation"
          className="py-20 sm:py-28 border-b border-[rgba(165,232,207,0.12)]"
          style={{
            background:
              "linear-gradient(180deg, rgba(5,9,8,0.82) 0%, rgba(11,21,17,0.72) 100%)",
          }}
        >
          <div className="sx-wrap space-y-12">
            <EditorialReveal className="max-w-2xl space-y-4">
              <span className="sx-chapter-index block">01 / 07 · Fragmentation</span>
              <h2 className="sx-display-lg" data-optical-capture="text">
                Before unification, customer context scatters across every{" "}
                <span className="sx-serif-italic">disconnected</span> tool.
              </h2>
              <p className="sx-body">
                When enquiries, bookings, and policy docs live in separate
                inboxes and spreadsheets, response speed drops and manual errors
                multiply.
              </p>
            </EditorialReveal>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {fragmentationPoints.map((pt) => (
                <article
                  key={pt.code}
                  className="sx-glass-card p-6 space-y-3"
                >
                  <span className="sx-mono text-xs text-[#5F7A6E]">{pt.code}</span>
                  <h3 className="text-lg font-medium text-[#EFF8F3]">{pt.title}</h3>
                  <p className="text-sm text-[#9CB3A8] leading-relaxed">{pt.detail}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* CHAPTER 2: UNIFICATION */}
        <section
          id="chapter-unification"
          className="py-20 sm:py-28 border-b border-[rgba(165,232,207,0.12)]"
          style={{
            background:
              "linear-gradient(180deg, rgba(5,9,8,0.68) 0%, rgba(11,21,17,0.84) 100%)",
          }}
        >
          <div className="sx-wrap space-y-12">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <EditorialReveal className="max-w-2xl space-y-4">
                <span className="sx-chapter-index block">02 / 07 · Unification</span>
                <h2 className="sx-display-lg" data-optical-capture="text">
                  One optical core linking inbox,{" "}
                  <span className="sx-serif-italic">knowledge,</span> and schedule.
                </h2>
              </EditorialReveal>
              <Link href="/product" className="sx-text-action shrink-0">
                <span>Explore architecture overview</span>
                <ArrowUpRight size={15} />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {unificationPillars.map((item) => (
                <article
                  key={item.code}
                  className="sx-glass-card p-6 space-y-3 border-[rgba(25,181,131,0.28)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="sx-mono text-xs text-[#34D399]">{item.code}</span>
                    <Sparkles size={16} className="text-[#34D399]" />
                  </div>
                  <h3 className="text-lg font-medium text-[#EFF8F3]">{item.title}</h3>
                  <p className="text-sm text-[#9CB3A8] leading-relaxed">{item.detail}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* CHAPTER 3: REAL BUSINESS PROOF — DEVICE STAGE & ANDROID COMPANION */}
        <section
          id="chapter-system"
          className="py-20 sm:py-28 border-b border-[rgba(165,232,207,0.12)] bg-[#050908]/95"
        >
          <div className="sx-wrap space-y-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <EditorialReveal className="max-w-2xl space-y-4">
                <span className="sx-chapter-index block">03 / 07 · Inside StarX Flow</span>
                <h2 className="sx-display-lg" data-optical-capture="text">
                  Meet your customer operations{" "}
                  <span className="sx-serif-italic">system.</span>
                </h2>
                <p className="sx-body">
                  Switch between the four core operational surfaces below. Every
                  view reflects actual StarX Flow workspace capabilities alongside
                  the Android companion app.
                </p>
              </EditorialReveal>
              <Link href="/features" className="sx-text-action shrink-0">
                <span>Inspect all workspace capabilities</span>
                <ArrowRight size={15} />
              </Link>
            </div>

            <DeviceStageShowcase />
          </div>
        </section>

        {/* CHAPTER 4: AUTOMATION & INDUSTRY DEPTH */}
        <section
          id="chapter-industries"
          className="py-20 sm:py-28 border-b border-[rgba(165,232,207,0.12)]"
          style={{
            background:
              "linear-gradient(180deg, rgba(11,21,17,0.88) 0%, rgba(5,9,8,0.88) 100%)",
          }}
        >
          <div className="sx-wrap grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-5">
              <span className="sx-chapter-index block">04 / 07 · Industry Intelligence</span>
              <h2 className="sx-display-lg" data-optical-capture="text">
                19 industry families,{" "}
                <span className="sx-serif-italic">zero</span> blank prompts.
              </h2>
              <p className="sx-body">
                Selecting your trade configures domain vocabulary, safety
                guardrails, recommended knowledge checklists, and automation
                blueprints automatically—while keeping custom business types
                isolated to your workspace.
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <Link href="/business-workflow-automation" className="sx-cta-primary">
                  <span>View workflow automations</span>
                  <ArrowUpRight size={16} />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {industryPresets.map((preset) => (
                <Link
                  key={preset.vertical}
                  href={preset.href}
                  className="sx-glass-card p-6 space-y-3 hover:border-[#34D399] transition-colors group"
                >
                  <div className="flex items-center justify-between">
                    <Layers size={18} className="text-[#34D399]" />
                    <ArrowUpRight
                      size={16}
                      className="text-[#9CB3A8] group-hover:text-[#34D399] transition-colors"
                    />
                  </div>
                  <h3 className="text-lg font-medium text-[#EFF8F3]">
                    {preset.vertical}
                  </h3>
                  <p className="text-sm text-[#9CB3A8] leading-relaxed">
                    {preset.summary}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* CHAPTER 5: HUMAN CONTROL (#F2D6A0 CHAMPAGNE SHIFT) + CONNECTED ECOSYSTEM */}
        <section
          id="chapter-control"
          className="py-20 sm:py-28 border-b border-[rgba(165,232,207,0.12)]"
          style={{
            background:
              "radial-gradient(ellipse 68% 52% at 85% 22%, rgba(242,214,160,0.09), rgba(5,9,8,0.88) 72%)",
          }}
        >
          <div className="sx-wrap space-y-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-5">
                <span className="inline-flex items-center gap-2 sx-mono text-xs uppercase tracking-[0.14em] px-3 py-1 rounded-full sx-champagne-pill">
                  <Hand size={13} />
                  05 / 07 · Human Control &amp; Channel Honesty
                </span>
                <h2 className="sx-display-lg" data-optical-capture="text">
                  Automation that steps back the{" "}
                  <span className="sx-serif-italic text-[#F2D6A0]">instant</span>{" "}
                  a person takes over.
                </h2>
                <p className="sx-body">
                  Click Take Over inside any customer conversation to pause
                  automated AI responses immediately, inspect summarized intent,
                  and continue with full audit visibility.
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <span className="sx-mono text-xs px-3 py-1.5 rounded-full sx-champagne-pill">
                    Instant AI Pause on Handoff
                  </span>
                  <span className="sx-mono text-xs px-3 py-1.5 rounded-full border border-[rgba(165,232,207,0.2)] text-[#EFF8F3]">
                    Conversation Summary + Smart Replies
                  </span>
                </div>
              </div>

              <div className="lg:col-span-6 sx-glass-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[rgba(165,232,207,0.12)]">
                  <span className="sx-mono text-xs text-[#9CB3A8]">
                    CHANNEL &amp; PARTNER AVAILABILITY
                  </span>
                  <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter ecosystem integrations">
                    {(["All", "Available", "Meta Authorization", "Calendars & Billing"] as const).map((group) => {
                      const active = ecoFilter === group;
                      return (
                        <button
                          key={group}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setEcoFilter(group)}
                          className={`sx-mono text-[11px] px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                            active
                              ? "bg-[#EFF8F3] text-[#050908] font-semibold"
                              : "bg-[#050908] border border-[rgba(165,232,207,0.16)] text-[#9CB3A8] hover:text-[#EFF8F3]"
                          }`}
                        >
                          {group}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="divide-y divide-[rgba(165,232,207,0.1)]">
                  {filteredEcosystem.map((row) => (
                    <div
                      key={row.name}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-sm font-medium text-[#EFF8F3]">{row.name}</div>
                        <div className="text-xs text-[#9CB3A8]">{row.detail}</div>
                      </div>
                      <span
                        className={`sx-mono shrink-0 text-[11px] px-2.5 py-1 rounded-full border ${
                          row.status.includes("pending") || row.status.includes("Subject to")
                            ? "sx-champagne-pill"
                            : "border-[rgba(25,181,131,0.34)] bg-[rgba(25,181,131,0.1)] text-[#34D399]"
                        }`}
                      >
                        {row.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CHAPTER 6: CURVED OPTICAL EXPLORER */}
        <section
          id="chapter-capabilities"
          className="py-20 sm:py-28 border-b border-[rgba(165,232,207,0.12)] bg-[#050908]"
        >
          <div className="sx-wrap space-y-10">
            <EditorialReveal className="max-w-2xl space-y-4">
              <span className="sx-chapter-index block">06 / 07 · Connected Capabilities</span>
              <h2 className="sx-display-lg" data-optical-capture="text">
                Explore the complete{" "}
                <span className="sx-serif-italic">optical</span> capability lens.
              </h2>
              <p className="sx-body">
                Drag, use arrow keys, or select any capability tile to inspect
                how StarX Flow connects messaging, knowledge, scheduling, and
                security controls.
              </p>
            </EditorialReveal>

            <CurvedOpticalExplorer />
          </div>
        </section>

        {/* CHAPTER 7: GOVERNANCE, PRICING CLARITY & CLOSING CTA */}
        <section
          id="chapter-closing"
          className="py-20 sm:py-28"
          style={{
            background:
              "radial-gradient(ellipse 68% 72% at 50% 100%, rgba(25,181,131,0.16), rgba(5,9,8,0.92) 72%)",
          }}
        >
          <div className="sx-wrap space-y-20">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              <EditorialReveal delay={0} className="space-y-3">
                <ArchitecturalRule />
                <div className="pt-3 space-y-3">
                  <ShieldCheck size={18} className="text-[#34D399]" />
                  <h3 className="text-lg font-medium text-[#EFF8F3]">
                    Private workspace isolation
                  </h3>
                  <p className="text-sm text-[#9CB3A8] leading-relaxed">
                    Every workspace isolates customer threads, knowledge
                    documents, custom business types, and schedules behind
                    database Row-Level Security.
                  </p>
                  <Link href="/security" className="sx-text-action text-xs">
                    <span>Read security architecture</span>
                    <ArrowUpRight size={14} />
                  </Link>
                </div>
              </EditorialReveal>

              <EditorialReveal delay={0.07} className="space-y-3">
                <ArchitecturalRule />
                <div className="pt-3 space-y-3">
                  <Lock size={18} className="text-[#34D399]" />
                  <h3 className="text-lg font-medium text-[#EFF8F3]">
                    Encrypted intake &amp; GDPR
                  </h3>
                  <p className="text-sm text-[#9CB3A8] leading-relaxed">
                    Digital client intake forms encrypt submitted records and
                    support workspace GDPR export and deletion directly inside
                    Settings.
                  </p>
                  <Link href="/privacy" className="sx-text-action text-xs">
                    <span>Review privacy policy</span>
                    <ArrowUpRight size={14} />
                  </Link>
                </div>
              </EditorialReveal>

              <EditorialReveal delay={0.14} className="space-y-3">
                <ArchitecturalRule />
                <div className="pt-3 space-y-3">
                  <Users size={18} className="text-[#34D399]" />
                  <h3 className="text-lg font-medium text-[#EFF8F3]">
                    Flat USD workspace plans
                  </h3>
                  <p className="text-sm text-[#9CB3A8] leading-relaxed">
                    Start with a 7-day free trial. Paid plans begin at $
                    {CANONICAL_PLANS.single_platform.price} USD/month (choose any
                    1 approved channel) with zero booking commissions, billed via Creem
                    as Merchant of Record.
                  </p>
                  <Link href="/pricing" className="sx-text-action text-xs">
                    <span>Compare plans &amp; quotas</span>
                    <ArrowUpRight size={14} />
                  </Link>
                </div>
              </EditorialReveal>
            </div>

            <div className="sx-glass-card p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="space-y-4 max-w-2xl">
                <span className="sx-chapter-index block">07 / 07 · Get Started</span>
                <h2 className="sx-display-lg" data-optical-capture="text">
                  Put your customer operations in{" "}
                  <span className="sx-serif-italic">flow.</span>
                </h2>
                <p className="sx-lead">
                  Start a 7-day free trial workspace or book a guided
                  walkthrough tailored to your channels, industry workflows, and
                  team calendar.
                </p>
                <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#9CB3A8]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={14} className="text-[#34D399]" />
                    No credit card surprise renewals
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={14} className="text-[#34D399]" />
                    Grounded AI with explicit human takeover
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 shrink-0">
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
          </div>
        </section>
      </div>
    </div>
  );
}

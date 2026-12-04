"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  CalendarDays,
  GitBranch,
  Inbox,
  Lock,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";
import { ProductWalkthrough } from "./ProductWalkthrough";
import { CANONICAL_PLANS } from "@/lib/plans";

const operatingLayers = [
  {
    step: "01",
    label: "Unified Inbox",
    title: "Capture every customer enquiry in one shared queue.",
    detail:
      "Website chat, inbound email, and connected messaging channels converge into a single thread. Staff inspect AI-drafted replies or take over immediately.",
    artifact: "Web Chat · Resend Email · Human Takeover",
    href: "/ai-customer-support",
    cta: "Explore Unified Inbox",
    icon: Inbox,
  },
  {
    step: "02",
    label: "AI Workforce",
    title: "Deploy scoped AI workers, never unchecked prompts.",
    detail:
      "Give each worker grounded knowledge documents, Zod-validated tools, and escalation rules. Test multi-turn responses in the isolated Playground before publishing.",
    artifact: "RAG Grounding · Tool Allowlists · Playground Isolation",
    href: "/ai-agents",
    cta: "Explore AI Workforce",
    icon: Bot,
  },
  {
    step: "03",
    label: "CRM & Lead Finder",
    title: "Turn conversations into structured customer context.",
    detail:
      "Merge channel identities into durable customer records, track deal stages, filter segments, and run opted-in follow-up sequences within workspace quotas.",
    artifact: "Unified Identity · Segment Filters · Consent Tracking",
    href: "/features",
    cta: "Explore CRM & Leads",
    icon: Users,
  },
  {
    step: "04",
    label: "Workflow Automation",
    title: "Automate handoffs with inspectable execution traces.",
    detail:
      "Trigger reminders, post-visit review outreach, and staff escalations from real events—backed by atomic job queuing and lease recovery.",
    artifact: "Trigger -> Condition -> Action · Audit Log",
    href: "/business-workflow-automation",
    cta: "Explore Automation",
    icon: GitBranch,
  },
  {
    step: "05",
    label: "Calendar & Operations",
    title: "Coordinate schedules, digital intake, orders, and tasks.",
    detail:
      "Check Google Calendar or Microsoft Outlook busy times in your workspace timezone, issue AES-256-GCM encrypted intake waivers, and track service orders.",
    artifact: "Conflict-Free Slots · Encrypted Waivers · Orders",
    href: "/product",
    cta: "Explore Business OS",
    icon: CalendarDays,
  },
] as const;

type EcosystemGroup = "All" | "Available" | "Meta Authorization" | "Calendars & Billing";

const ecosystemRows = [
  {
    name: "Website Chat Widget",
    category: "Direct Channel",
    group: "Available" as const,
    status: "Available",
    detail: "Embeddable cross-origin widget (/widget.js) with signed guest continuity and instant inbox routing.",
  },
  {
    name: "Resend Email",
    category: "Email Infrastructure",
    group: "Available" as const,
    status: "Available",
    detail: "Verified inbound webhook ingestion and workspace-scoped staff replies with provider receipts.",
  },
  {
    name: "Gemini & NVIDIA Inference",
    category: "AI Runtime",
    group: "Available" as const,
    status: "Available",
    detail: "Grounded RAG knowledge retrieval, validated scheduling tools, and Playground simulation.",
  },
  {
    name: "Google Calendar & Microsoft Outlook",
    category: "Scheduling Sync",
    group: "Calendars & Billing" as const,
    status: "Available",
    detail: "Two-way OAuth calendar availability checks, overlap prevention, and cancellation sync.",
  },
  {
    name: "WhatsApp Cloud API, Instagram & Messenger",
    category: "Meta Messaging",
    group: "Meta Authorization" as const,
    status: "Subject to Meta approval",
    detail: "Official Graph API integration requiring workspace Meta authorization and applicable app review approval.",
  },
  {
    name: "Creem Subscriptions",
    category: "Billing & Quotas",
    group: "Calendars & Billing" as const,
    status: "Merchant of Record",
    detail: "Monthly and annual USD subscription plans with webhook-verified workspace entitlements.",
  },
] as const;

export function StarXFlowLanding() {
  const [ecoFilter, setEcoFilter] = useState<EcosystemGroup>("All");
  const spineRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: spineRef,
    offset: ["start 0.75", "end 0.65"],
  });
  const spineProgress = useTransform(scrollYProgress, [0, 1], [0.08, 1]);

  const filteredEcosystem =
    ecoFilter === "All"
      ? ecosystemRows
      : ecosystemRows.filter((row) => row.group === ecoFilter);

  return (
    <div className="sx-surface-obsidian">
      {/* 1. FLAGSHIP PANORAMA HERO */}
      <section
        className="relative overflow-hidden border-b border-[#0D4729]/70 pt-8 sm:pt-28 lg:pt-32 pb-16 sm:pb-24 bg-[#010B06]"
        data-optical-capture="box"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 75% 45% at 50% 0%, rgba(12, 58, 34, 0.36), transparent 72%)",
        }}
      >
        <div className="sx-wrap space-y-10 sm:space-y-14">
          {/* Centered Authoritative Editorial Header */}
          <div className="max-w-3xl mx-auto text-center space-y-5 sm:space-y-6">
            <div className="sx-eyebrow justify-center" data-optical-capture="text">
              <span className="sx-eyebrow-rule" />
              <span>Business Operating System</span>
            </div>

            <h1 className="sx-display-xl" data-optical-capture="text">
              The operating system
              <span className="text-[#A4C7B5] block">
                for customer operations.
              </span>
            </h1>

            <p className="sx-lead mx-auto" data-optical-capture="text">
              StarX Flow connects your shared inbox, scoped AI workforce, CRM
              records, calendar scheduling, and workflow automation inside one
              dark-room workspace.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3.5 pt-1">
              <Link href="/signup" className="sx-cta-primary">
                <span>Start 14-day evaluation</span>
                <ArrowUpRight size={16} />
              </Link>
              <Link href="/demo" className="sx-cta-secondary">
                <span>Request a live demo</span>
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          {/* Full-Width Spatial Multilayer Business OS Centerpiece */}
          <div className="max-w-[1140px] mx-auto">
            <ProductWalkthrough wide />
          </div>
        </div>
      </section>

      {/* 2. SCROLL-LINKED OPERATIONAL SPINE */}
      <section
        ref={spineRef}
        className="py-20 sm:py-28 border-b border-[#0D4729]/70 bg-[#02110A]"
        data-optical-capture="box"
      >
        <div className="sx-wrap">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-6">
              <div className="sx-eyebrow" data-optical-capture="text">
                <span className="sx-eyebrow-rule" />
                <span>Connected Architecture</span>
              </div>
              <h2 className="sx-display-lg" data-optical-capture="text">
                More than a chatbot.{" "}
                <span className="sx-serif-italic">One operational spine.</span>
              </h2>
              <p className="sx-body" data-optical-capture="text">
                Point tools leave customer conversations disconnected from
                schedules, intake forms, and team follow-ups. StarX Flow keeps
                every handoff inside one tenant-isolated workspace.
              </p>

              {/* Scroll-linked Progress Bar */}
              <div className="hidden lg:flex items-center gap-4 pt-2">
                <div className="relative h-24 w-px bg-[#0D4729] overflow-hidden">
                  <motion.div
                    className="absolute inset-x-0 top-0 bottom-0 bg-[#34D399] origin-top"
                    style={
                      prefersReduced
                        ? { scaleY: 1 }
                        : { scaleY: spineProgress }
                    }
                  />
                </div>
                <div className="space-y-1 text-xs font-mono text-[#A4C7B5]">
                  <p className="text-[#D6F7E8]">01 — 05 Flow Progression</p>
                  <p>Inbox → AI → CRM → Automation → Delivery</p>
                </div>
              </div>

              <div className="pt-1">
                <Link href="/product" className="sx-text-action">
                  <span>Inspect the full platform</span>
                  <ArrowRight size={15} />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7 divide-y divide-[#0D4729]">
              {operatingLayers.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.step}
                    className="py-8 first:pt-0 last:pb-0 space-y-3"
                    data-optical-capture="box"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span
                          className="font-mono text-xs text-[#34D399]"
                          data-optical-capture="text"
                        >
                          {item.step}
                        </span>
                        <Icon size={16} className="text-[#A4C7B5]" />
                        <span
                          className="text-xs font-mono uppercase tracking-wider text-[#A4C7B5]"
                          data-optical-capture="text"
                        >
                          {item.label}
                        </span>
                      </div>
                      <span
                        className="text-[11px] font-mono text-[#4E9D77]"
                        data-optical-capture="text"
                      >
                        {item.artifact}
                      </span>
                    </div>

                    <h3
                      className="text-xl sm:text-2xl font-medium text-[#FAFAFA] tracking-tight"
                      data-optical-capture="text"
                    >
                      {item.title}
                    </h3>
                    <p
                      className="text-sm sm:text-[15px] leading-relaxed text-[#A4C7B5] max-w-2xl"
                      data-optical-capture="text"
                    >
                      {item.detail}
                    </p>
                    <Link href={item.href} className="sx-text-action text-xs pt-1">
                      <span>{item.cta}</span>
                      <ArrowUpRight size={14} />
                    </Link>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 3. CONNECTED ECOSYSTEM LEDGER */}
      <section
        className="py-20 sm:py-28 border-b border-[#0D4729]/70 bg-[#010B06]"
        data-optical-capture="box"
      >
        <div className="sx-wrap space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-4 max-w-2xl">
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
            </div>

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
              ).map((group) => (
                <button
                  key={group}
                  type="button"
                  role="tab"
                  aria-selected={ecoFilter === group}
                  onClick={() => setEcoFilter(group)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    ecoFilter === group
                      ? "bg-[#D6F7E8] text-[#010B06]"
                      : "bg-[#02110A] border border-[#0D4729] text-[#A4C7B5] hover:text-[#FAFAFA]"
                  }`}
                >
                  {group}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#0D4729] border-t border-b border-[#0D4729]">
            {filteredEcosystem.map((row) => (
              <div
                key={row.name}
                className="py-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-baseline"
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

      {/* 4. MOBILE COMPANION & FIELD OPERATIONS */}
      <section
        className="py-20 sm:py-28 border-b border-[#0D4729]/70 bg-[#02110A]"
        data-optical-capture="box"
      >
        <div className="sx-wrap grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-[#0D4729]">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-[#34D399]">
                  <Smartphone size={15} />
                  <p
                    className="text-sm font-medium text-[#FAFAFA]"
                    data-optical-capture="text"
                  >
                    Offline SQLDelight outbox
                  </p>
                </div>
                <p className="text-xs text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                  Pending mutations reconcile cleanly with the selected workspace
                  when connectivity returns.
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
                  Push notifications redact sensitive intake fields while
                  keeping staff responsive.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex justify-center">
            <figure
              className="relative p-3 rounded-[2rem] border border-[#1E623D]/75 bg-[#010B06] shadow-[0_28px_80px_rgba(1,11,6,0.92)] max-w-[280px]"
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
            </figure>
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
            <article className="border-t border-[#1E623D] pt-6 space-y-3" data-optical-capture="box">
              <ShieldCheck size={18} className="text-[#34D399]" />
              <h3 className="text-lg font-medium text-[#FAFAFA]" data-optical-capture="text">
                Tenant-isolated architecture
              </h3>
              <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                Every database query, knowledge vector lookup, and API mutation
                binds strictly to the authenticated user&apos;s selected
                workspace via PostgreSQL Row Level Security.
              </p>
              <Link href="/security" className="sx-text-action text-xs">
                <span>Read security architecture</span>
                <ArrowUpRight size={14} />
              </Link>
            </article>

            <article className="border-t border-[#1E623D] pt-6 space-y-3" data-optical-capture="box">
              <Lock size={18} className="text-[#34D399]" />
              <h3 className="text-lg font-medium text-[#FAFAFA]" data-optical-capture="text">
                Encrypted intake &amp; GDPR
              </h3>
              <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                Digital waivers encrypt responses with AES-256-GCM and include
                built-in Art. 15 export and Art. 17 erasure controls inside
                Workspace Settings.
              </p>
              <Link href="/privacy" className="sx-text-action text-xs">
                <span>Review privacy policy</span>
                <ArrowUpRight size={14} />
              </Link>
            </article>

            <article className="border-t border-[#1E623D] pt-6 space-y-3" data-optical-capture="box">
              <Users size={18} className="text-[#34D399]" />
              <h3 className="text-lg font-medium text-[#FAFAFA]" data-optical-capture="text">
                Flat USD workspace plans
              </h3>
              <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                Paid plans start at ${CANONICAL_PLANS.starter.price} USD/month
                with zero booking commissions, billed through Creem as Merchant
                of Record.
              </p>
              <Link href="/pricing" className="sx-text-action text-xs">
                <span>Compare plans &amp; quotas</span>
                <ArrowUpRight size={14} />
              </Link>
            </article>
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
          <div className="space-y-4 max-w-2xl">
            <div className="sx-eyebrow" data-optical-capture="text">
              <span className="sx-eyebrow-rule" />
              <span>Get Started</span>
            </div>
            <h2 className="sx-display-lg" data-optical-capture="text">
              Put your customer operations in flow.
            </h2>
            <p className="sx-lead" data-optical-capture="text">
              Start a 14-day evaluation workspace or schedule a guided
              walkthrough tailored to your channels and scheduling stack.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/signup" className="sx-cta-primary">
              <span>Create workspace</span>
              <ArrowUpRight size={16} />
            </Link>
            <Link href="/demo" className="sx-cta-secondary">
              <span>Book a demonstration</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

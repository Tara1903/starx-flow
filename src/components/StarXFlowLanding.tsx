"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  CalendarDays,
  Check,
  GitBranch,
  Inbox,
  Lock,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";
import { ProductWalkthrough } from "./ProductWalkthrough";
import { OpticalScene } from "./optical/OpticalScene";
import { OpticalBackdrop } from "./optical/OpticalBackdrop";
import { OpticalSurface } from "./optical/OpticalSurface";
import { CANONICAL_PLANS } from "@/lib/plans";

const operatingLayers = [
  {
    step: "01",
    label: "Unified Inbox",
    title: "Capture every customer request in one shared thread.",
    detail:
      "Website chat, inbound email, and connected messaging channels converge into a single queue. Review AI-prepared drafts or take over any conversation immediately.",
    href: "/ai-customer-support",
    cta: "Explore Unified Inbox",
    icon: Inbox,
  },
  {
    step: "02",
    label: "AI Workforce & Playground",
    title: "Deploy scoped AI workers, never unchecked prompts.",
    detail:
      "Assign each specialist worker its own instructions, knowledge documents, and allowed tools. Test multi-turn behavior in the isolated AI Playground with zero live writes.",
    href: "/ai-agents",
    cta: "Explore AI Workforce",
    icon: Bot,
  },
  {
    step: "03",
    label: "CRM, Lead Finder & Sequences",
    title: "Turn conversations into structured customer context.",
    detail:
      "Maintain unified customer identities, pipeline stages, and segment filters. Import consented prospects with Lead Finder and run opted-in follow-up sequences.",
    href: "/features",
    cta: "Explore CRM & Leads",
    icon: Users,
  },
  {
    step: "04",
    label: "Workflow Automation",
    title: "Automate handoffs with inspectable execution traces.",
    detail:
      "Build trigger, condition, and action workflows for confirmations, reminders, and escalations—backed by atomic queuing and durable retry recovery.",
    href: "/business-workflow-automation",
    cta: "Explore Automation",
    icon: GitBranch,
  },
  {
    step: "05",
    label: "Scheduling, Orders & Tasks",
    title: "Coordinate calendars and day-to-day delivery.",
    detail:
      "Enforce timezone-aware slot reservations synced with Google Calendar and Microsoft Outlook, manage service orders, and assign follow-up tasks to staff.",
    href: "/product",
    cta: "Explore Business OS",
    icon: CalendarDays,
  },
] as const;

const ecosystemRows = [
  {
    name: "Website Chat Widget",
    category: "Direct Channel",
    status: "Available",
    detail: "Cross-origin embeddable widget with signed guest continuity and instant inbox routing.",
  },
  {
    name: "Resend Email",
    category: "Email Infrastructure",
    status: "Available",
    detail: "Verified inbound webhook ingestion and workspace-scoped staff replies with delivery receipts.",
  },
  {
    name: "Google Calendar & Microsoft Outlook",
    category: "Scheduling Sync",
    status: "Available",
    detail: "Two-way OAuth calendar availability checks, conflict prevention, and cancellation sync.",
  },
  {
    name: "Gemini & NVIDIA Inference",
    category: "AI Runtime",
    status: "Available",
    detail: "Grounded RAG knowledge retrieval, validated appointment tools, and Playground simulation.",
  },
  {
    name: "WhatsApp Cloud API, Instagram & Messenger",
    category: "Meta Messaging",
    status: "Subject to Meta approval",
    detail: "Official Graph API integration requiring workspace Meta authorization and applicable app review approval.",
  },
  {
    name: "Creem Subscriptions",
    category: "Billing & Quotas",
    status: "Merchant of Record",
    detail: "Monthly and annual USD subscription plans with webhook-verified workspace entitlements.",
  },
] as const;

const capabilityShowcase = {
  inbox: {
    eyebrow: "Customer Communications",
    headline: "One inbox with full context and human takeover.",
    description:
      "Teams never lose track of who replied last. Every incoming message surfaces customer history, active appointments, and an optional AI-prepared draft that staff can edit, send, or override.",
    points: [
      "Channel filtering across Website Chat, Email, and connected social channels",
      "Real-time presence and immediate AI-to-human handoff",
      "Linked customer identity resolution without duplicate threads",
    ],
  },
  workforce: {
    eyebrow: "AI Workforce",
    headline: "Specialist workers bounded by tools and knowledge.",
    description:
      "Configure front-desk receptionists and specialist workers with explicit document retrieval, strict tool allowlists, and workspace quota protection.",
    points: [
      "Grounded retrieval from uploaded workspace PDFs and service notes",
      "Isolated AI Playground to verify tool calls without writing live records",
      "Cost metering and deterministic fallback when quotas are reached",
    ],
  },
  automation: {
    eyebrow: "Workflow Engine",
    headline: "Triggers, conditions, and actions built for reliability.",
    description:
      "Move work forward automatically when an appointment completes, a lead enters a segment, or a customer asks for follow-up—while logging every step.",
    points: [
      "Consent-checked follow-up sequences and post-visit review outreach",
      "Atomic job queuing with lease recovery if an external provider stalls",
      "Clear execution records per workspace and workflow",
    ],
  },
  operations: {
    eyebrow: "Daily Operations",
    headline: "Calendars, digital waivers, orders, and tasks in sync.",
    description:
      "Connect customer conversations directly to confirmed calendar slots, encrypted pre-visit intake links, service orders, and team tasks.",
    points: [
      "Timezone-aware booking slots respecting opening hours and service duration",
      "Tokenized digital waivers and intake forms with AES-256-GCM storage",
      "Role-gated workspace analytics and team permissions",
    ],
  },
} as const;

type ShowcaseTab = keyof typeof capabilityShowcase;

export function StarXFlowLanding() {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("inbox");
  const currentTab = capabilityShowcase[activeTab];
  const showcaseSettings = useMemo(() => ({ layerLimit: 4, quality: "Balanced" as const }), []);

  return (
    <div className="sx-surface-obsidian">
      {/* 1. FLAGSHIP HERO */}
      <section
        className="relative overflow-hidden border-b border-[#0D4729]/70 pt-28 sm:pt-36 pb-20 sm:pb-28 bg-[#010B06]"
        data-optical-capture="box"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 72% 52% at 78% 18%, rgba(12, 58, 34, 0.55), transparent 72%), radial-gradient(ellipse 50% 42% at 15% 85%, rgba(7, 29, 19, 0.7), transparent 75%)",
        }}
      >
        <div className="sx-wrap">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            <div className="lg:col-span-6 space-y-7">
              <div className="sx-eyebrow" data-optical-capture="text">
                <span className="sx-eyebrow-rule" />
                <span>AI Business Operating System</span>
              </div>

              <h1 className="sx-display-xl" data-optical-capture="text">
                Conversations, AI workers, and operations{" "}
                <span className="sx-serif-italic">in one system.</span>
              </h1>

              <p className="sx-lead" data-optical-capture="text">
                StarX Flow unifies your shared inbox, configurable AI workforce,
                CRM, calendar scheduling, and workflow automation into a single
                workspace built for service teams worldwide.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Link href="/signup" className="sx-cta-primary">
                  <span>Start 14-day evaluation</span>
                  <ArrowUpRight size={16} />
                </Link>
                <Link href="/demo" className="sx-cta-secondary">
                  <span>Request a live demo</span>
                  <ArrowRight size={15} />
                </Link>
              </div>

              <div className="pt-5 border-t border-[#0D4729] grid grid-cols-3 gap-4 max-w-lg">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#4E9D77]" data-optical-capture="text">
                    Channels
                  </p>
                  <p className="mt-1 text-xs sm:text-sm font-medium text-[#E3F3E8]" data-optical-capture="text">
                    Unified Inbox
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#4E9D77]" data-optical-capture="text">
                    Intelligence
                  </p>
                  <p className="mt-1 text-xs sm:text-sm font-medium text-[#E3F3E8]" data-optical-capture="text">
                    Scoped AI Fleet
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#4E9D77]" data-optical-capture="text">
                    Execution
                  </p>
                  <p className="mt-1 text-xs sm:text-sm font-medium text-[#E3F3E8]" data-optical-capture="text">
                    CRM &amp; Calendars
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <ProductWalkthrough />
            </div>
          </div>
        </div>
      </section>

      {/* 2. BUSINESS OS ARCHITECTURE — STICKY STORYTELLING */}
      <section
        className="py-20 sm:py-28 border-b border-[#0D4729]/70 bg-[#02110A]"
        data-optical-capture="box"
      >
        <div className="sx-wrap">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-5">
              <div className="sx-eyebrow" data-optical-capture="text">
                <span className="sx-eyebrow-rule" />
                <span>Connected Architecture</span>
              </div>
              <h2 className="sx-display-lg" data-optical-capture="text">
                More than a chatbot.{" "}
                <span className="sx-serif-italic">One operational spine.</span>
              </h2>
              <p className="sx-body" data-optical-capture="text">
                Point tools leave conversations disconnected from customer
                records, schedules, and team follow-ups. StarX Flow keeps every
                handoff inside one tenant-isolated workspace.
              </p>
              <div className="pt-2">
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
                    className="py-7 first:pt-0 last:pb-0 grid grid-cols-1 sm:grid-cols-12 gap-4 items-start"
                    data-optical-capture="box"
                  >
                    <div className="sm:col-span-4 flex items-center gap-3">
                      <span className="font-mono text-xs text-[#34D399]" data-optical-capture="text">
                        {item.step}
                      </span>
                      <Icon size={17} className="text-[#A4C7B5]" />
                      <span className="text-xs font-mono uppercase tracking-wider text-[#A4C7B5]" data-optical-capture="text">
                        {item.label}
                      </span>
                    </div>
                    <div className="sm:col-span-8 space-y-2.5">
                      <h3 className="text-lg sm:text-xl font-medium text-[#FAFAFA] tracking-tight" data-optical-capture="text">
                        {item.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-[#A4C7B5]" data-optical-capture="text">
                        {item.detail}
                      </p>
                      <Link href={item.href} className="sx-text-action text-xs pt-1">
                        <span>{item.cta}</span>
                        <ArrowUpRight size={14} />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 3. INTERACTIVE PILLAR DEEP DIVE */}
      <section
        className="py-20 sm:py-28 border-b border-[#0D4729]/70 bg-[#010B06]"
        data-optical-capture="box"
      >
        <div className="sx-wrap space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-4 max-w-2xl">
              <div className="sx-eyebrow" data-optical-capture="text">
                <span className="sx-eyebrow-rule" />
                <span>Inside the Workspace</span>
              </div>
              <h2 className="sx-display-lg" data-optical-capture="text">
                Built for clarity under real{" "}
                <span className="sx-serif-italic">operational load.</span>
              </h2>
            </div>

            <div
              className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-full border border-[#0D4729] bg-[#02110A]"
              role="tablist"
              aria-label="Core capability deep dive"
            >
              {(
                [
                  ["inbox", "Unified Inbox"],
                  ["workforce", "AI Workforce"],
                  ["automation", "Automation"],
                  ["operations", "Operations"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === key}
                  onClick={() => setActiveTab(key)}
                  className={`px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    activeTab === key
                      ? "bg-[#D6F7E8] text-[#010B06]"
                      : "text-[#A4C7B5] hover:text-[#FAFAFA]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div
            className="rounded-2xl border border-[#1E623D]/60 bg-[#02110A] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
            data-optical-capture="box"
          >
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-mono uppercase tracking-[0.12em] text-[#34D399]" data-optical-capture="text">
                {currentTab.eyebrow}
              </p>
              <h3 className="sx-display-md" data-optical-capture="text">
                {currentTab.headline}
              </h3>
              <p className="sx-body" data-optical-capture="text">
                {currentTab.description}
              </p>
            </div>
            <div className="lg:col-span-6 space-y-5">
              <ul className="space-y-3.5">
                {currentTab.points.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-3 rounded-xl border border-[#0D4729] bg-[#071D13] px-4 py-3.5 text-sm text-[#E3F3E8]"
                    data-optical-capture="box"
                  >
                    <Check size={16} className="text-[#10B981] shrink-0 mt-0.5" />
                    <span data-optical-capture="text">{point}</span>
                  </li>
                ))}
              </ul>

              <OpticalScene
                className="rounded-xl border border-[#1E623D]/70 min-h-[116px]"
                settings={showcaseSettings}
                backdrop={
                  <OpticalBackdrop label="Workspace optical status layer" className="overflow-hidden">
                    <div
                      className="p-4 flex items-center justify-between gap-4 min-h-[116px] bg-[#010B06]"
                      data-optical-capture="box"
                    >
                      <div className="space-y-1">
                        <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#34D399]" data-optical-capture="text">
                          ACTIVE MODULE · {currentTab.eyebrow}
                        </p>
                        <p className="text-sm font-medium text-[#FAFAFA]" data-optical-capture="text">
                          Workspace-scoped execution &amp; human takeover ready
                        </p>
                      </div>
                      <span className="h-9 w-24 rounded-lg border border-[#34D399]/50 bg-[#0C3A22]" data-optical-capture="box" />
                    </div>
                  </OpticalBackdrop>
                }
              >
                <div className="h-full min-h-[116px] p-3 flex items-end justify-end gap-2.5 pointer-events-none">
                  <OpticalSurface
                    as="div"
                    optics={{ material: "Architectural Glass", shape: "slab", layer: 1, elevation: 18, radius: 12 }}
                    className="px-3.5 py-2 rounded-xl text-[11px] font-mono text-[#D6F7E8]"
                  >
                    <span data-optical-label="">Tenant RLS</span>
                  </OpticalSurface>
                  <OpticalSurface
                    as="div"
                    optics={{ material: "Crystal Glass", shape: "capsule", layer: 3, elevation: 34, clearCenter: true }}
                    className="px-3.5 py-2 rounded-full text-[11px] font-mono text-[#FAFAFA]"
                  >
                    <span data-optical-label="">Human Takeover</span>
                  </OpticalSurface>
                </div>
              </OpticalScene>
            </div>
          </div>
        </div>
      </section>

      {/* 4. CONNECTED ECOSYSTEM LEDGER */}
      <section
        className="py-20 sm:py-28 border-b border-[#0D4729]/70 bg-[#02110A]"
        data-optical-capture="box"
      >
        <div className="sx-wrap">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 space-y-5">
              <div className="sx-eyebrow" data-optical-capture="text">
                <span className="sx-eyebrow-rule" />
                <span>Connected Ecosystem</span>
              </div>
              <h2 className="sx-display-lg" data-optical-capture="text">
                Channels, calendars, and billing{" "}
                <span className="sx-serif-italic">honestly mapped.</span>
              </h2>
              <p className="sx-body" data-optical-capture="text">
                Every integration lists its exact operational status. Direct
                channels and calendar connections work out of the box, while Meta
                channels remain gated on business authorization and Meta App
                Review approval.
              </p>
              <Link href="/integrations" className="sx-text-action">
                <span>View the integrations directory</span>
                <ArrowRight size={15} />
              </Link>
            </div>

            <div className="lg:col-span-7 divide-y divide-[#0D4729] border-t border-b border-[#0D4729]">
              {ecosystemRows.map((row) => (
                <div
                  key={row.name}
                  className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-baseline"
                  data-optical-capture="box"
                >
                  <div className="sm:col-span-5">
                    <p className="text-sm font-medium text-[#FAFAFA]" data-optical-capture="text">
                      {row.name}
                    </p>
                    <p className="text-[11px] font-mono text-[#4E9D77] mt-0.5" data-optical-capture="text">
                      {row.category}
                    </p>
                  </div>
                  <div className="sm:col-span-4">
                    <p className="text-xs text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                      {row.detail}
                    </p>
                  </div>
                  <div className="sm:col-span-3 sm:text-right">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-mono border ${
                        row.status === "Available" || row.status === "Merchant of Record"
                          ? "border-[#1E623D] bg-[#071D13] text-[#34D399]"
                          : "border-[#4E9D77]/40 bg-[#042515] text-[#D6F7E8]"
                      }`}
                      data-optical-capture="text"
                    >
                      {row.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 5. MOBILE COMPANION & TRUST */}
      <section
        className="py-20 sm:py-28 border-b border-[#0D4729]/70 bg-[#010B06]"
        data-optical-capture="box"
      >
        <div className="sx-wrap space-y-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-5">
              <div className="sx-eyebrow" data-optical-capture="text">
                <span className="sx-eyebrow-rule" />
                <span>Mobile Companion</span>
              </div>
              <h2 className="sx-display-lg" data-optical-capture="text">
                Your workspace on{" "}
                <span className="sx-serif-italic">Android.</span>
              </h2>
              <p className="sx-body" data-optical-capture="text">
                Review customer threads, check scheduled appointments, manage CRM
                records, and receive privacy-redacted notifications from the
                native Android companion—backed by workspace-scoped offline
                caching.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="rounded-xl border border-[#0D4729] bg-[#02110A] p-4 space-y-1.5" data-optical-capture="box">
                  <Smartphone size={16} className="text-[#34D399]" />
                  <p className="text-sm font-medium text-[#FAFAFA]" data-optical-capture="text">
                    Offline mutation queue
                  </p>
                  <p className="text-xs text-[#A4C7B5]" data-optical-capture="text">
                    Scoped SQLDelight caches reconcile queued updates cleanly when connectivity returns.
                  </p>
                </div>
                <div className="rounded-xl border border-[#0D4729] bg-[#02110A] p-4 space-y-1.5" data-optical-capture="box">
                  <MessageSquare size={16} className="text-[#34D399]" />
                  <p className="text-sm font-medium text-[#FAFAFA]" data-optical-capture="text">
                    Privacy-safe alerts
                  </p>
                  <p className="text-xs text-[#A4C7B5]" data-optical-capture="text">
                    Push notifications redact sensitive intake fields while keeping staff responsive.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 flex justify-center">
              <figure
                className="relative p-3 rounded-[2rem] border border-[#1E623D] bg-[#02110A] shadow-[0_28px_72px_rgba(1,11,6,0.9)] max-w-[290px]"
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
                <figcaption className="mt-3 text-center text-[11px] font-mono text-[#A4C7B5]" data-optical-capture="text">
                  StarX Flow Android · Workspace sign-in
                </figcaption>
              </figure>
            </div>
          </div>

          {/* Trust & Governance Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8 border-t border-[#0D4729]">
            <article className="rounded-2xl border border-[#0D4729] bg-[#02110A] p-6 space-y-3" data-optical-capture="box">
              <ShieldCheck size={20} className="text-[#34D399]" />
              <h3 className="text-base font-medium text-[#FAFAFA]" data-optical-capture="text">
                Tenant-isolated architecture
              </h3>
              <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                Every database query, knowledge vector lookup, and API mutation binds strictly to the authenticated user&apos;s selected workspace via Row Level Security.
              </p>
              <Link href="/security" className="sx-text-action text-xs">
                <span>Read security architecture</span>
                <ArrowUpRight size={14} />
              </Link>
            </article>

            <article className="rounded-2xl border border-[#0D4729] bg-[#02110A] p-6 space-y-3" data-optical-capture="box">
              <Lock size={20} className="text-[#34D399]" />
              <h3 className="text-base font-medium text-[#FAFAFA]" data-optical-capture="text">
                Encrypted intake &amp; GDPR
              </h3>
              <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                Digital waivers encrypt responses with AES-256-GCM and include built-in Art. 15 export and Art. 17 erasure controls inside workspace settings.
              </p>
              <Link href="/privacy" className="sx-text-action text-xs">
                <span>Review privacy policy</span>
                <ArrowUpRight size={14} />
              </Link>
            </article>

            <article className="rounded-2xl border border-[#0D4729] bg-[#02110A] p-6 space-y-3" data-optical-capture="box">
              <Users size={20} className="text-[#34D399]" />
              <h3 className="text-base font-medium text-[#FAFAFA]" data-optical-capture="text">
                Predictable flat subscriptions
              </h3>
              <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                Paid workspace plans start at ${CANONICAL_PLANS.starter.price} USD/month with zero booking commissions, billed through Creem as Merchant of Record.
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
            "radial-gradient(ellipse 65% 70% at 50% 100%, rgba(12, 58, 34, 0.52), transparent 72%)",
        }}
      >
        <div className="sx-wrap flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <div className="sx-eyebrow" data-optical-capture="text">
              <span className="sx-eyebrow-rule" />
              <span>Get Started</span>
            </div>
            <h2 className="sx-display-lg" data-optical-capture="text">
              Put your business{" "}
              <span className="sx-serif-italic">in intelligent flow.</span>
            </h2>
            <p className="sx-lead" data-optical-capture="text">
              Start a 14-day evaluation workspace or schedule a guided walkthrough tailored to your team&apos;s channels and calendar setup.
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

import Link from "next/link";
import { ArrowRight, ArrowUpRight, Bot, CalendarDays, GitBranch, Inbox, ShieldCheck, Users } from "lucide-react";
import { PublicClosingBand, PublicHero } from "@/components/PublicStory";
import { ProductEvidence } from "@/components/public/ProductEvidence";
import { ArchitecturalRule, EditorialReveal } from "@/components/PublicMotion";

const architecturePillars = [
  {
    name: "Unified Inbox & Takeover",
    href: "/ai-customer-support",
    icon: Inbox,
    summary:
      "Consolidate incoming threads from Website Chat, Resend Email, and authorized Meta messaging channels into one workspace queue with live staff takeover.",
    capabilities: [
      "Channel filtering across Web Chat, verified Email, WhatsApp, Instagram, and Messenger",
      "AI conversation summaries and policy-grounded smart reply drafts",
      "One-click pause of AI automation when a teammate steps in",
    ],
  },
  {
    name: "AI Workforce & Playground",
    href: "/ai-agents",
    icon: Bot,
    summary:
      "Configure specialized AI workers seeded across 19 industry categories and 153 business types, with personality controls, website extraction, gap detection, and Playground testing.",
    capabilities: [
      "Automatic multilingual responses calibrated to workspace policy rules",
      "Verified appointment booking, gap alerts, and transparent AI activity logs",
      "Safe preview testing in AI Playground without live customer messages",
    ],
  },
  {
    name: "CRM, Lead Finder & Sequences",
    href: "/features#customers",
    icon: Users,
    summary:
      "Connect every conversation to deduplicated customer profiles, stale lead alerts, saved filters, pipeline stages, and consent-aware follow-up sequences.",
    capabilities: [
      "Duplicate contact detection and profile merging across channels",
      "Stale lead detection, saved CRM filters, and built-in Lead Finder",
      "Opt-in sequence enrollment with automatic unsubscribe handling",
    ],
  },
  {
    name: "Workflows & Operations",
    href: "/business-workflow-automation",
    icon: GitBranch,
    summary:
      "Coordinate triggers, conditions, calendar bookings, digital intake forms, orders, and team tasks from one AI-powered Business Operating System.",
    capabilities: [
      "Two-way Google Calendar and Microsoft Outlook availability sync",
      "Non-clinical digital intake checklists and private tokenized form links",
      "Service order tracking, team tasks, and workspace analytics",
    ],
  },
] as const;

export function ProductClient() {
  return (
    <div className="sx-surface-obsidian">
      <PublicHero
        section="Platform Overview"
        title={
          <>
            The Business OS from{" "}
            <span className="text-[#A4C7B5] font-normal">enquiry to outcome.</span>
          </>
        }
        lead="StarX Flow bridges the gap between customer conversations and back-office execution. Explore how a single request moves across your inbox, AI workforce, CRM, and calendar."
        aside={<ProductEvidence capability="takeover" />}
      />

      <section className="py-20 sm:py-28 bg-[#02110A] border-b border-[#0D4729]/70" data-optical-capture="box">
        <div className="sx-wrap space-y-14">
          <EditorialReveal className="max-w-2xl space-y-4">
            <div className="sx-eyebrow" data-optical-capture="text">
              <span className="sx-eyebrow-rule" />
              <span>System Modules</span>
            </div>
            <h2 className="sx-display-lg" data-optical-capture="text">
              Four connected layers,{" "}
              <span className="text-[#A4C7B5] font-normal">one shared data model.</span>
            </h2>
            <p className="sx-body" data-optical-capture="text">
              Every module reads from and writes to the same workspace, eliminating fragile manual copy-paste between messaging, CRM, and scheduling.
            </p>
          </EditorialReveal>

          <ArchitecturalRule />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {architecturePillars.map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <EditorialReveal key={pillar.name} delay={idx * 0.05}>
                  <article
                    className="h-full rounded-2xl border border-[#0D4729] bg-[#010B06] p-7 flex flex-col justify-between gap-6 transition-transform duration-200 hover:-translate-y-0.5"
                    data-optical-capture="box"
                  >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#071D13] border border-[#1E623D] text-[#34D399]">
                        <Icon size={18} />
                      </span>
                      <Link
                        href={pillar.href}
                        className="inline-flex items-center gap-1 text-xs font-mono text-[#A4C7B5] hover:text-[#34D399] transition-colors"
                      >
                        <span>Inspect module</span>
                        <ArrowUpRight size={14} />
                      </Link>
                    </div>
                    <h3 className="text-xl font-medium text-[#FAFAFA] tracking-tight" data-optical-capture="text">
                      {pillar.name}
                    </h3>
                    <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                      {pillar.summary}
                    </p>
                  </div>

                  <ul className="space-y-2.5 pt-4 border-t border-[#0D4729]">
                    {pillar.capabilities.map((cap) => (
                      <li
                        key={cap}
                        className="text-xs text-[#E3F3E8] flex items-start gap-2.5"
                        data-optical-capture="text"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] mt-1.5 shrink-0" />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              </EditorialReveal>
              );
            })}
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-20 bg-[#010B06]" data-optical-capture="box">
        <div className="sx-wrap space-y-10">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-mono uppercase tracking-wider text-[#34D399]">
              Module Directory
            </div>
            <h2 className="sx-display-md" data-optical-capture="text">
              Explore every module in StarX Flow.
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "AI Workforce", detail: "Grounded assistants & guardrails", href: "/ai-agents" },
              { label: "Unified Inbox", detail: "Web Chat & verified Email threads", href: "/ai-customer-support" },
              { label: "CRM & Segments", detail: "Deduplication & stale lead alerts", href: "/features#customers" },
              { label: "Calendar & Bookings", detail: "Google & Outlook live availability", href: "/how-it-works#schedule" },
              { label: "Workflow Automation", detail: "Templates & failure recovery", href: "/business-workflow-automation" },
              { label: "Orders & Tasks", detail: "Service fulfillment & team queues", href: "/features" },
              { label: "Analytics", detail: "Volume & AI resolution telemetry", href: "/features" },
              { label: "Knowledge Base", detail: "Website extraction & gap alerts", href: "/ai-agents" },
              { label: "How It Works", detail: "Enquiry-to-booking walkthrough", href: "/how-it-works" },
              { label: "Mobile App", detail: "Native Android companion app", href: "/app" },
              { label: "Security & Privacy", detail: "Workspace isolation & RLS", href: "/security" },
              { label: "Integrations", detail: "Approved channels & calendars", href: "/integrations" },
            ].map((mod) => (
              <Link
                key={mod.label}
                href={mod.href}
                className="rounded-xl border border-white/10 bg-[#0A1118]/75 hover:border-emerald-400/50 px-4 py-3.5 transition-colors flex flex-col justify-between gap-1.5"
              >
                <span className="text-sm font-medium text-[#F1F5F9]">{mod.label}</span>
                <span className="text-xs text-[#9CA9B8]">{mod.detail}</span>
              </Link>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center pt-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#34D399]">
              <CalendarDays size={15} />
              <span>Scheduling &amp; Integrity</span>
            </div>
            <h2 className="sx-display-md" data-optical-capture="text">
              Conflict-free slot reservation in your workspace timezone.
            </h2>
            <p className="sx-body" data-optical-capture="text">
              Public booking links, staff calendar actions, and AI scheduling tools evaluate the same opening hours, service durations, and external calendar busy intervals.
            </p>
          </div>
          <div className="rounded-2xl border border-[#0D4729] bg-[#02110A] p-6 space-y-4" data-optical-capture="box">
            <div className="flex items-center gap-2 text-xs font-mono text-[#D6F7E8]">
              <ShieldCheck size={15} className="text-[#10B981]" />
              <span>Workspace Governance</span>
            </div>
            <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
              All API mutations validate the user&apos;s selected workspace role on the server. Subscription billing and GDPR controls are restricted to authorized workspace owners.
            </p>
            <div className="flex flex-wrap gap-4 pt-1">
              <Link href="/security" className="sx-text-action text-xs">
                <span>Security architecture</span>
                <ArrowRight size={14} />
              </Link>
              <Link href="/integrations" className="sx-text-action text-xs">
                <span>Supported integrations</span>
                <ArrowRight size={14} />
              </Link>
              <Link href="/app" className="sx-text-action text-xs">
                <span>Explore the mobile app</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
          </div>
        </div>
      </section>

      <PublicClosingBand />
    </div>
  );
}

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PublicClosingBand, PublicHero } from "@/components/PublicStory";

const featureGroups = [
  {
    id: "customers",
    label: "Customers & Communications",
    intro:
      "Keep every conversation, contact profile, and follow-up sequence synchronized across your team.",
    items: [
      {
        title: "Unified Inbox",
        detail:
          "Filter incoming conversations by channel, search customer threads, view AI-suggested drafts, and toggle human takeover with real-time presence.",
        href: "/ai-customer-support",
      },
      {
        title: "CRM & Deal Pipelines",
        detail:
          "Manage leads, deal stages, customer identities, and activity histories in one workspace-scoped database.",
      },
      {
        title: "Lead Finder & Segmentation",
        detail:
          "Discover business prospects within workspace quotas, filter by segment (such as high-fit or opted-in), and track consent explicitly.",
      },
      {
        title: "Automated Sequences",
        detail:
          "Enroll consented contacts into multi-step follow-up sequences with automatic unsubscribe handling.",
      },
    ],
  },
  {
    id: "intelligence",
    label: "AI Workforce & Automation",
    intro:
      "Deploy specialized AI assistants backed by your business knowledge and inspectable workflow logic.",
    items: [
      {
        title: "Autonomous AI Fleet",
        detail:
          "Create role-specific AI workers with tailored prompts, strict tool permissions, and micro-cost/quota metering.",
        href: "/ai-agents",
      },
      {
        title: "RAG Knowledge Base",
        detail:
          "Ingest service menus, pricing, and policy documents so AI answers stay grounded in your verified business facts.",
      },
      {
        title: "Isolated AI Playground",
        detail:
          "Test multi-turn customer scenarios and tool behavior in simulation mode without mutating live appointments or CRM rows.",
      },
      {
        title: "Visual Workflow Engine",
        detail:
          "Connect triggers, conditions, and actions for confirmations, reminders, and post-visit follow-up with durable queue recovery.",
        href: "/business-workflow-automation",
      },
    ],
  },
  {
    id: "operations",
    label: "Scheduling & Daily Operations",
    intro:
      "Coordinate staff rosters, external calendars, digital intake waivers, orders, and internal tasks.",
    items: [
      {
        title: "Appointments & Calendar Sync",
        detail:
          "Two-way OAuth synchronization with Google Calendar and Microsoft Outlook, respecting opening hours and service durations.",
        href: "/integrations",
      },
      {
        title: "Digital Waivers & Intake",
        detail:
          "Publish intake templates, issue tokenized signing links, and store signed responses encrypted with AES-256-GCM.",
      },
      {
        title: "Orders & Team Tasks",
        detail:
          "Create server-validated service orders with idempotent submission and assign operational tasks linked to customer leads.",
      },
      {
        title: "Business OS Analytics & GDPR",
        detail:
          "Review workspace telemetry, manage team roles, and execute GDPR Art. 15 export or Art. 17 erasure controls.",
        href: "/security",
      },
    ],
  },
] as const;

export function FeaturesClient() {
  return (
    <div className="sx-surface-obsidian">
      <PublicHero
        section="Capabilities"
        align="center"
        title={
          <>
            Every capability inside the{" "}
            <span className="text-[#34D399]">Business OS.</span>
          </>
        }
        lead="Explore the customer communication, AI workforce, automation, and operational tools included in a StarX Flow workspace."
        showActions={false}
      />

      <div className="py-20 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <nav
            aria-label="Feature groups"
            className="lg:col-span-3 lg:sticky lg:top-28 rounded-2xl border border-[#0D4729] bg-[#010B06] p-5 space-y-2"
            data-optical-capture="box"
          >
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#4E9D77] mb-3" data-optical-capture="text">
              Domains
            </p>
            {featureGroups.map((group) => (
              <a
                key={group.id}
                href={`#${group.id}`}
                className="block py-2 px-3 rounded-lg text-sm text-[#E3F3E8] hover:bg-[#071D13] hover:text-[#34D399] transition-colors"
                data-optical-capture="text"
              >
                {group.label}
              </a>
            ))}
          </nav>

          <div className="lg:col-span-9 space-y-20">
            {featureGroups.map((group) => (
              <section key={group.id} id={group.id} className="space-y-8 scroll-mt-28">
                <div className="space-y-3 border-b border-[#0D4729] pb-6">
                  <h2 className="sx-display-md" data-optical-capture="text">
                    {group.label}
                  </h2>
                  <p className="sx-body max-w-2xl" data-optical-capture="text">
                    {group.intro}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {group.items.map((item) => (
                    <article
                      key={item.title}
                      className="rounded-2xl border border-[#0D4729] bg-[#010B06] p-6 flex flex-col justify-between gap-4"
                      data-optical-capture="box"
                    >
                      <div className="space-y-2.5">
                        <h3 className="text-base font-medium text-[#FAFAFA]" data-optical-capture="text">
                          {item.title}
                        </h3>
                        <p className="text-sm text-[#A4C7B5] leading-relaxed" data-optical-capture="text">
                          {item.detail}
                        </p>
                      </div>
                      {"href" in item && item.href && (
                        <Link
                          href={item.href}
                          className="sx-text-action text-xs pt-1"
                        >
                          <span>Learn more</span>
                          <ArrowUpRight size={14} />
                        </Link>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>

      <PublicClosingBand />
    </div>
  );
}

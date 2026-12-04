import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Directory, PublicClosingBand, PublicHero, Questions } from "@/components/PublicStory";
import { ProductWalkthrough } from "@/components/ProductWalkthrough";
import { JsonLd, faqPageSchema, softwareApplicationSchema, webPageSchema } from "@/components/seo/SchemaMarkup";
import { SEO_CONFIG, getCanonicalUrl } from "@/lib/seoConfig";

export const metadata: Metadata = {
  title: "AI Agents for Business Automation | Autonomous Workforce | StarX Flow",
  description:
    "Deploy autonomous AI agents that perform real business actions: scheduling appointments, updating CRM records, processing orders, and orchestrating operational workflows.",
  alternates: {
    canonical: getCanonicalUrl("/ai-agents"),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `AI Agents for Business Automation | ${SEO_CONFIG.siteName}`,
    description:
      "Deploy autonomous AI agents that perform real business actions: scheduling appointments, updating CRM records, and orchestrating workflows.",
    url: getCanonicalUrl("/ai-agents"),
    images: [{ url: SEO_CONFIG.defaultOgImage, width: 1200, height: 630, alt: "AI Agents for Business" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `AI Agents for Business Automation | ${SEO_CONFIG.siteName}`,
    description: "Deploy autonomous AI agents for customer communication, scheduling, and workflow execution.",
    images: [SEO_CONFIG.defaultOgImage],
  },
};

const faqs = [
  {
    question: "What are AI agents for business?",
    answer:
      "AI agents for business are autonomous software entities powered by large language models that understand context, evaluate goals, and execute real actions through tool calling and API integrations — such as booking calendar slots, looking up customer history, or updating CRM tags.",
  },
  {
    question: "How do StarX Flow AI agents differ from standard AI chatbots?",
    answer:
      "Standard chatbots only return static text or basic answers. StarX Flow AI agents possess executable operational tools: they can query live Google Calendar availability, execute ISO-8601 conflict checks, create verified appointments, update customer profiles, and trigger automated event workflows.",
  },
  {
    question: "What tools and actions can the AI agents perform?",
    answer:
      "Our agents feature strictly validated Zod schemas for: checkCalendarAvailability, bookAppointment, modifyAppointment, cancelAppointment, lookupCustomer, updateCustomerProfile, and getOrderStatus.",
  },
  {
    question: "What happens if an AI agent encounters an ambiguous request?",
    answer:
      "The agent asks clarifying questions to gather required parameters. If the request remains outside its operational policy or knowledge boundary, it gracefully transfers control to a human team member in the unified dashboard.",
  },
  {
    question: "Do I need engineering skills or Python to configure AI agents?",
    answer:
      "No. While developer frameworks like LangChain or AutoGen require code, StarX Flow provides a complete, visual no-code interface where you configure roles, tone, knowledge, and tool permissions in minutes.",
  },
];

export default function AIAgentsPage() {
  const jsonLd = [
    {
      ...webPageSchema(
        getCanonicalUrl("/ai-agents"),
        "AI Agents for Business Automation",
        "Autonomous AI agents and workforce for business operations, scheduling, and customer communication."
      ),
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SEO_CONFIG.siteUrl },
          { "@type": "ListItem", position: 2, name: "AI Agents", item: getCanonicalUrl("/ai-agents") },
        ],
      },
    },
    softwareApplicationSchema(),
    faqPageSchema(faqs),
  ];

  return (
    <div className="sx-surface-obsidian">
      {jsonLd.map((schema, i) => (
        <JsonLd key={i} data={schema} />
      ))}

      <PublicHero
        section="AI Workforce"
        title={
          <>
            Specialist AI workers with a{" "}
            <span className="text-[#A4C7B5] font-normal">defined remit.</span>
          </>
        }
        lead="Assign each AI worker clear instructions, grounded workspace knowledge, and strict tool permissions. Validate multi-turn behavior in the isolated Playground before going live."
        aside={<ProductWalkthrough initial={1} />}
      />

      <section className="py-16 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-12">
          <div className="max-w-2xl space-y-3">
            <div className="sx-eyebrow" data-optical-capture="text">
              <span className="sx-eyebrow-rule" />
              <span>Operational Guardrails</span>
            </div>
            <h2 className="sx-display-md" data-optical-capture="text">
              How AI workers operate safely inside your workspace
            </h2>
          </div>

          <Directory
            rows={[
              [
                "Role & tool scoping",
                "Define each worker's responsibilities, escalation keywords, and explicitly permitted tools without touching code.",
              ],
              [
                "Grounded RAG knowledge",
                "Connect service catalogs, opening hours, and business policies so replies stay anchored in verified workspace documents.",
              ],
              [
                "Isolated AI Playground",
                "Run simulated conversations and inspect tool invocations with zero live writes to appointments or customer records.",
              ],
              [
                "Metering & human handoff",
                "Enforce per-workspace quotas cleanly and route edge cases directly to staff inside the Unified Inbox.",
              ],
            ]}
          />

          <Questions faqs={faqs} />

          <div>
            <Link href="/integrations" className="sx-text-action">
              <span>Explore supported integrations</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      <PublicClosingBand />
    </div>
  );
}

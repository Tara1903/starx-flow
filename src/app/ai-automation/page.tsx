import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Directory, PublicClosingBand, PublicHero, Questions } from "@/components/PublicStory";
import { ProductEvidence } from "@/components/public/ProductEvidence";
import { JsonLd, faqPageSchema, softwareApplicationSchema, webPageSchema } from "@/components/seo/SchemaMarkup";
import { SEO_CONFIG, getCanonicalUrl } from "@/lib/seoConfig";

export const metadata: Metadata = {
  title: "AI Automation for Business | Business Operating System | StarX Flow",
  description:
    "Unify customer conversations, industry-grounded AI workers (153 business types), Google & Outlook Calendar sync, CRM pipelines, and workflow automation.",
  alternates: {
    canonical: getCanonicalUrl("/ai-automation"),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `AI Automation for Business | ${SEO_CONFIG.siteName}`,
    description:
      "Unify conversational AI, live Web Chat & Email support, Google Calendar sync, and workflow automation.",
    url: getCanonicalUrl("/ai-automation"),
    images: [{ url: SEO_CONFIG.defaultOgImage, width: 1200, height: 630, alt: "AI Automation for Business" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `AI Automation for Business | ${SEO_CONFIG.siteName}`,
    description: "Unify conversational AI, calendar conflict checks, CRM, and operational workflows.",
    images: [SEO_CONFIG.defaultOgImage],
  },
};

const faqs = [
  {
    question: "What is AI business automation?",
    answer:
      "AI business automation is the application of large language models, generative AI, and autonomous software agents to handle customer communication, appointment booking, CRM updates, and repetitive operational tasks without manual human effort.",
  },
  {
    question: "How does StarX Flow differ from traditional automation tools like Zapier?",
    answer:
      "Traditional tools like Zapier connect APIs via rigid 'if-this-then-that' rules requiring separate apps. StarX Flow is an all-in-one AI operating system uniting Web Chat & verified Email (with Meta WhatsApp & Instagram pending Meta App Review), grounded website knowledge, two-way calendar conflict checks, CRM, and an AI Playground sandbox.",
  },
  {
    question: "How does my business set up StarX Flow?",
    answer:
      "Select from 19 industry categories and 153 business types to seed tone and templates automatically, connect Google Calendar or Outlook, extract your public website pages into the knowledge base, test in the AI Playground sandbox, and publish Website Chat or verified Business Email (Meta channels await App Review approval).",
  },
  {
    question: "What language models power StarX Flow's AI automation?",
    answer:
      "StarX Flow utilizes a resilient multi-tier LLM architecture combining Google Gemini with NVIDIA NIM inference, backed by deterministic workflow rules and human handoff controls.",
  },
  {
    question: "Does StarX Flow require any software downloads for my clients?",
    answer:
      "No. Your clients interact with your business naturally using the messaging apps they already have on their phones, or via your website chat widget.",
  },
];

export default function AIAutomationPage() {
  const jsonLd = [
    {
      ...webPageSchema(
        getCanonicalUrl("/ai-automation"),
        "AI Automation for Business",
        "Autonomous AI business automation platform for modern businesses."
      ),
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SEO_CONFIG.siteUrl },
          { "@type": "ListItem", position: 2, name: "AI Automation", item: getCanonicalUrl("/ai-automation") },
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
        section="Business Automation"
        title={
          <>
            Automate repeatable work{" "}
            <span className="text-[#A4C7B5] font-normal">without losing oversight.</span>
          </>
        }
        lead="Unify customer intake, live calendar scheduling, CRM updates, and post-visit follow-up inside one workspace where staff remain in command."
        aside={<ProductEvidence capability="receptionist" />}
      />

      <section className="py-16 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-12">
          <h2 className="sx-display-md" data-optical-capture="text">
            End-to-end operational continuity
          </h2>
          <Directory
            rows={[
              [
                "Customer intake",
                "Capture enquiries from website chat, email, and supported channels alongside unified customer identity.",
              ],
              [
                "Live calendar evaluation",
                "Check connected Google Calendar or Outlook schedules in your workspace timezone before reserving slots.",
              ],
              [
                "Durable follow-through",
                "Coordinate follow-up sequences, staff tasks, and digital waivers inside one inspectable execution log.",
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

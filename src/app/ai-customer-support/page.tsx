import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Directory, PublicClosingBand, PublicHero, Questions } from "@/components/PublicStory";
import { ProductEvidence } from "@/components/public/ProductEvidence";
import { JsonLd, faqPageSchema, softwareApplicationSchema, webPageSchema } from "@/components/seo/SchemaMarkup";
import { SEO_CONFIG, getCanonicalUrl } from "@/lib/seoConfig";

export const metadata: Metadata = {
  title: "AI Customer Support Software & Unified Inbox | StarX Flow",
  description:
    "Deliver grounded customer support across Website Chat, verified Email, WhatsApp, Instagram, and Messenger (Meta App Review approved), featuring AI thread summaries and 1-click human handoff.",
  alternates: {
    canonical: getCanonicalUrl("/ai-customer-support"),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `AI Customer Support Software | ${SEO_CONFIG.siteName}`,
    description:
      "Unify Website Chat and Business Email support with grounded workspace knowledge, AI summaries, smart reply drafts, and 1-click human takeover.",
    url: getCanonicalUrl("/ai-customer-support"),
    images: [{ url: SEO_CONFIG.defaultOgImage, width: 1200, height: 630, alt: "AI Customer Support Software" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `AI Customer Support Software | ${SEO_CONFIG.siteName}`,
    description: "Unified customer support across Web Chat, Email, WhatsApp, Instagram, and Messenger with human takeover.",
    images: [SEO_CONFIG.defaultOgImage],
  },
};

const faqs = [
  {
    question: "What is AI customer support software?",
    answer:
      "AI customer support software uses large language models and Retrieval-Augmented Generation (RAG) to understand incoming customer questions and provide immediate, contextually accurate answers based on your company's documentation, knowledge bases, and FAQs.",
  },
  {
    question: "How does StarX Flow prevent AI hallucinations in customer service?",
    answer:
      "StarX Flow enforces strict RAG grounding. The language model is provided with semantic chunks extracted directly from your verified business profile, price sheets, and policies. If a question falls outside the uploaded knowledge, the AI politely offers to transfer the conversation to a human team member.",
  },
  {
    question: "Which communication channels are supported for customer support?",
    answer:
      "StarX Flow provides native support for Website Chat widgets (/widget.js), Resend Email, and Meta-approved WhatsApp Business Cloud API, Instagram Direct, and Messenger. Workspaces connect their own authorized accounts, and standard 24-hour Meta messaging window rules apply.",
  },
  {
    question: "How does human agent handoff work?",
    answer:
      "Whenever a customer asks for a human or an inquiry requires managerial judgment, the AI updates the conversation status to 'Needs Attention'. Staff can reply directly inside the unified dashboard inbox, automatically pausing the AI.",
  },
  {
    question: "Does StarX Flow charge per resolution like Intercom?",
    answer:
      "StarX Flow uses flat-rate monthly subscriptions with plan-based conversation allowances. See the pricing page for current plans.",
  },
];

export default function AICustomerSupportPage() {
  const jsonLd = [
    {
      ...webPageSchema(
        getCanonicalUrl("/ai-customer-support"),
        "AI Customer Support Software & Chatbots",
        "Omnichannel AI customer support software with RAG knowledge retrieval and human-in-the-loop handoff."
      ),
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SEO_CONFIG.siteUrl },
          { "@type": "ListItem", position: 2, name: "AI Customer Support", item: getCanonicalUrl("/ai-customer-support") },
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
        section="Unified Inbox & Support"
        title={
          <>
            One conversation,{" "}
            <span className="text-[#A4C7B5] font-normal">shared team context.</span>
          </>
        }
        lead="Receive inbound requests, inspect AI-suggested responses grounded in your policies, and hand threads to a teammate with a single click."
        aside={<ProductEvidence capability="inbox" />}
      />

      <section className="py-16 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-12">
          <h2 className="sx-display-md" data-optical-capture="text">
            Support architecture built for human handoff
          </h2>
          <Directory
            rows={[
              [
                "Channel triage",
                "Filter threads across Website Chat, Email, and connected Meta messaging channels inside one inbox.",
              ],
              [
                "Grounded AI drafts",
                "Retrieve answers directly from uploaded service documents, hours, and cancellation rules.",
              ],
              [
                "Instant human takeover",
                "Step into any thread to pause AI automation immediately and respond as a staff member.",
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

import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Directory, PublicClosingBand, PublicHero, Questions } from "@/components/PublicStory";
import { ProductWalkthrough } from "@/components/ProductWalkthrough";
import { JsonLd, faqPageSchema, softwareApplicationSchema, webPageSchema } from "@/components/seo/SchemaMarkup";
import { SEO_CONFIG, getCanonicalUrl } from "@/lib/seoConfig";

export const metadata: Metadata = {
  title: "AI Customer Support Software & Chatbots | StarX Flow",
  description:
    "Deliver instant 24/7 customer support across WhatsApp, Instagram, and Web. StarX Flow resolves routine inquiries automatically with RAG knowledge retrieval and human handoff.",
  alternates: {
    canonical: getCanonicalUrl("/ai-customer-support"),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `AI Customer Support Software | ${SEO_CONFIG.siteName}`,
    description:
      "Deliver instant 24/7 customer support across WhatsApp, Instagram, and Web. Grounded answers, calendar booking, and seamless human handoff.",
    url: getCanonicalUrl("/ai-customer-support"),
    images: [{ url: SEO_CONFIG.defaultOgImage, width: 1200, height: 630, alt: "AI Customer Support Software" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `AI Customer Support Software | ${SEO_CONFIG.siteName}`,
    description: "Instant 24/7 customer support across WhatsApp, Instagram, and Web with flat pricing.",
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
      "StarX Flow provides native support for Website Chat widgets (/widget.js) and Resend Email, plus WhatsApp Business Cloud API, Instagram Direct, and Messenger subject to Meta authorization and approval.",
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
        aside={<ProductWalkthrough initial={0} />}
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

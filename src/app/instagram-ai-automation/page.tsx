import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Directory, PublicClosingBand, PublicHero, Questions } from "@/components/PublicStory";
import { ProductWalkthrough } from "@/components/ProductWalkthrough";
import { JsonLd, faqPageSchema, softwareApplicationSchema, webPageSchema } from "@/components/seo/SchemaMarkup";
import { SEO_CONFIG, getCanonicalUrl } from "@/lib/seoConfig";

export const metadata: Metadata = {
  title: "Instagram DM AI Automation & Chatbot Architecture | StarX Flow",
  description:
    "Connect official Meta Instagram Graph API DM workflows (Meta App Review approved) to unify inquiries with Web Chat, verified Email, calendar booking, and human takeover.",
  alternates: {
    canonical: getCanonicalUrl("/instagram-ai-automation"),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `Instagram DM AI Automation | ${SEO_CONFIG.siteName}`,
    description:
      "Official Instagram DM workflow for lead qualification and calendar booking (Meta App Review approved; connect your Instagram professional account).",
    url: getCanonicalUrl("/instagram-ai-automation"),
    images: [{ url: SEO_CONFIG.defaultOgImage, width: 1200, height: 630, alt: "Instagram DM AI Automation" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `Instagram DM AI Automation | ${SEO_CONFIG.siteName}`,
    description: "Official Instagram DM workflow integrated with calendar sync and human takeover (Meta App Review approved).",
    images: [SEO_CONFIG.defaultOgImage],
  },
};

const faqs = [
  {
    question: "What is Instagram DM AI automation?",
    answer:
      "Instagram DM AI automation allows businesses to answer incoming direct messages, qualify prospective clients, and coordinate appointments using conversational AI connected via the official Meta Instagram Graph API (Meta App Review approved; connect your workspace's professional account; standard 24-hour messaging window applies).",
  },
  {
    question: "Will automated Instagram DMs risk my account status?",
    answer:
      "No. StarX Flow connects strictly through Meta's official Instagram messaging interface with authorized business permissions—never unofficial scrapers or workarounds.",
  },
  {
    question: "Can StarX Flow book appointments directly inside Instagram DMs?",
    answer:
      "When authorized and enabled, the AI checks your live Google Calendar or Outlook availability, proposes open time slots, and confirms appointments inside the thread.",
  },
  {
    question: "How does the AI handle incoming DM enquiries?",
    answer:
      "StarX Flow grounds replies in your uploaded workspace knowledge base and routes complex threads to your team inside the Unified Inbox.",
  },
  {
    question: "Can my team see Instagram DMs alongside other channels?",
    answer:
      "Yes. Eligible Instagram DMs appear alongside Website Chat, Email, and WhatsApp inside the shared inbox with one-click human takeover.",
  },
];

export default function InstagramAIAutomationPage() {
  const jsonLd = [
    {
      ...webPageSchema(
        getCanonicalUrl("/instagram-ai-automation"),
        "Instagram DM AI Automation & Chatbot",
        "Conversational AI automation for Instagram Direct Messages, lead qualification, and appointment booking."
      ),
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SEO_CONFIG.siteUrl },
          { "@type": "ListItem", position: 2, name: "Instagram AI Automation", item: getCanonicalUrl("/instagram-ai-automation") },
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
        section="Instagram Messaging"
        title={
          <>
            Turn Instagram DMs into{" "}
            <span className="text-[#34D399]">structured conversations.</span>
          </>
        }
        lead="Receive eligible professional-account messages inside your Unified Inbox with AI draft assistance and human takeover. Meta App Review is approved — connect your authorized Instagram professional account (standard 24-hour messaging window applies)."
        aside={<ProductWalkthrough initial={2} />}
      />

      <section className="py-16 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-12">
          <h2 className="sx-display-md" data-optical-capture="text">
            Official Graph API workflow
          </h2>
          <Directory
            rows={[
              [
                "Authorize professional account",
                "Connect an eligible Instagram professional account through workspace setup and grant required permissions.",
              ],
              [
                "Triage with full context",
                "View incoming DMs alongside CRM contact history, AI-suggested responses, and staff takeover controls.",
              ],
              [
                "Coordinate scheduling",
                "Check connected Google or Microsoft calendar capacity and comply with Meta messaging window rules.",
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

import { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Directory, PublicClosingBand, PublicHero, Questions } from "@/components/PublicStory";
import { ProductWalkthrough } from "@/components/ProductWalkthrough";
import { JsonLd, faqPageSchema, softwareApplicationSchema, webPageSchema } from "@/components/seo/SchemaMarkup";
import { SEO_CONFIG, getCanonicalUrl } from "@/lib/seoConfig";

export const metadata: Metadata = {
  title: "WhatsApp AI Chatbot & Booking Architecture | StarX Flow",
  description:
    "Official WhatsApp Business Cloud API integration for AI triage, voice-note transcription, approved templates, and Google Calendar availability checks (Meta App Review approved).",
  alternates: {
    canonical: getCanonicalUrl("/whatsapp-ai-chatbot"),
  },
  openGraph: {
    siteName: SEO_CONFIG.siteName,
    title: `WhatsApp AI Chatbot & Booking Architecture | ${SEO_CONFIG.siteName}`,
    description:
      "Official WhatsApp Business Cloud API integration synced with Google Calendar availability and human takeover (Meta App Review approved).",
    url: getCanonicalUrl("/whatsapp-ai-chatbot"),
    images: [{ url: SEO_CONFIG.defaultOgImage, width: 1200, height: 630, alt: "WhatsApp AI Chatbot" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `WhatsApp AI Chatbot & Booking Architecture | ${SEO_CONFIG.siteName}`,
    description: "Official WhatsApp Cloud API integration synced with Google Calendar (Meta App Review approved).",
    images: [SEO_CONFIG.defaultOgImage],
  },
};

const faqs = [
  {
    question: "What is a WhatsApp AI chatbot?",
    answer:
      "A WhatsApp AI chatbot connects to the official WhatsApp Business Cloud API (Meta App Review approved; connect your workspace's WhatsApp Business Account and phone number) to answer customer questions from your workspace knowledge base, check live calendar availability, and coordinate bookings.",
  },
  {
    question: "How does the WhatsApp AI receptionist connect to my calendar?",
    answer:
      "StarX Flow connects directly with Google Calendar and Microsoft Outlook. When a customer requests an appointment, the AI checks your live schedule for conflicts and reserves the open time slot.",
  },
  {
    question: "Is this built on the official Meta WhatsApp Business platform?",
    answer:
      "Yes. StarX Flow connects strictly through Meta's official WhatsApp Business Cloud API and Meta Embedded Signup—never unofficial QR workarounds.",
  },
  {
    question: "Can human staff take over conversations when needed?",
    answer:
      "Yes. Staff can step into any conversation from the Unified Inbox, pausing AI responses immediately until the team resolves the thread.",
  },
  {
    question: "How does the AI know my pricing, hours, and policies?",
    answer:
      "You upload your service menu, pricing, hours, and FAQs to your workspace knowledge library, and every reply stays grounded in your verified business information.",
  },
];

export default function WhatsAppAIChatbotPage() {
  const jsonLd = [
    {
      ...webPageSchema(
        getCanonicalUrl("/whatsapp-ai-chatbot"),
        "WhatsApp AI Chatbot & Booking Assistant",
        "Autonomous WhatsApp AI chatbot for 24/7 appointment booking and customer support."
      ),
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SEO_CONFIG.siteUrl },
          { "@type": "ListItem", position: 2, name: "WhatsApp AI Chatbot", item: getCanonicalUrl("/whatsapp-ai-chatbot") },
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
        section="WhatsApp Business Cloud API"
        title={
          <>
            Coordinate bookings inside{" "}
            <span className="text-[#34D399]">the thread.</span>
          </>
        }
        lead="Connect your WhatsApp Business Account to triage customer enquiries, transcribe voice notes, send approved templates, and coordinate calendar availability — Meta App Review approved (standard 24-hour window and template rules apply)."
        aside={<ProductWalkthrough initial={0} />}
      />

      <section className="py-16 sm:py-24 bg-[#02110A]" data-optical-capture="box">
        <div className="sx-wrap space-y-12">
          <h2 className="sx-display-md" data-optical-capture="text">
            Compliant WhatsApp workflow
          </h2>
          <Directory
            rows={[
              [
                "Authorize business assets",
                "Connect an eligible WhatsApp Business Account via Embedded Signup and select your authorized number.",
              ],
              [
                "Receive & transcribe",
                "Route inbound text and supported voice notes into the Unified Inbox with customer history.",
              ],
              [
                "Respond within policy",
                "Respect the 24-hour customer care window, use approved templates when required, and honor STOP/UNSUBSCRIBE automatically.",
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
